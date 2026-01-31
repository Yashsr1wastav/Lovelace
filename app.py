"""
Decentralized Blockchain AML Detection System
Advanced Dashboard for Smurfing/Layering Detection with GNN-based Analysis
"""

import streamlit as st
import pandas as pd
import numpy as np
import torch
import plotly.express as px
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import networkx as nx
from datetime import datetime
import io
import os

# Import custom modules
from data_utils import BlockchainDataLoader, GraphData
from model import get_model, normalize_adjacency, Trainer
from smurfing_detector import SmurfingDetector, create_sample_edges_from_transactions

# Page configuration
st.set_page_config(
    page_title="🔍 Blockchain AML Detection System",
    page_icon="🔍",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Custom CSS for modern dark theme
st.markdown("""
<style>
    /* Main theme colors */
    :root {
        --primary-color: #00D4FF;
        --secondary-color: #7C3AED;
        --danger-color: #EF4444;
        --warning-color: #F59E0B;
        --success-color: #10B981;
        --bg-dark: #0F172A;
        --card-bg: #1E293B;
    }
    
    /* Card styling */
    .metric-card {
        background: linear-gradient(135deg, #1E293B 0%, #334155 100%);
        border-radius: 16px;
        padding: 20px;
        margin: 10px 0;
        border: 1px solid #475569;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);
    }
    
    .metric-value {
        font-size: 2.5rem;
        font-weight: 700;
        color: #00D4FF;
    }
    
    .metric-label {
        font-size: 0.9rem;
        color: #94A3B8;
        text-transform: uppercase;
        letter-spacing: 1px;
    }
    
    /* Risk badges */
    .risk-high {
        background: linear-gradient(135deg, #DC2626 0%, #EF4444 100%);
        color: white;
        padding: 4px 12px;
        border-radius: 20px;
        font-weight: 600;
    }
    
    .risk-medium {
        background: linear-gradient(135deg, #D97706 0%, #F59E0B 100%);
        color: white;
        padding: 4px 12px;
        border-radius: 20px;
        font-weight: 600;
    }
    
    .risk-low {
        background: linear-gradient(135deg, #059669 0%, #10B981 100%);
        color: white;
        padding: 4px 12px;
        border-radius: 20px;
        font-weight: 600;
    }
    
    /* Header styling */
    .main-header {
        background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%);
        padding: 30px;
        border-radius: 20px;
        margin-bottom: 30px;
        border: 1px solid #334155;
    }
    
    .main-title {
        font-size: 2.5rem;
        font-weight: 800;
        background: linear-gradient(135deg, #00D4FF 0%, #7C3AED 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        margin-bottom: 10px;
    }
    
    /* Pattern card */
    .pattern-card {
        background: #1E293B;
        border-radius: 12px;
        padding: 16px;
        margin: 8px 0;
        border-left: 4px solid #7C3AED;
    }
    
    /* Stat boxes */
    .stat-box {
        background: linear-gradient(135deg, #1E293B 0%, #0F172A 100%);
        border-radius: 12px;
        padding: 20px;
        text-align: center;
        border: 1px solid #334155;
    }
    
    .stTabs [data-baseweb="tab-list"] {
        gap: 8px;
    }
    
    .stTabs [data-baseweb="tab"] {
        background-color: #1E293B;
        border-radius: 8px;
        padding: 10px 20px;
        color: #94A3B8;
    }
    
    .stTabs [aria-selected="true"] {
        background: linear-gradient(135deg, #00D4FF 0%, #7C3AED 100%);
        color: white;
    }
</style>
""", unsafe_allow_html=True)


def init_session_state():
    """Initialize session state variables"""
    defaults = {
        'data_loaded': False,
        'data_loader': None,
        'graph_data': None,
        'model': None,
        'trainer': None,
        'training_history': None,
        'smurfing_detector': None,
        'patterns_detected': False,
        'wallet_scores': None,
        'predictions': None,
        'data_type': None
    }
    
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


def render_header():
    """Render the main header"""
    st.markdown("""
    <div class="main-header">
        <div class="main-title">🔍 Blockchain AML Detection System</div>
        <p style="color: #94A3B8; font-size: 1.1rem;">
            Advanced Smurfing & Layering Detection using Graph Neural Networks
        </p>
    </div>
    """, unsafe_allow_html=True)


def render_metric_card(label: str, value: str, delta: str = None, color: str = "#00D4FF"):
    """Render a styled metric card"""
    delta_html = f'<p style="color: #10B981; font-size: 0.9rem;">{delta}</p>' if delta else ''
    
    st.markdown(f"""
    <div class="metric-card">
        <p class="metric-label">{label}</p>
        <p class="metric-value" style="color: {color};">{value}</p>
        {delta_html}
    </div>
    """, unsafe_allow_html=True)


def create_risk_gauge(score: float, title: str = "Risk Score") -> go.Figure:
    """Create a risk gauge chart"""
    color = "#10B981" if score < 40 else ("#F59E0B" if score < 70 else "#EF4444")
    
    fig = go.Figure(go.Indicator(
        mode="gauge+number",
        value=score,
        domain={'x': [0, 1], 'y': [0, 1]},
        title={'text': title, 'font': {'color': '#E2E8F0'}},
        gauge={
            'axis': {'range': [0, 100], 'tickcolor': '#64748B'},
            'bar': {'color': color},
            'bgcolor': '#1E293B',
            'bordercolor': '#475569',
            'steps': [
                {'range': [0, 40], 'color': 'rgba(16, 185, 129, 0.2)'},
                {'range': [40, 70], 'color': 'rgba(245, 158, 11, 0.2)'},
                {'range': [70, 100], 'color': 'rgba(239, 68, 68, 0.2)'}
            ],
            'threshold': {
                'line': {'color': color, 'width': 4},
                'thickness': 0.75,
                'value': score
            }
        }
    ))
    
    fig.update_layout(
        paper_bgcolor='rgba(0,0,0,0)',
        plot_bgcolor='rgba(0,0,0,0)',
        font={'color': '#E2E8F0'},
        height=250,
        margin=dict(l=30, r=30, t=50, b=30)
    )
    
    return fig


def create_pattern_network(pattern, detector) -> go.Figure:
    """Create network visualization for a pattern"""
    G = nx.DiGraph()
    
    # Add nodes
    for wallet in pattern.source_wallets[:5]:
        G.add_node(wallet, type='source')
    for wallet in pattern.intermediate_wallets[:10]:
        G.add_node(wallet, type='intermediate')
    for wallet in pattern.destination_wallets[:5]:
        G.add_node(wallet, type='destination')
    
    # Add edges from detector graph
    for source in pattern.source_wallets[:5]:
        for inter in pattern.intermediate_wallets[:10]:
            if detector.graph and detector.graph.has_edge(source, inter):
                G.add_edge(source, inter)
        for dest in pattern.destination_wallets[:5]:
            if detector.graph and detector.graph.has_edge(source, dest):
                G.add_edge(source, dest)
    
    for inter in pattern.intermediate_wallets[:10]:
        for dest in pattern.destination_wallets[:5]:
            if detector.graph and detector.graph.has_edge(inter, dest):
                G.add_edge(inter, dest)
    
    # Use spring layout
    if len(G.nodes()) > 0:
        pos = nx.spring_layout(G, k=2, iterations=50, seed=42)
    else:
        return go.Figure()
    
    # Create edge traces
    edge_x, edge_y = [], []
    for edge in G.edges():
        x0, y0 = pos[edge[0]]
        x1, y1 = pos[edge[1]]
        edge_x.extend([x0, x1, None])
        edge_y.extend([y0, y1, None])
    
    edge_trace = go.Scatter(
        x=edge_x, y=edge_y,
        line=dict(width=1.5, color='#7C3AED'),
        hoverinfo='none',
        mode='lines'
    )
    
    # Create node traces
    node_x = [pos[node][0] for node in G.nodes()]
    node_y = [pos[node][1] for node in G.nodes()]
    node_colors = []
    node_text = []
    
    for node in G.nodes():
        node_type = G.nodes[node].get('type', 'intermediate')
        if node_type == 'source':
            node_colors.append('#EF4444')
        elif node_type == 'destination':
            node_colors.append('#F59E0B')
        else:
            node_colors.append('#7C3AED')
        node_text.append(f"{node[:15]}...")
    
    node_trace = go.Scatter(
        x=node_x, y=node_y,
        mode='markers+text',
        hoverinfo='text',
        text=node_text,
        textposition='bottom center',
        marker=dict(
            size=20,
            color=node_colors,
            line=dict(width=2, color='#1E293B')
        )
    )
    
    fig = go.Figure(data=[edge_trace, node_trace])
    
    fig.update_layout(
        showlegend=False,
        paper_bgcolor='rgba(0,0,0,0)',
        plot_bgcolor='rgba(0,0,0,0)',
        xaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
        yaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
        height=400,
        margin=dict(l=20, r=20, t=20, b=20)
    )
    
    return fig


def tab_data_overview():
    """Data Overview Tab"""
    st.header("📊 Data Overview")
    
    # Data loading section
    col1, col2 = st.columns([2, 1])
    
    with col1:
        data_dir = st.text_input(
            "Data Directory",
            value=os.getcwd(),
            help="Directory containing the CSV data files"
        )
    
    with col2:
        sample_size = st.number_input(
            "Sample Size",
            min_value=1000,
            max_value=50000,
            value=8000,
            step=1000,
            help="Number of nodes to sample (for memory efficiency)"
        )
    
    # Check available data types
    has_wallet = os.path.exists(os.path.join(data_dir, 'wallets_classes.csv'))
    has_txs = os.path.exists(os.path.join(data_dir, 'txs_classes.csv'))
    
    data_type = st.radio(
        "Data Type",
        options=['wallet', 'transaction'] if has_wallet and has_txs else 
                (['wallet'] if has_wallet else ['transaction']),
        horizontal=True,
        help="Select the type of data to analyze"
    )
    
    if st.button("🚀 Load Data", type="primary", use_container_width=True):
        with st.spinner("Loading data..."):
            try:
                loader = BlockchainDataLoader(data_dir)
                loader.load_data(data_type=data_type, sample_size=sample_size)
                
                st.session_state.data_loader = loader
                st.session_state.data_type = data_type
                st.session_state.data_loaded = True
                
                st.success("✅ Data loaded successfully!")
                st.rerun()
            except Exception as e:
                st.error(f"❌ Error loading data: {str(e)}")
    
    # Display statistics if data is loaded
    if st.session_state.data_loaded:
        loader = st.session_state.data_loader
        stats = loader.get_statistics()
        
        st.markdown("---")
        st.subheader("📈 Dataset Statistics")
        
        col1, col2, col3, col4 = st.columns(4)
        
        with col1:
            render_metric_card("Total Nodes", f"{stats['num_nodes']:,}")
        with col2:
            render_metric_card("Total Edges", f"{stats['num_edges']:,}")
        with col3:
            render_metric_card("Illicit", f"{stats['illicit_count']:,}", color="#EF4444")
        with col4:
            render_metric_card("Licit", f"{stats['licit_count']:,}", color="#10B981")
        
        # Class distribution chart
        col1, col2 = st.columns(2)
        
        with col1:
            fig = go.Figure(data=[go.Pie(
                labels=['Illicit', 'Licit', 'Unknown'],
                values=[stats['illicit_count'], stats['licit_count'], stats['unknown_count']],
                hole=0.6,
                marker_colors=['#EF4444', '#10B981', '#64748B'],
                textinfo='percent+value'
            )])
            
            fig.update_layout(
                title="Class Distribution",
                paper_bgcolor='rgba(0,0,0,0)',
                plot_bgcolor='rgba(0,0,0,0)',
                font={'color': '#E2E8F0'},
                height=350,
                showlegend=True,
                legend=dict(orientation='h', y=-0.1)
            )
            
            st.plotly_chart(fig, use_container_width=True)
        
        with col2:
            # Data type info
            st.markdown(f"""
            <div class="metric-card">
                <h3 style="color: #00D4FF;">Dataset Information</h3>
                <p><strong>Data Type:</strong> {stats['data_type'].title()}</p>
                <p><strong>Features:</strong> {stats['num_features']}</p>
                <p><strong>Illicit Ratio:</strong> {stats['illicit_count'] / max(1, stats['illicit_count'] + stats['licit_count']) * 100:.2f}%</p>
                <p><strong>Labeling Rate:</strong> {(stats['illicit_count'] + stats['licit_count']) / max(1, stats['num_nodes']) * 100:.2f}%</p>
            </div>
            """, unsafe_allow_html=True)
        
        # Preprocess data for training
        if st.button("⚙️ Preprocess for Training", use_container_width=True):
            with st.spinner("Preprocessing data..."):
                try:
                    graph_data = loader.preprocess()
                    st.session_state.graph_data = graph_data
                    st.success("✅ Data preprocessed successfully!")
                except Exception as e:
                    st.error(f"❌ Error preprocessing: {str(e)}")


def tab_smurfing_detection():
    """Smurfing/Layering Detection Tab"""
    st.header("🕵️ Smurfing & Layering Detection")
    
    if not st.session_state.data_loaded:
        st.warning("⚠️ Please load data first in the Data Overview tab.")
        return
    
    # Detection parameters
    st.subheader("🎛️ Detection Parameters")
    
    col1, col2, col3 = st.columns(3)
    
    with col1:
        fan_out_threshold = st.slider("Fan-out Threshold", 2, 20, 5,
                                      help="Minimum outputs to flag as fan-out")
        fan_in_threshold = st.slider("Fan-in Threshold", 2, 20, 5,
                                    help="Minimum inputs to flag as fan-in")
    
    with col2:
        time_window = st.slider("Time Window (blocks)", 10, 500, 100,
                               help="Block window for temporal clustering")
        amount_similarity = st.slider("Amount Similarity", 0.05, 0.5, 0.15,
                                     help="Max variance for split detection")
    
    with col3:
        min_layers = st.slider("Min Layers", 2, 5, 2,
                              help="Minimum layers for layering detection")
        max_layers = st.slider("Max Layers", 3, 10, 6,
                              help="Maximum layers to trace")
    
    if st.button("🔍 Run Detection", type="primary", use_container_width=True):
        with st.spinner("Detecting smurfing patterns..."):
            try:
                loader = st.session_state.data_loader
                edges_df = loader.get_edges_dataframe()
                
                detector = SmurfingDetector(
                    fan_out_threshold=fan_out_threshold,
                    fan_in_threshold=fan_in_threshold,
                    time_window=time_window,
                    amount_similarity_threshold=amount_similarity,
                    min_layer_depth=min_layers,
                    max_layer_depth=max_layers
                )
                
                detector.build_wallet_graph(edges_df)
                results = detector.detect_all_patterns()
                wallet_scores = detector.calculate_wallet_suspicion_scores()
                
                st.session_state.smurfing_detector = detector
                st.session_state.patterns_detected = True
                st.session_state.wallet_scores = wallet_scores
                
                st.success(f"✅ Detection complete! Found {len(detector.detected_patterns)} patterns.")
                st.rerun()
                
            except Exception as e:
                st.error(f"❌ Detection error: {str(e)}")
    
    # Display results
    if st.session_state.patterns_detected:
        detector = st.session_state.smurfing_detector
        summary = detector.get_pattern_summary()
        
        st.markdown("---")
        st.subheader("📊 Detection Results")
        
        # Summary metrics
        col1, col2, col3, col4 = st.columns(4)
        
        with col1:
            render_metric_card("Total Patterns", f"{summary['total_patterns']}")
        with col2:
            render_metric_card("High Risk", f"{summary['high_risk_count']}", color="#EF4444")
        with col3:
            render_metric_card("Medium Risk", f"{summary['medium_risk_count']}", color="#F59E0B")
        with col4:
            render_metric_card("Low Risk", f"{summary['low_risk_count']}", color="#10B981")
        
        # Pattern type breakdown
        col1, col2 = st.columns(2)
        
        with col1:
            if summary['by_type']:
                fig = go.Figure(data=[go.Bar(
                    x=list(summary['by_type'].keys()),
                    y=list(summary['by_type'].values()),
                    marker_color=['#00D4FF', '#7C3AED', '#F59E0B', '#EF4444', '#10B981'][:len(summary['by_type'])]
                )])
                
                fig.update_layout(
                    title="Patterns by Type",
                    paper_bgcolor='rgba(0,0,0,0)',
                    plot_bgcolor='rgba(0,0,0,0)',
                    font={'color': '#E2E8F0'},
                    height=300,
                    xaxis=dict(gridcolor='#334155'),
                    yaxis=dict(gridcolor='#334155')
                )
                
                st.plotly_chart(fig, use_container_width=True)
        
        with col2:
            fig = create_risk_gauge(
                summary['high_risk_count'] / max(1, summary['total_patterns']) * 100,
                "High Risk Pattern %"
            )
            st.plotly_chart(fig, use_container_width=True)
        
        # Detailed pattern list
        st.subheader("🔎 Detected Patterns")
        
        pattern_type_filter = st.multiselect(
            "Filter by Pattern Type",
            options=['fan_out', 'fan_in', 'peeling_chain', 'cyclic', 'layering'],
            default=['fan_out', 'fan_in', 'layering']
        )
        
        filtered_patterns = [p for p in detector.detected_patterns 
                           if p.pattern_type in pattern_type_filter]
        
        for i, pattern in enumerate(filtered_patterns[:20]):  # Show first 20
            with st.expander(f"🎯 {pattern.pattern_type.upper()} - Risk: {pattern.risk_score:.1f}"):
                col1, col2 = st.columns([1, 1])
                
                with col1:
                    risk_class = 'high' if pattern.risk_score >= 70 else ('medium' if pattern.risk_score >= 40 else 'low')
                    st.markdown(f"""
                    <div class="pattern-card">
                        <p><span class="risk-{risk_class}">Risk: {pattern.risk_score:.1f}</span></p>
                        <p><strong>Description:</strong> {pattern.description}</p>
                        <p><strong>Total Amount:</strong> {pattern.total_amount:.6f} BTC</p>
                        <p><strong>Layers:</strong> {pattern.layer_count}</p>
                        <p><strong>Source Wallets:</strong> {len(pattern.source_wallets)}</p>
                        <p><strong>Intermediate Wallets:</strong> {len(pattern.intermediate_wallets)}</p>
                        <p><strong>Destination Wallets:</strong> {len(pattern.destination_wallets)}</p>
                    </div>
                    """, unsafe_allow_html=True)
                
                with col2:
                    fig = create_pattern_network(pattern, detector)
                    st.plotly_chart(fig, use_container_width=True)


def tab_wallet_scores():
    """Wallet Suspicion Scores Tab"""
    st.header("📋 Wallet Suspicion Scores")
    
    if not st.session_state.patterns_detected:
        st.warning("⚠️ Please run smurfing detection first.")
        return
    
    detector = st.session_state.smurfing_detector
    scores = st.session_state.wallet_scores
    
    # High risk wallets
    high_risk = detector.get_high_risk_wallets(threshold=60)
    
    st.subheader(f"🚨 High Risk Wallets ({len(high_risk)})")
    
    if high_risk:
        # Create DataFrame for display
        score_data = []
        for score in sorted(high_risk, key=lambda x: x.overall_score, reverse=True)[:50]:
            score_data.append({
                'Wallet': score.wallet_address[:20] + '...',
                'Overall Score': score.overall_score,
                'Fan-out': score.fan_out_score,
                'Fan-in': score.fan_in_score,
                'Velocity': score.velocity_score,
                'Risk Factors': ', '.join(score.risk_factors[:3])
            })
        
        df = pd.DataFrame(score_data)
        
        # Display as styled dataframe
        st.dataframe(
            df,
            use_container_width=True,
            hide_index=True,
            column_config={
                'Overall Score': st.column_config.ProgressColumn(
                    min_value=0,
                    max_value=100,
                    format="%.1f"
                ),
                'Fan-out': st.column_config.ProgressColumn(
                    min_value=0,
                    max_value=100,
                    format="%.1f"
                ),
                'Fan-in': st.column_config.ProgressColumn(
                    min_value=0,
                    max_value=100,
                    format="%.1f"
                ),
                'Velocity': st.column_config.ProgressColumn(
                    min_value=0,
                    max_value=100,
                    format="%.1f"
                )
            }
        )
        
        # Score distribution
        st.subheader("📊 Score Distribution")
        
        all_scores = [s.overall_score for s in scores.values()]
        
        fig = go.Figure(data=[go.Histogram(
            x=all_scores,
            nbinsx=20,
            marker_color='#7C3AED'
        )])
        
        fig.add_vline(x=60, line_dash="dash", line_color="#EF4444", 
                     annotation_text="High Risk Threshold")
        fig.add_vline(x=40, line_dash="dash", line_color="#F59E0B",
                     annotation_text="Medium Risk Threshold")
        
        fig.update_layout(
            title="Wallet Suspicion Score Distribution",
            xaxis_title="Suspicion Score",
            yaxis_title="Count",
            paper_bgcolor='rgba(0,0,0,0)',
            plot_bgcolor='rgba(0,0,0,0)',
            font={'color': '#E2E8F0'},
            xaxis=dict(gridcolor='#334155'),
            yaxis=dict(gridcolor='#334155'),
            height=400
        )
        
        st.plotly_chart(fig, use_container_width=True)
        
        # Wallet lookup
        st.subheader("🔍 Wallet Lookup")
        
        wallet_search = st.text_input("Enter wallet address to check")
        
        if wallet_search:
            matching = [k for k in scores.keys() if wallet_search.lower() in k.lower()]
            
            if matching:
                wallet = matching[0]
                score = scores[wallet]
                
                col1, col2 = st.columns(2)
                
                with col1:
                    fig = create_risk_gauge(score.overall_score, "Overall Suspicion")
                    st.plotly_chart(fig, use_container_width=True)
                
                with col2:
                    st.markdown(f"""
                    <div class="metric-card">
                        <h3 style="color: #00D4FF;">Wallet: {wallet[:30]}...</h3>
                        <hr style="border-color: #334155;">
                        <p>🎯 <strong>Overall Score:</strong> {score.overall_score:.1f}</p>
                        <p>📤 <strong>Fan-out Score:</strong> {score.fan_out_score:.1f}</p>
                        <p>📥 <strong>Fan-in Score:</strong> {score.fan_in_score:.1f}</p>
                        <p>⚡ <strong>Velocity Score:</strong> {score.velocity_score:.1f}</p>
                        <p>💰 <strong>Amount Score:</strong> {score.amount_score:.1f}</p>
                        <p>🔗 <strong>Structural Score:</strong> {score.structural_score:.1f}</p>
                        <p>⏰ <strong>Temporal Score:</strong> {score.temporal_score:.1f}</p>
                        <hr style="border-color: #334155;">
                        <p><strong>Risk Factors:</strong></p>
                        <ul>{"".join([f"<li>{rf}</li>" for rf in score.risk_factors])}</ul>
                    </div>
                    """, unsafe_allow_html=True)
            else:
                st.info("No wallet found matching that address.")
    else:
        st.info("No high-risk wallets detected with current thresholds.")


def tab_gnn_training():
    """GNN Model Training Tab"""
    st.header("🧠 GNN Model Training")
    
    if st.session_state.graph_data is None:
        st.warning("⚠️ Please preprocess data first in the Data Overview tab.")
        return
    
    graph_data = st.session_state.graph_data
    
    # Model configuration
    st.subheader("🎛️ Model Configuration")
    
    col1, col2, col3 = st.columns(3)
    
    with col1:
        model_type = st.selectbox(
            "Model Architecture",
            options=['GCN', 'GAT', 'GraphSAGE', 'AML'],
            help="AML is specialized for money laundering detection"
        )
        
        hidden_dim = st.selectbox("Hidden Dimension", [64, 128, 256], index=1)
    
    with col2:
        num_layers = st.slider("Number of Layers", 2, 5, 3)
        dropout = st.slider("Dropout Rate", 0.0, 0.7, 0.3)
    
    with col3:
        learning_rate = st.select_slider(
            "Learning Rate",
            options=[0.001, 0.005, 0.01, 0.05],
            value=0.01
        )
        epochs = st.slider("Max Epochs", 50, 500, 200)
    
    # Class weighting
    use_class_weights = st.checkbox("Use Class Weights (for imbalanced data)", value=True)
    
    if st.button("🚀 Train Model", type="primary", use_container_width=True):
        with st.spinner("Training GNN model..."):
            try:
                # Prepare data
                features = torch.FloatTensor(graph_data.features)
                labels = torch.LongTensor(graph_data.labels)
                train_mask = torch.BoolTensor(graph_data.train_mask)
                val_mask = torch.BoolTensor(graph_data.val_mask)
                
                # Normalize adjacency
                adj = normalize_adjacency(graph_data.adjacency)
                
                # Calculate class weights
                class_weights = None
                if use_class_weights:
                    train_labels = labels[train_mask].numpy()
                    counts = np.bincount(train_labels)
                    weights = len(train_labels) / (len(counts) * counts + 1e-10)
                    class_weights = torch.FloatTensor(weights)
                
                # Create model
                model = get_model(
                    model_type=model_type,
                    input_dim=features.shape[1],
                    hidden_dim=hidden_dim,
                    output_dim=2,
                    num_layers=num_layers,
                    dropout=dropout
                )
                
                # Create trainer
                trainer = Trainer(
                    model,
                    learning_rate=learning_rate,
                    class_weights=class_weights
                )
                
                # Training progress
                progress_bar = st.progress(0)
                status_text = st.empty()
                
                # Custom training loop with progress
                best_val_acc = 0
                for epoch in range(epochs):
                    train_loss, train_acc = trainer.train_epoch(features, adj, labels, train_mask)
                    val_loss, val_acc, _, _ = trainer.evaluate(features, adj, labels, val_mask)
                    
                    trainer.train_losses.append(train_loss)
                    trainer.val_losses.append(val_loss)
                    trainer.train_accs.append(train_acc)
                    trainer.val_accs.append(val_acc)
                    
                    if val_acc > best_val_acc:
                        best_val_acc = val_acc
                    
                    progress_bar.progress((epoch + 1) / epochs)
                    status_text.text(f"Epoch {epoch+1}/{epochs} - Val Acc: {val_acc:.4f} - Best: {best_val_acc:.4f}")
                    
                    # Early stopping check
                    if len(trainer.val_accs) > 30:
                        recent = trainer.val_accs[-20:]
                        if max(recent) < best_val_acc - 0.05:
                            status_text.text(f"Early stopping at epoch {epoch+1}")
                            break
                
                st.session_state.model = model
                st.session_state.trainer = trainer
                st.session_state.training_history = {
                    'train_losses': trainer.train_losses,
                    'val_losses': trainer.val_losses,
                    'train_accs': trainer.train_accs,
                    'val_accs': trainer.val_accs
                }
                
                st.success(f"✅ Training complete! Best validation accuracy: {best_val_acc:.4f}")
                
            except Exception as e:
                st.error(f"❌ Training error: {str(e)}")
                import traceback
                st.code(traceback.format_exc())
    
    # Display training history
    if st.session_state.training_history:
        st.markdown("---")
        st.subheader("📈 Training Progress")
        
        history = st.session_state.training_history
        
        col1, col2 = st.columns(2)
        
        with col1:
            fig = go.Figure()
            fig.add_trace(go.Scatter(
                y=history['train_losses'],
                name='Train Loss',
                line=dict(color='#00D4FF')
            ))
            fig.add_trace(go.Scatter(
                y=history['val_losses'],
                name='Val Loss',
                line=dict(color='#7C3AED')
            ))
            
            fig.update_layout(
                title="Loss Curves",
                xaxis_title="Epoch",
                yaxis_title="Loss",
                paper_bgcolor='rgba(0,0,0,0)',
                plot_bgcolor='rgba(0,0,0,0)',
                font={'color': '#E2E8F0'},
                xaxis=dict(gridcolor='#334155'),
                yaxis=dict(gridcolor='#334155'),
                height=350
            )
            
            st.plotly_chart(fig, use_container_width=True)
        
        with col2:
            fig = go.Figure()
            fig.add_trace(go.Scatter(
                y=history['train_accs'],
                name='Train Acc',
                line=dict(color='#10B981')
            ))
            fig.add_trace(go.Scatter(
                y=history['val_accs'],
                name='Val Acc',
                line=dict(color='#F59E0B')
            ))
            
            fig.update_layout(
                title="Accuracy Curves",
                xaxis_title="Epoch",
                yaxis_title="Accuracy",
                paper_bgcolor='rgba(0,0,0,0)',
                plot_bgcolor='rgba(0,0,0,0)',
                font={'color': '#E2E8F0'},
                xaxis=dict(gridcolor='#334155'),
                yaxis=dict(gridcolor='#334155'),
                height=350
            )
            
            st.plotly_chart(fig, use_container_width=True)


def tab_evaluation():
    """Model Evaluation Tab"""
    st.header("📊 Model Evaluation")
    
    if st.session_state.model is None:
        st.warning("⚠️ Please train a model first.")
        return
    
    model = st.session_state.model
    trainer = st.session_state.trainer
    graph_data = st.session_state.graph_data
    
    # Prepare data
    features = torch.FloatTensor(graph_data.features)
    labels = torch.LongTensor(graph_data.labels)
    test_mask = torch.BoolTensor(graph_data.test_mask)
    adj = normalize_adjacency(graph_data.adjacency)
    
    # Evaluate
    test_loss, test_acc, predictions, probabilities = trainer.evaluate(
        features, adj, labels, test_mask
    )
    
    true_labels = labels[test_mask].numpy()
    
    # Store predictions
    st.session_state.predictions = {
        'predictions': predictions,
        'probabilities': probabilities,
        'true_labels': true_labels
    }
    
    # Metrics
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        render_metric_card("Test Accuracy", f"{test_acc*100:.1f}%", color="#10B981")
    with col2:
        render_metric_card("Test Loss", f"{test_loss:.4f}")
    
    # Calculate additional metrics
    from sklearn.metrics import precision_score, recall_score, f1_score, roc_auc_score
    
    precision = precision_score(true_labels, predictions, zero_division=0)
    recall = recall_score(true_labels, predictions, zero_division=0)
    f1 = f1_score(true_labels, predictions, zero_division=0)
    
    try:
        auc = roc_auc_score(true_labels, probabilities[:, 1])
    except:
        auc = 0.5
    
    with col3:
        render_metric_card("F1 Score", f"{f1:.3f}", color="#7C3AED")
    with col4:
        render_metric_card("AUC-ROC", f"{auc:.3f}", color="#F59E0B")
    
    st.markdown("---")
    
    col1, col2 = st.columns(2)
    
    with col1:
        # Confusion Matrix
        from sklearn.metrics import confusion_matrix
        cm = confusion_matrix(true_labels, predictions)
        
        fig = go.Figure(data=go.Heatmap(
            z=cm,
            x=['Predicted Licit', 'Predicted Illicit'],
            y=['Actual Licit', 'Actual Illicit'],
            colorscale='Blues',
            text=cm,
            texttemplate='%{text}',
            textfont={'size': 16}
        ))
        
        fig.update_layout(
            title="Confusion Matrix",
            paper_bgcolor='rgba(0,0,0,0)',
            plot_bgcolor='rgba(0,0,0,0)',
            font={'color': '#E2E8F0'},
            height=400
        )
        
        st.plotly_chart(fig, use_container_width=True)
    
    with col2:
        # ROC Curve
        from sklearn.metrics import roc_curve
        
        fpr, tpr, _ = roc_curve(true_labels, probabilities[:, 1])
        
        fig = go.Figure()
        fig.add_trace(go.Scatter(
            x=fpr, y=tpr,
            mode='lines',
            name=f'ROC (AUC = {auc:.3f})',
            line=dict(color='#00D4FF', width=2)
        ))
        fig.add_trace(go.Scatter(
            x=[0, 1], y=[0, 1],
            mode='lines',
            name='Random',
            line=dict(color='#64748B', width=1, dash='dash')
        ))
        
        fig.update_layout(
            title="ROC Curve",
            xaxis_title="False Positive Rate",
            yaxis_title="True Positive Rate",
            paper_bgcolor='rgba(0,0,0,0)',
            plot_bgcolor='rgba(0,0,0,0)',
            font={'color': '#E2E8F0'},
            xaxis=dict(gridcolor='#334155'),
            yaxis=dict(gridcolor='#334155'),
            height=400
        )
        
        st.plotly_chart(fig, use_container_width=True)
    
    # Detailed metrics table
    st.subheader("📋 Detailed Metrics")
    
    metrics_df = pd.DataFrame({
        'Metric': ['Accuracy', 'Precision', 'Recall', 'F1 Score', 'AUC-ROC'],
        'Value': [test_acc, precision, recall, f1, auc],
        'Description': [
            'Overall correct predictions',
            'Precision for illicit class',
            'Recall for illicit class',
            'Harmonic mean of precision and recall',
            'Area under ROC curve'
        ]
    })
    
    st.dataframe(metrics_df, use_container_width=True, hide_index=True)


def tab_compliance_report():
    """Compliance Report Tab"""
    st.header("📄 Compliance Report")
    
    if not st.session_state.patterns_detected:
        st.warning("⚠️ Please run smurfing detection first.")
        return
    
    detector = st.session_state.smurfing_detector
    
    st.subheader("📋 Suspicious Activity Report (SAR)")
    
    # Generate report
    report_df = detector.export_compliance_report()
    
    if len(report_df) > 0:
        # Summary
        col1, col2, col3 = st.columns(3)
        
        with col1:
            render_metric_card("Total SARs", f"{len(report_df)}")
        with col2:
            high_count = len(report_df[report_df['risk_level'] == 'HIGH'])
            render_metric_card("High Priority", f"{high_count}", color="#EF4444")
        with col3:
            total_btc = report_df['total_amount_btc'].sum()
            render_metric_card("Total BTC Flagged", f"{total_btc:.4f}")
        
        st.markdown("---")
        
        # Filter options
        col1, col2 = st.columns(2)
        
        with col1:
            risk_filter = st.multiselect(
                "Filter by Risk Level",
                options=['HIGH', 'MEDIUM', 'LOW'],
                default=['HIGH', 'MEDIUM']
            )
        
        with col2:
            pattern_filter = st.multiselect(
                "Filter by Pattern Type",
                options=report_df['pattern_type'].unique().tolist(),
                default=report_df['pattern_type'].unique().tolist()
            )
        
        # Apply filters
        filtered_df = report_df[
            (report_df['risk_level'].isin(risk_filter)) &
            (report_df['pattern_type'].isin(pattern_filter))
        ]
        
        # Display report
        st.dataframe(
            filtered_df,
            use_container_width=True,
            hide_index=True,
            column_config={
                'risk_score': st.column_config.ProgressColumn(
                    "Risk Score",
                    min_value=0,
                    max_value=100,
                    format="%.1f"
                ),
                'total_amount_btc': st.column_config.NumberColumn(
                    "Amount (BTC)",
                    format="%.6f"
                )
            }
        )
        
        # Export options
        st.markdown("---")
        st.subheader("📥 Export Report")
        
        col1, col2, col3 = st.columns(3)
        
        with col1:
            csv = filtered_df.to_csv(index=False)
            st.download_button(
                "📥 Download CSV",
                csv,
                f"aml_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv",
                "text/csv",
                use_container_width=True
            )
        
        with col2:
            # JSON export
            json_data = filtered_df.to_json(orient='records', indent=2)
            st.download_button(
                "📥 Download JSON",
                json_data,
                f"aml_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json",
                "application/json",
                use_container_width=True
            )
        
        with col3:
            # Generate executive summary
            summary = f"""
EXECUTIVE SUMMARY - AML Detection Report
Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
================================================

OVERVIEW
--------
Total Suspicious Activities: {len(report_df)}
High Risk Cases: {len(report_df[report_df['risk_level'] == 'HIGH'])}
Medium Risk Cases: {len(report_df[report_df['risk_level'] == 'MEDIUM'])}
Low Risk Cases: {len(report_df[report_df['risk_level'] == 'LOW'])}

FINANCIAL IMPACT
----------------
Total Suspicious Amount: {report_df['total_amount_btc'].sum():.6f} BTC
Average Pattern Layers: {report_df['layer_count'].mean():.1f}

PATTERN BREAKDOWN
-----------------
{report_df['pattern_type'].value_counts().to_string()}

RECOMMENDATION
--------------
Immediate review recommended for {len(report_df[report_df['risk_level'] == 'HIGH'])} high-risk cases.
            """
            
            st.download_button(
                "📥 Download Summary",
                summary,
                f"aml_summary_{datetime.now().strftime('%Y%m%d_%H%M%S')}.txt",
                "text/plain",
                use_container_width=True
            )
    else:
        st.info("No patterns detected to include in report.")


def tab_network_viz():
    """Network Visualization Tab"""
    st.header("🕸️ Network Visualization")
    
    if not st.session_state.data_loaded:
        st.warning("⚠️ Please load data first.")
        return
    
    loader = st.session_state.data_loader
    
    # Visualization options
    col1, col2 = st.columns(2)
    
    with col1:
        max_nodes = st.slider("Max Nodes to Display", 50, 500, 200)
    
    with col2:
        layout_type = st.selectbox("Layout", ['spring', 'circular', 'kamada_kawai'])
    
    color_by = st.radio("Color By", ['Class', 'Suspicion Score'], horizontal=True)
    
    if st.button("🎨 Generate Visualization", use_container_width=True):
        with st.spinner("Generating network visualization..."):
            try:
                edges_df = loader.get_edges_dataframe()
                
                # Sample edges
                if len(edges_df) > max_nodes * 3:
                    edges_df = edges_df.sample(n=max_nodes * 3, random_state=42)
                
                # Build graph
                G = nx.from_pandas_edgelist(
                    edges_df,
                    source='source',
                    target='target',
                    create_using=nx.DiGraph()
                )
                
                # Limit nodes
                if len(G.nodes()) > max_nodes:
                    nodes = list(G.nodes())[:max_nodes]
                    G = G.subgraph(nodes)
                
                # Layout
                if layout_type == 'spring':
                    pos = nx.spring_layout(G, k=2, iterations=50, seed=42)
                elif layout_type == 'circular':
                    pos = nx.circular_layout(G)
                else:
                    pos = nx.kamada_kawai_layout(G)
                
                # Create edge traces
                edge_x, edge_y = [], []
                for edge in G.edges():
                    x0, y0 = pos[edge[0]]
                    x1, y1 = pos[edge[1]]
                    edge_x.extend([x0, x1, None])
                    edge_y.extend([y0, y1, None])
                
                edge_trace = go.Scatter(
                    x=edge_x, y=edge_y,
                    line=dict(width=0.5, color='#475569'),
                    hoverinfo='none',
                    mode='lines'
                )
                
                # Node colors based on selection
                node_colors = []
                node_sizes = []
                node_text = []
                
                for node in G.nodes():
                    if color_by == 'Class' and loader.graph_data:
                        idx = loader.graph_data.id_to_idx.get(str(node))
                        if idx is not None:
                            label = loader.graph_data.labels[idx]
                            color = '#EF4444' if label == 1 else '#10B981'
                        else:
                            color = '#64748B'
                    elif color_by == 'Suspicion Score' and st.session_state.wallet_scores:
                        score = st.session_state.wallet_scores.get(str(node))
                        if score:
                            if score.overall_score >= 70:
                                color = '#EF4444'
                            elif score.overall_score >= 40:
                                color = '#F59E0B'
                            else:
                                color = '#10B981'
                        else:
                            color = '#64748B'
                    else:
                        color = '#00D4FF'
                    
                    node_colors.append(color)
                    node_sizes.append(10 + G.degree(node) * 2)
                    node_text.append(str(node)[:15])
                
                node_x = [pos[node][0] for node in G.nodes()]
                node_y = [pos[node][1] for node in G.nodes()]
                
                node_trace = go.Scatter(
                    x=node_x, y=node_y,
                    mode='markers',
                    hovertext=node_text,
                    hoverinfo='text',
                    marker=dict(
                        size=node_sizes,
                        color=node_colors,
                        line=dict(width=1, color='#1E293B')
                    )
                )
                
                fig = go.Figure(data=[edge_trace, node_trace])
                
                fig.update_layout(
                    title=f"Transaction Network ({len(G.nodes())} nodes, {len(G.edges())} edges)",
                    showlegend=False,
                    paper_bgcolor='rgba(0,0,0,0)',
                    plot_bgcolor='rgba(0,0,0,0)',
                    font={'color': '#E2E8F0'},
                    xaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
                    yaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
                    height=600
                )
                
                st.plotly_chart(fig, use_container_width=True)
                
                # Network statistics
                st.subheader("📊 Network Statistics")
                
                col1, col2, col3, col4 = st.columns(4)
                
                with col1:
                    st.metric("Nodes", len(G.nodes()))
                with col2:
                    st.metric("Edges", len(G.edges()))
                with col3:
                    st.metric("Avg Degree", f"{sum(dict(G.degree()).values()) / len(G.nodes()):.2f}")
                with col4:
                    try:
                        density = nx.density(G)
                        st.metric("Density", f"{density:.4f}")
                    except:
                        st.metric("Density", "N/A")
                
            except Exception as e:
                st.error(f"❌ Visualization error: {str(e)}")


def main():
    """Main application entry point"""
    init_session_state()
    render_header()
    
    # Create tabs
    tabs = st.tabs([
        "📊 Data Overview",
        "🕵️ Smurfing Detection", 
        "📋 Wallet Scores",
        "🧠 GNN Training",
        "📈 Evaluation",
        "📄 Compliance Report",
        "🕸️ Network"
    ])
    
    with tabs[0]:
        tab_data_overview()
    
    with tabs[1]:
        tab_smurfing_detection()
    
    with tabs[2]:
        tab_wallet_scores()
    
    with tabs[3]:
        tab_gnn_training()
    
    with tabs[4]:
        tab_evaluation()
    
    with tabs[5]:
        tab_compliance_report()
    
    with tabs[6]:
        tab_network_viz()
    
    # Sidebar info
    with st.sidebar:
        st.markdown("## 🔍 System Status")
        
        status_items = [
            ("Data Loaded", st.session_state.data_loaded),
            ("Data Preprocessed", st.session_state.graph_data is not None),
            ("Patterns Detected", st.session_state.patterns_detected),
            ("Model Trained", st.session_state.model is not None)
        ]
        
        for label, status in status_items:
            icon = "✅" if status else "⬜"
            st.markdown(f"{icon} {label}")
        
        st.markdown("---")
        st.markdown("### 📖 Quick Guide")
        st.markdown("""
        1. **Load Data** - Start with Data Overview
        2. **Detect Patterns** - Run smurfing detection
        3. **Train GNN** - Build classification model
        4. **Evaluate** - Check model performance
        5. **Export** - Generate compliance reports
        """)
        
        st.markdown("---")
        st.markdown("### ℹ️ About")
        st.markdown("""
        **Blockchain AML Detection System**
        
        Detects money laundering patterns:
        - 🔄 Fan-out (splitting)
        - 📥 Fan-in (collection)
        - 🔗 Peeling chains
        - ♻️ Cyclic flows
        - 📊 Multi-layer laundering
        """)


if __name__ == "__main__":
    main()
