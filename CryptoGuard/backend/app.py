"""
CryptoGuard - Flask API Server
Production-grade AML Detection Platform
"""

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import torch
import numpy as np
import pandas as pd
import json
import os
from datetime import datetime
import io

# Import custom modules
from models.gnn_models import GCNModel, GATModel, GraphSAGEModel, get_model
from models.trainer import Trainer
from detection.smurfing import SmurfingDetector
from detection.risk_scorer import RiskScorer
from utils.data_loader import BlockchainDataLoader
from utils.graph_builder import GraphBuilder
from simulation.transaction_generator import TransactionSimulator

app = Flask(__name__)
CORS(app, origins=["http://localhost:3000", "http://127.0.0.1:3000"])

# Global state
state = {
    'data_loader': None,
    'graph_builder': None,
    'smurfing_detector': None,
    'risk_scorer': None,
    'model': None,
    'trainer': None,
    'graph_data': None,
    'training_history': None,
    'patterns': None,
    'wallet_scores': None,
    'simulator': None  # Live transaction simulator
}

# Data directory - go up two levels from backend to find CSV files (backend -> CryptoGuard -> New folder)
DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def auto_load_data():
    """Automatically load data on server startup"""
    global state
    try:
        print("[*] Auto-loading blockchain data...")
        print(f"   Data directory: {DATA_DIR}")
        
        # Check if CSV files exist
        csv_files = ['txs_classes.csv', 'txs_edgelist.csv']
        for f in csv_files:
            path = os.path.join(DATA_DIR, f)
            exists = os.path.exists(path)
            print(f"   {f}: {'[OK]' if exists else '[MISSING]'}")
        
        # Initialize data loader - look in parent directory for CSV files
        loader = BlockchainDataLoader(DATA_DIR)
        success = loader.load_data(data_type='transaction', sample_size=10000)
        
        if not success or loader.classes_df is None:
            raise Exception("Failed to load transaction data from CSV files")
        
        print(f"   Loaded {len(loader.classes_df)} transactions")
        
        # Preprocess for GNN
        graph_data = loader.preprocess()
        
        # Build graph for detection
        graph_builder = GraphBuilder()
        edges_df = loader.get_edges_dataframe()
        
        if edges_df is not None and len(edges_df) > 0:
            graph_builder.build_graph(edges_df)
            print(f"   Graph built: {graph_builder.graph.number_of_nodes()} nodes, {graph_builder.graph.number_of_edges()} edges")
        
        # Initialize smurfing detector with graph
        detector = SmurfingDetector()
        detector.graph = graph_builder.graph
        
        # Run initial pattern detection
        print("[*] Running initial pattern detection...")
        results = detector.detect_all_patterns()
        wallet_scores = detector.calculate_wallet_suspicion_scores()
        
        # Store in state
        state['data_loader'] = loader
        state['graph_builder'] = graph_builder
        state['graph_data'] = graph_data
        state['smurfing_detector'] = detector
        state['patterns'] = detector.detected_patterns
        state['wallet_scores'] = wallet_scores
        
        stats = loader.get_statistics()
        print(f"[+] Data loaded: {stats.get('num_transactions', 0)} transactions, {stats.get('num_wallets', 0)} wallets")
        print(f"[+] Patterns detected: {len(detector.detected_patterns)}")
        return True
        
    except Exception as e:
        import traceback
        print(f"[!] Auto-load failed: {e}")
        traceback.print_exc()
        print("   Data can be loaded manually via /api/data/load")
        return False


# ==================== HEALTH CHECK ====================

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.0.0',
        'modules': {
            'data_loaded': state['data_loader'] is not None,
            'model_trained': state['model'] is not None,
            'patterns_detected': state['patterns'] is not None
        }
    })


# ==================== DATA ENDPOINTS ====================

@app.route('/api/data/load', methods=['POST'])
def load_data():
    """Load blockchain transaction data"""
    try:
        data = request.json or {}
        data_dir = data.get('data_dir', DATA_DIR)
        sample_size = data.get('sample_size', 10000)
        data_type = data.get('data_type', 'transaction')
        
        # Initialize data loader
        loader = BlockchainDataLoader(data_dir)
        loader.load_data(data_type=data_type, sample_size=sample_size)
        
        # Preprocess for GNN
        graph_data = loader.preprocess()
        
        # Build graph for detection
        graph_builder = GraphBuilder()
        edges_df = loader.get_edges_dataframe()
        graph_builder.build_graph(edges_df)
        
        # Store in state
        state['data_loader'] = loader
        state['graph_builder'] = graph_builder
        state['graph_data'] = graph_data
        
        stats = loader.get_statistics()
        
        return jsonify({
            'success': True,
            'message': 'Data loaded successfully',
            'statistics': stats
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/data/stats', methods=['GET'])
def get_stats():
    """Get dataset statistics"""
    if state['data_loader'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    stats = state['data_loader'].get_statistics()
    
    # Add graph stats if available
    if state['graph_builder']:
        graph_stats = state['graph_builder'].get_statistics()
        stats['graph'] = graph_stats
    
    return jsonify(stats)


@app.route('/api/data/sample', methods=['GET'])
def get_sample_data():
    """Get sample transactions for display"""
    if state['data_loader'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    limit = request.args.get('limit', 100, type=int)
    
    edges_df = state['data_loader'].get_edges_dataframe()
    sample = edges_df.head(limit).to_dict(orient='records')
    
    return jsonify({'transactions': sample})


# ==================== DETECTION ENDPOINTS ====================

@app.route('/api/detect/smurfing', methods=['POST'])
def detect_smurfing():
    """Run smurfing pattern detection"""
    if state['graph_builder'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    try:
        params = request.json or {}
        
        detector = SmurfingDetector(
            fan_out_threshold=params.get('fan_out_threshold', 5),
            fan_in_threshold=params.get('fan_in_threshold', 5),
            time_window=params.get('time_window', 100),
            amount_similarity_threshold=params.get('amount_similarity', 0.15),
            min_layer_depth=params.get('min_layers', 2),
            max_layer_depth=params.get('max_layers', 6)
        )
        
        # Use the built graph
        detector.graph = state['graph_builder'].graph
        
        # Run detection
        results = detector.detect_all_patterns()
        
        # Calculate wallet scores
        wallet_scores = detector.calculate_wallet_suspicion_scores()
        
        # Store results
        state['smurfing_detector'] = detector
        state['patterns'] = detector.detected_patterns
        state['wallet_scores'] = wallet_scores
        
        # Prepare response
        summary = detector.get_pattern_summary()
        
        # Convert patterns to serializable format
        patterns_list = []
        for p in detector.detected_patterns[:100]:  # Limit to 100
            patterns_list.append({
                'type': p.pattern_type,
                'risk_score': p.risk_score,
                'total_amount': p.total_amount,
                'layer_count': p.layer_count,
                'source_count': len(p.source_wallets),
                'dest_count': len(p.destination_wallets),
                'intermediate_count': len(p.intermediate_wallets),
                'description': p.description
            })
        
        return jsonify({
            'success': True,
            'summary': summary,
            'patterns': patterns_list,
            'high_risk_wallets': len(detector.get_high_risk_wallets(60))
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/detect/patterns/<pattern_type>', methods=['GET'])
def get_patterns_by_type(pattern_type):
    """Get detected patterns by type"""
    if state['patterns'] is None:
        return jsonify({'error': 'No patterns detected'}), 400
    
    filtered = [p for p in state['patterns'] if p.pattern_type == pattern_type]
    
    patterns_list = []
    for p in filtered[:50]:
        patterns_list.append({
            'type': p.pattern_type,
            'risk_score': p.risk_score,
            'total_amount': p.total_amount,
            'layer_count': p.layer_count,
            'sources': p.source_wallets[:5],
            'destinations': p.destination_wallets[:5],
            'intermediates': p.intermediate_wallets[:10],
            'description': p.description
        })
    
    return jsonify({'patterns': patterns_list, 'total': len(filtered)})


# ==================== MODEL ENDPOINTS ====================

@app.route('/api/model/train', methods=['POST'])
def train_model():
    """Train GNN model"""
    if state['graph_data'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    try:
        params = request.json or {}
        
        model_type = params.get('model_type', 'GCN')
        hidden_dim = params.get('hidden_dim', 128)
        num_layers = params.get('num_layers', 3)
        dropout = params.get('dropout', 0.3)
        learning_rate = params.get('learning_rate', 0.01)
        epochs = params.get('epochs', 100)
        
        graph_data = state['graph_data']
        
        # Create model
        model = get_model(
            model_type=model_type,
            input_dim=graph_data.features.shape[1],
            hidden_dim=hidden_dim,
            output_dim=2,
            num_layers=num_layers,
            dropout=dropout
        )
        
        # Create trainer
        trainer = Trainer(model, learning_rate=learning_rate)
        
        # Prepare data
        from utils.graph_builder import normalize_adjacency
        
        features = torch.FloatTensor(graph_data.features)
        labels = torch.LongTensor(graph_data.labels)
        train_mask = torch.BoolTensor(graph_data.train_mask)
        val_mask = torch.BoolTensor(graph_data.val_mask)
        adj = normalize_adjacency(graph_data.adjacency)
        
        # Train
        history = trainer.train(
            features, adj, labels, train_mask, val_mask,
            epochs=epochs, early_stopping=20, verbose=False
        )
        
        # Store
        state['model'] = model
        state['trainer'] = trainer
        state['training_history'] = history
        
        return jsonify({
            'success': True,
            'history': {
                'train_losses': history['train_losses'],
                'val_losses': history['val_losses'],
                'train_accs': history['train_accs'],
                'val_accs': history['val_accs'],
                'best_val_acc': history['best_val_acc'],
                'epochs_trained': history['epochs_trained']
            }
        })
        
    except Exception as e:
        import traceback
        return jsonify({'success': False, 'error': str(e), 'trace': traceback.format_exc()}), 500


@app.route('/api/model/evaluate', methods=['GET'])
def evaluate_model():
    """Get model evaluation metrics"""
    if state['model'] is None or state['trainer'] is None:
        return jsonify({'error': 'No trained model'}), 400
    
    try:
        from sklearn.metrics import precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix, roc_curve
        from utils.graph_builder import normalize_adjacency
        
        graph_data = state['graph_data']
        trainer = state['trainer']
        
        features = torch.FloatTensor(graph_data.features)
        labels = torch.LongTensor(graph_data.labels)
        test_mask = torch.BoolTensor(graph_data.test_mask)
        adj = normalize_adjacency(graph_data.adjacency)
        
        # Evaluate
        test_loss, test_acc, predictions, probabilities = trainer.evaluate(
            features, adj, labels, test_mask
        )
        
        true_labels = labels[test_mask].numpy()
        
        # Calculate metrics
        precision = precision_score(true_labels, predictions, zero_division=0)
        recall = recall_score(true_labels, predictions, zero_division=0)
        f1 = f1_score(true_labels, predictions, zero_division=0)
        
        try:
            auc = roc_auc_score(true_labels, probabilities[:, 1])
            fpr, tpr, _ = roc_curve(true_labels, probabilities[:, 1])
            roc_data = {'fpr': fpr.tolist(), 'tpr': tpr.tolist()}
        except:
            auc = 0.5
            roc_data = {'fpr': [0, 1], 'tpr': [0, 1]}
        
        cm = confusion_matrix(true_labels, predictions).tolist()
        
        return jsonify({
            'accuracy': test_acc,
            'precision': precision,
            'recall': recall,
            'f1_score': f1,
            'auc_roc': auc,
            'confusion_matrix': cm,
            'roc_curve': roc_data,
            'test_samples': len(true_labels)
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ==================== PREDICTION ENDPOINTS ====================

@app.route('/api/predict/wallet', methods=['POST'])
def predict_wallet():
    """Predict risk for a single wallet"""
    data = request.json
    wallet_address = data.get('wallet_address')
    
    if not wallet_address:
        return jsonify({'error': 'wallet_address required'}), 400
    
    result = {
        'wallet': wallet_address,
        'risk_score': 0,
        'risk_level': 'LOW',
        'factors': [],
        'connected_illicit': 0,
        'gnn_prediction': None
    }
    
    # Check wallet scores from smurfing detection
    if state['wallet_scores']:
        for addr, score in state['wallet_scores'].items():
            if wallet_address.lower() in addr.lower():
                result['risk_score'] = score.overall_score
                result['risk_level'] = 'HIGH' if score.overall_score >= 70 else ('MEDIUM' if score.overall_score >= 40 else 'LOW')
                result['factors'] = score.risk_factors
                result['fan_out_score'] = score.fan_out_score
                result['fan_in_score'] = score.fan_in_score
                result['velocity_score'] = score.velocity_score
                break
    
    # GNN prediction if model available
    if state['model'] and state['graph_data']:
        graph_data = state['graph_data']
        if wallet_address in graph_data.id_to_idx:
            idx = graph_data.id_to_idx[wallet_address]
            from utils.graph_builder import normalize_adjacency
            
            features = torch.FloatTensor(graph_data.features)
            adj = normalize_adjacency(graph_data.adjacency)
            
            state['model'].eval()
            with torch.no_grad():
                out = state['model'](features, adj)
                probs = torch.softmax(out[idx], dim=0)
                result['gnn_prediction'] = {
                    'illicit_probability': probs[1].item(),
                    'licit_probability': probs[0].item()
                }
    
    return jsonify(result)


@app.route('/api/predict/batch', methods=['POST'])
def predict_batch():
    """Batch wallet prediction"""
    data = request.json
    wallets = data.get('wallets', [])
    
    if not wallets:
        return jsonify({'error': 'wallets list required'}), 400
    
    results = []
    for wallet in wallets[:100]:  # Limit to 100
        result = {
            'wallet': wallet,
            'risk_score': 0,
            'risk_level': 'UNKNOWN'
        }
        
        if state['wallet_scores']:
            for addr, score in state['wallet_scores'].items():
                if wallet.lower() in addr.lower():
                    result['risk_score'] = score.overall_score
                    result['risk_level'] = 'HIGH' if score.overall_score >= 70 else ('MEDIUM' if score.overall_score >= 40 else 'LOW')
                    break
        
        results.append(result)
    
    return jsonify({'predictions': results})


# ==================== GRAPH VISUALIZATION ENDPOINTS ====================

@app.route('/api/graph/data', methods=['GET'])
def get_graph_data():
    """Get graph data for visualization"""
    if state['graph_builder'] is None:
        return jsonify({'error': 'No graph data'}), 400
    
    max_nodes = request.args.get('max_nodes', 500, type=int)
    
    graph = state['graph_builder'].graph
    
    # Sample nodes if too many
    nodes_list = list(graph.nodes())
    if len(nodes_list) > max_nodes:
        # Prioritize high-risk nodes
        if state['wallet_scores']:
            scored = [(n, state['wallet_scores'].get(n, None)) for n in nodes_list]
            scored.sort(key=lambda x: x[1].overall_score if x[1] else 0, reverse=True)
            nodes_list = [n for n, _ in scored[:max_nodes]]
        else:
            np.random.seed(42)
            nodes_list = list(np.random.choice(nodes_list, max_nodes, replace=False))
    
    subgraph = graph.subgraph(nodes_list)
    
    # Build nodes array
    nodes = []
    for node in subgraph.nodes():
        score = 0
        risk_level = 'unknown'
        
        if state['wallet_scores'] and node in state['wallet_scores']:
            score = state['wallet_scores'][node].overall_score
            risk_level = 'high' if score >= 70 else ('medium' if score >= 40 else 'low')
        elif state['graph_data'] and node in state['graph_data'].id_to_idx:
            idx = state['graph_data'].id_to_idx[node]
            label = state['graph_data'].labels[idx]
            risk_level = 'high' if label == 1 else 'low'
            score = 80 if label == 1 else 20
        
        nodes.append({
            'id': str(node),
            'label': str(node)[:12] + '...' if len(str(node)) > 12 else str(node),
            'risk_score': score,
            'risk_level': risk_level,
            'degree': graph.degree(node)
        })
    
    # Build edges array
    edges = []
    for source, target in subgraph.edges():
        edge_data = graph.edges[source, target]
        edges.append({
            'source': str(source),
            'target': str(target),
            'amount': edge_data.get('amount', 0),
            'tx_count': edge_data.get('tx_count', 1)
        })
    
    return jsonify({
        'nodes': nodes,
        'edges': edges,
        'total_nodes': len(graph.nodes()),
        'total_edges': len(graph.edges())
    })


@app.route('/api/graph/path', methods=['POST'])
def get_path():
    """Get path between two wallets"""
    data = request.json
    source = data.get('source')
    target = data.get('target')
    
    if not source or not target:
        return jsonify({'error': 'source and target required'}), 400
    
    if state['graph_builder'] is None:
        return jsonify({'error': 'No graph data'}), 400
    
    import networkx as nx
    
    try:
        path = nx.shortest_path(state['graph_builder'].graph, source, target)
        return jsonify({'path': path, 'length': len(path)})
    except nx.NetworkXNoPath:
        return jsonify({'path': [], 'message': 'No path found'})
    except nx.NodeNotFound:
        return jsonify({'error': 'Node not found'}), 404


# ==================== REPORT ENDPOINTS ====================

@app.route('/api/report/generate', methods=['POST'])
def generate_report():
    """Generate compliance report"""
    if state['patterns'] is None:
        return jsonify({'error': 'No patterns detected'}), 400
    
    data = request.json or {}
    report_type = data.get('type', 'full')
    
    detector = state['smurfing_detector']
    
    # Generate report dataframe
    report_df = detector.export_compliance_report()
    
    # Convert to CSV
    output = io.StringIO()
    report_df.to_csv(output, index=False)
    
    # Create response
    response_data = {
        'report': report_df.to_dict(orient='records'),
        'summary': {
            'total_sars': len(report_df),
            'high_risk': len(report_df[report_df['risk_level'] == 'HIGH']),
            'medium_risk': len(report_df[report_df['risk_level'] == 'MEDIUM']),
            'low_risk': len(report_df[report_df['risk_level'] == 'LOW']),
            'total_amount': report_df['total_amount_btc'].sum(),
            'generated_at': datetime.now().isoformat()
        }
    }
    
    return jsonify(response_data)


@app.route('/api/report/download', methods=['GET'])
def download_report():
    """Download compliance report as CSV"""
    if state['smurfing_detector'] is None:
        return jsonify({'error': 'No report available'}), 400
    
    report_df = state['smurfing_detector'].export_compliance_report()
    
    output = io.BytesIO()
    report_df.to_csv(output, index=False)
    output.seek(0)
    
    return send_file(
        output,
        mimetype='text/csv',
        as_attachment=True,
        download_name=f'aml_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.csv'
    )


@app.route('/api/report/high-risk-wallets', methods=['GET'])
def get_high_risk_wallets():
    """Get list of high risk wallets"""
    threshold = request.args.get('threshold', 60, type=float)
    limit = request.args.get('limit', 100, type=int)
    
    if state['wallet_scores'] is None:
        return jsonify({'error': 'No wallet scores available'}), 400
    
    high_risk = []
    for addr, score in state['wallet_scores'].items():
        if score.overall_score >= threshold:
            high_risk.append({
                'address': addr,
                'overall_score': score.overall_score,
                'fan_out_score': score.fan_out_score,
                'fan_in_score': score.fan_in_score,
                'velocity_score': score.velocity_score,
                'risk_factors': score.risk_factors
            })
    
    high_risk.sort(key=lambda x: x['overall_score'], reverse=True)
    
    return jsonify({
        'wallets': high_risk[:limit],
        'total': len(high_risk)
    })


# ==================== LIVE SIMULATION ENDPOINTS ====================

@app.route('/api/simulation/start', methods=['POST'])
def start_simulation():
    """Start the live transaction simulation"""
    try:
        params = request.json or {}
        
        # Create new simulator if needed
        if state['simulator'] is None:
            state['simulator'] = TransactionSimulator(
                transaction_interval=(
                    params.get('min_interval', 1.0),
                    params.get('max_interval', 2.0)
                ),
                laundering_probability=params.get('laundering_probability', 0.3),
                peeling_rate=params.get('peeling_rate', 0.02),
                max_fan_out=params.get('max_fan_out', 8),
                max_layers=params.get('max_layers', 4)
            )
        
        simulator = state['simulator']
        
        if simulator.running:
            return jsonify({
                'success': True,
                'message': 'Simulation already running',
                'status': 'running'
            })
        
        # Reset and start
        if params.get('reset', True):
            simulator.reset()
        
        simulator.start()
        
        return jsonify({
            'success': True,
            'message': 'Simulation started',
            'status': 'running',
            'config': {
                'transaction_interval': simulator.transaction_interval,
                'laundering_probability': simulator.laundering_probability,
                'max_fan_out': simulator.max_fan_out,
                'max_layers': simulator.max_layers
            }
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/simulation/stop', methods=['POST'])
def stop_simulation():
    """Stop the live transaction simulation"""
    try:
        if state['simulator'] is None:
            return jsonify({
                'success': True,
                'message': 'No simulation running',
                'status': 'stopped'
            })
        
        state['simulator'].stop()
        
        return jsonify({
            'success': True,
            'message': 'Simulation stopped',
            'status': 'stopped',
            'stats': state['simulator'].stats
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/simulation/status', methods=['GET'])
def simulation_status():
    """Get simulation status"""
    if state['simulator'] is None:
        return jsonify({
            'running': False,
            'stats': {
                'total_transactions': 0,
                'normal_transactions': 0,
                'suspicious_transactions': 0,
                'active_chains': 0,
                'completed_chains': 0,
                'total_laundered': 0.0
            }
        })
    
    return jsonify({
        'running': state['simulator'].running,
        'stats': state['simulator'].stats
    })


@app.route('/api/simulation/transactions', methods=['GET'])
def get_live_transactions():
    """Get recent live transactions"""
    if state['simulator'] is None:
        return jsonify({'transactions': [], 'total': 0})
    
    limit = request.args.get('limit', 50, type=int)
    since_tx_id = request.args.get('since', None)
    
    transactions = state['simulator'].get_recent_transactions(limit=limit * 2)
    
    # If 'since' is provided, filter to only new transactions
    if since_tx_id:
        found_idx = -1
        for i, tx in enumerate(transactions):
            if tx['tx_id'] == since_tx_id:
                found_idx = i
                break
        if found_idx >= 0:
            transactions = transactions[found_idx + 1:]
    
    return jsonify({
        'transactions': transactions[-limit:],
        'total': state['simulator'].stats['total_transactions']
    })


@app.route('/api/simulation/graph', methods=['GET'])
def get_simulation_graph():
    """Get current simulation graph data for visualization"""
    if state['simulator'] is None:
        return jsonify({
            'nodes': [],
            'edges': [],
            'total_nodes': 0,
            'total_edges': 0
        })
    
    graph_data = state['simulator'].get_graph_data()
    
    return jsonify({
        'nodes': graph_data['nodes'],
        'edges': graph_data['edges'],
        'total_nodes': len(graph_data['nodes']),
        'total_edges': len(graph_data['edges'])
    })


@app.route('/api/simulation/wallet-scores', methods=['GET'])
def get_simulation_wallet_scores():
    """Get wallet risk scores from simulation"""
    if state['simulator'] is None:
        return jsonify({'wallets': [], 'total': 0})
    
    limit = request.args.get('limit', 100, type=int)
    min_score = request.args.get('min_score', 0, type=float)
    
    scores = state['simulator'].get_wallet_risk_scores()
    
    # Filter by minimum score
    if min_score > 0:
        scores = [s for s in scores if s['overall_score'] >= min_score]
    
    return jsonify({
        'wallets': scores[:limit],
        'total': len(scores)
    })


@app.route('/api/simulation/patterns', methods=['GET'])
def get_simulation_patterns():
    """Get detected laundering patterns from simulation"""
    if state['simulator'] is None:
        return jsonify({'patterns': [], 'active': 0, 'completed': 0})
    
    patterns = state['simulator'].get_detected_patterns()
    active = len([p for p in patterns if p['status'] == 'in_progress'])
    completed = len([p for p in patterns if p['status'] == 'complete'])
    
    return jsonify({
        'patterns': patterns,
        'active': active,
        'completed': completed
    })


@app.route('/api/simulation/alerts', methods=['GET'])
def get_simulation_alerts():
    """Get current alerts from simulation"""
    if state['simulator'] is None:
        return jsonify({'alerts': []})
    
    return jsonify({
        'alerts': state['simulator'].get_alerts()
    })


@app.route('/api/simulation/reset', methods=['POST'])
def reset_simulation():
    """Reset the simulation"""
    try:
        if state['simulator'] is not None:
            state['simulator'].reset()
        
        return jsonify({
            'success': True,
            'message': 'Simulation reset'
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ==================== MAIN ====================

if __name__ == '__main__':
    import sys
    import io
    
    # Fix Unicode output on Windows
    if sys.platform == 'win32':
        try:
            sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
            sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')
        except:
            pass
    
    print("[*] CryptoGuard AML Detection API", flush=True)
    print("================================", flush=True)
    
    # Auto-load data on startup
    auto_load_data()
    
    print("\n[*] Server starting on http://localhost:5000", flush=True)
    print("[*] API Documentation: http://localhost:5000/api/health", flush=True)
    print("[*] Live Simulation: Navigate to /live in the frontend", flush=True)
    
    # Use waitress for production-ready serving on Windows
    from waitress import serve
    serve(app, host='0.0.0.0', port=5000, threads=4)
