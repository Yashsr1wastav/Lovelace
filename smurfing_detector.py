"""
Optimized Smurfing / Layering Detection Module for Blockchain AML System
Uses vectorized operations for fast detection
"""

import numpy as np
import pandas as pd
from collections import defaultdict
from typing import Dict, List, Tuple, Set, Optional
from dataclasses import dataclass
import networkx as nx


@dataclass
class SmurfingPattern:
    """Container for detected smurfing pattern"""
    pattern_type: str
    source_wallets: List[str]
    intermediate_wallets: List[str]
    destination_wallets: List[str]
    total_amount: float
    risk_score: float
    layer_count: int
    timestamp_range: Tuple[int, int]
    description: str


@dataclass 
class WalletSuspicionScore:
    """Suspicion score for a wallet"""
    wallet_address: str
    overall_score: float
    fan_out_score: float
    fan_in_score: float
    velocity_score: float
    amount_score: float
    structural_score: float
    temporal_score: float
    risk_factors: List[str]


class SmurfingDetector:
    """
    Optimized smurfing and layering pattern detector
    """
    
    def __init__(self, 
                 fan_out_threshold: int = 5,
                 fan_in_threshold: int = 5,
                 time_window: int = 100,
                 amount_similarity_threshold: float = 0.15,
                 min_layer_depth: int = 2,
                 max_layer_depth: int = 6):
        
        self.fan_out_threshold = fan_out_threshold
        self.fan_in_threshold = fan_in_threshold
        self.time_window = time_window
        self.amount_similarity_threshold = amount_similarity_threshold
        self.min_layer_depth = min_layer_depth
        self.max_layer_depth = max_layer_depth
        
        self.graph = None
        self.edges_df = None
        self.detected_patterns = []
        self.wallet_scores = {}
        self._out_degree = {}
        self._in_degree = {}
        
    def build_wallet_graph(self, edges_df: pd.DataFrame, 
                           wallet_features: pd.DataFrame = None) -> nx.DiGraph:
        """Build graph using vectorized operations"""
        print("  Building wallet graph (optimized)...")
        
        self.edges_df = edges_df.copy()
        
        # Ensure column names
        if 'txId1' in edges_df.columns:
            self.edges_df = edges_df.rename(columns={'txId1': 'source', 'txId2': 'target'})
        
        # Convert to string for consistency
        self.edges_df['source'] = self.edges_df['source'].astype(str)
        self.edges_df['target'] = self.edges_df['target'].astype(str)
        
        # Add default columns if missing
        if 'amount' not in self.edges_df.columns:
            self.edges_df['amount'] = 1.0
        if 'block' not in self.edges_df.columns:
            self.edges_df['block'] = 0
        
        # Aggregate edges using groupby (FAST)
        agg_edges = self.edges_df.groupby(['source', 'target']).agg({
            'amount': 'sum',
            'block': lambda x: list(x)
        }).reset_index()
        agg_edges['tx_count'] = agg_edges['block'].apply(len)
        
        # Build graph from edge list (FAST)
        self.graph = nx.from_pandas_edgelist(
            agg_edges, 
            source='source', 
            target='target',
            edge_attr=['amount', 'tx_count', 'block'],
            create_using=nx.DiGraph()
        )
        
        # Pre-compute degrees (FAST)
        self._out_degree = dict(self.graph.out_degree())
        self._in_degree = dict(self.graph.in_degree())
        
        print(f"  Graph built: {self.graph.number_of_nodes()} nodes, {self.graph.number_of_edges()} edges")
        return self.graph
    
    def detect_fan_out_patterns(self) -> List[SmurfingPattern]:
        """Detect fan-out patterns using vectorized degree check"""
        patterns = []
        
        # Find high out-degree nodes (FAST)
        fan_out_nodes = [n for n, d in self._out_degree.items() 
                        if d >= self.fan_out_threshold]
        
        print(f"  Checking {len(fan_out_nodes)} potential fan-out nodes...")
        
        for node in fan_out_nodes[:100]:  # Limit to top 100 for speed
            successors = list(self.graph.successors(node))
            amounts = [self.graph[node][s].get('amount', 0) for s in successors]
            
            if len(amounts) > 1:
                mean_amt = np.mean(amounts)
                if mean_amt > 0:
                    cv = np.std(amounts) / mean_amt
                    
                    if cv < self.amount_similarity_threshold:
                        risk_score = min(100, 40 + len(successors) * 3)
                        
                        patterns.append(SmurfingPattern(
                            pattern_type='fan_out',
                            source_wallets=[node],
                            intermediate_wallets=[],
                            destination_wallets=successors[:10],
                            total_amount=sum(amounts),
                            risk_score=risk_score,
                            layer_count=1,
                            timestamp_range=(0, 0),
                            description=f"Fan-out: {node[:20]}... → {len(successors)} wallets"
                        ))
        
        return patterns
    
    def detect_fan_in_patterns(self) -> List[SmurfingPattern]:
        """Detect fan-in patterns using vectorized degree check"""
        patterns = []
        
        # Find high in-degree nodes (FAST)
        fan_in_nodes = [n for n, d in self._in_degree.items() 
                       if d >= self.fan_in_threshold]
        
        print(f"  Checking {len(fan_in_nodes)} potential fan-in nodes...")
        
        for node in fan_in_nodes[:100]:  # Limit for speed
            predecessors = list(self.graph.predecessors(node))
            amounts = [self.graph[p][node].get('amount', 0) for p in predecessors]
            
            total_amount = sum(amounts)
            risk_score = min(100, 35 + len(predecessors) * 3)
            
            patterns.append(SmurfingPattern(
                pattern_type='fan_in',
                source_wallets=predecessors[:10],
                intermediate_wallets=[],
                destination_wallets=[node],
                total_amount=total_amount,
                risk_score=risk_score,
                layer_count=1,
                timestamp_range=(0, 0),
                description=f"Fan-in: {len(predecessors)} wallets → {node[:20]}..."
            ))
        
        return patterns
    
    def detect_peeling_chains(self) -> List[SmurfingPattern]:
        """Detect peeling chains - simplified and fast"""
        patterns = []
        
        # Find nodes with exactly 2 outputs (characteristic of peeling)
        peel_candidates = [n for n, d in self._out_degree.items() if d == 2]
        
        print(f"  Checking {min(len(peel_candidates), 50)} peeling candidates...")
        
        visited = set()
        
        for start in peel_candidates[:50]:  # Limit for speed
            if start in visited:
                continue
            
            chain = [start]
            current = start
            
            for _ in range(self.max_layer_depth):
                if self._out_degree.get(current, 0) != 2:
                    break
                
                successors = list(self.graph.successors(current))
                if len(successors) != 2:
                    break
                
                # Pick the one with higher amount (main chain)
                amounts = [(s, self.graph[current][s].get('amount', 0)) for s in successors]
                amounts.sort(key=lambda x: x[1], reverse=True)
                next_node = amounts[0][0]
                
                if next_node in chain or next_node in visited:
                    break
                
                chain.append(next_node)
                current = next_node
            
            if len(chain) >= self.min_layer_depth:
                visited.update(chain)
                
                patterns.append(SmurfingPattern(
                    pattern_type='peeling_chain',
                    source_wallets=[chain[0]],
                    intermediate_wallets=chain[1:-1],
                    destination_wallets=[chain[-1]],
                    total_amount=0,
                    risk_score=min(100, 45 + len(chain) * 8),
                    layer_count=len(chain),
                    timestamp_range=(0, 0),
                    description=f"Peeling chain: {len(chain)} hops"
                ))
        
        return patterns
    
    def detect_cyclic_flows(self) -> List[SmurfingPattern]:
        """Detect cycles - limited search for speed"""
        patterns = []
        
        print("  Detecting cycles (limited search)...")
        
        # Only check small subgraphs for cycles
        try:
            # Find strongly connected components (fast)
            sccs = list(nx.strongly_connected_components(self.graph))
            cyclic_sccs = [scc for scc in sccs if len(scc) > 1 and len(scc) <= 10]
            
            for scc in cyclic_sccs[:20]:  # Limit
                scc_list = list(scc)
                patterns.append(SmurfingPattern(
                    pattern_type='cyclic',
                    source_wallets=[scc_list[0]],
                    intermediate_wallets=scc_list[1:-1] if len(scc_list) > 2 else [],
                    destination_wallets=[scc_list[-1]],
                    total_amount=0,
                    risk_score=min(100, 50 + len(scc_list) * 5),
                    layer_count=len(scc_list),
                    timestamp_range=(0, 0),
                    description=f"Cyclic component: {len(scc_list)} wallets"
                ))
        except Exception as e:
            print(f"  Cycle detection skipped: {e}")
        
        return patterns
    
    def detect_full_layering(self) -> List[SmurfingPattern]:
        """Detect layering - simplified for speed"""
        patterns = []
        
        print("  Detecting layering patterns...")
        
        # Find fan-out sources and fan-in destinations
        fan_out_nodes = [n for n, d in self._out_degree.items() 
                        if d >= self.fan_out_threshold][:20]
        fan_in_nodes = [n for n, d in self._in_degree.items() 
                       if d >= self.fan_in_threshold][:20]
        
        # Check for paths between them (limited)
        checked = 0
        for source in fan_out_nodes[:10]:
            for target in fan_in_nodes[:10]:
                if source == target:
                    continue
                
                try:
                    # Check if path exists (fast)
                    if nx.has_path(self.graph, source, target):
                        path_len = nx.shortest_path_length(self.graph, source, target)
                        
                        if self.min_layer_depth <= path_len <= self.max_layer_depth:
                            patterns.append(SmurfingPattern(
                                pattern_type='layering',
                                source_wallets=[source],
                                intermediate_wallets=[],
                                destination_wallets=[target],
                                total_amount=0,
                                risk_score=min(100, 60 + path_len * 5),
                                layer_count=path_len,
                                timestamp_range=(0, 0),
                                description=f"Layering: {path_len} layers from fan-out to fan-in"
                            ))
                            checked += 1
                            
                            if checked >= 20:  # Limit patterns
                                break
                except:
                    continue
            
            if checked >= 20:
                break
        
        return patterns
    
    def detect_all_patterns(self) -> Dict[str, List[SmurfingPattern]]:
        """Run all detection algorithms"""
        print("Running pattern detection...")
        
        results = {}
        
        results['fan_out'] = self.detect_fan_out_patterns()
        print(f"  Found {len(results['fan_out'])} fan-out patterns")
        
        results['fan_in'] = self.detect_fan_in_patterns()
        print(f"  Found {len(results['fan_in'])} fan-in patterns")
        
        results['peeling_chain'] = self.detect_peeling_chains()
        print(f"  Found {len(results['peeling_chain'])} peeling chains")
        
        results['cyclic'] = self.detect_cyclic_flows()
        print(f"  Found {len(results['cyclic'])} cyclic patterns")
        
        results['layering'] = self.detect_full_layering()
        print(f"  Found {len(results['layering'])} layering patterns")
        
        self.detected_patterns = []
        for pattern_list in results.values():
            self.detected_patterns.extend(pattern_list)
        
        print(f"Total patterns detected: {len(self.detected_patterns)}")
        return results
    
    def calculate_wallet_suspicion_scores(self) -> Dict[str, WalletSuspicionScore]:
        """Calculate suspicion scores using vectorized operations"""
        print("Calculating wallet suspicion scores...")
        
        scores = {}
        nodes = list(self.graph.nodes())[:5000]  # Limit for speed
        
        # Batch compute scores
        for node in nodes:
            out_deg = self._out_degree.get(node, 0)
            in_deg = self._in_degree.get(node, 0)
            
            fan_out_score = min(100, (out_deg / self.fan_out_threshold) * 30)
            fan_in_score = min(100, (in_deg / self.fan_in_threshold) * 30)
            velocity_score = min(100, (out_deg + in_deg) * 3)
            
            # Simple scores
            amount_score = 0
            structural_score = min(100, (out_deg + in_deg) * 2)
            temporal_score = 0
            
            # Overall score
            overall_score = (
                fan_out_score * 0.25 +
                fan_in_score * 0.25 +
                velocity_score * 0.2 +
                structural_score * 0.3
            )
            
            # Pattern involvement bonus
            for pattern in self.detected_patterns:
                if (node in pattern.source_wallets or 
                    node in pattern.intermediate_wallets or
                    node in pattern.destination_wallets):
                    overall_score = min(100, overall_score + 15)
                    break
            
            risk_factors = []
            if fan_out_score > 50:
                risk_factors.append("High fan-out")
            if fan_in_score > 50:
                risk_factors.append("High fan-in")
            if velocity_score > 50:
                risk_factors.append("High velocity")
            
            scores[node] = WalletSuspicionScore(
                wallet_address=node,
                overall_score=overall_score,
                fan_out_score=fan_out_score,
                fan_in_score=fan_in_score,
                velocity_score=velocity_score,
                amount_score=amount_score,
                structural_score=structural_score,
                temporal_score=temporal_score,
                risk_factors=risk_factors
            )
        
        self.wallet_scores = scores
        print(f"Scored {len(scores)} wallets")
        return scores
    
    def get_high_risk_wallets(self, threshold: float = 60) -> List[WalletSuspicionScore]:
        """Get wallets with suspicion score above threshold"""
        return [s for s in self.wallet_scores.values() if s.overall_score >= threshold]
    
    def get_pattern_summary(self) -> Dict:
        """Get summary statistics"""
        summary = {
            'total_patterns': len(self.detected_patterns),
            'by_type': {},
            'high_risk_count': 0,
            'medium_risk_count': 0,
            'low_risk_count': 0,
            'total_suspicious_amount': 0,
            'avg_layers': 0
        }
        
        for pattern in self.detected_patterns:
            ptype = pattern.pattern_type
            summary['by_type'][ptype] = summary['by_type'].get(ptype, 0) + 1
            
            if pattern.risk_score >= 70:
                summary['high_risk_count'] += 1
            elif pattern.risk_score >= 40:
                summary['medium_risk_count'] += 1
            else:
                summary['low_risk_count'] += 1
            
            summary['total_suspicious_amount'] += pattern.total_amount
        
        if self.detected_patterns:
            summary['avg_layers'] = np.mean([p.layer_count for p in self.detected_patterns])
        
        return summary
    
    def export_compliance_report(self) -> pd.DataFrame:
        """Export patterns as DataFrame"""
        records = []
        
        for i, pattern in enumerate(self.detected_patterns):
            records.append({
                'report_id': f"SAR-{i+1:05d}",
                'pattern_type': pattern.pattern_type,
                'risk_score': pattern.risk_score,
                'risk_level': 'HIGH' if pattern.risk_score >= 70 else 
                             ('MEDIUM' if pattern.risk_score >= 40 else 'LOW'),
                'source_wallets': ';'.join(pattern.source_wallets[:5]),
                'destination_wallets': ';'.join(pattern.destination_wallets[:5]),
                'intermediate_count': len(pattern.intermediate_wallets),
                'total_amount_btc': pattern.total_amount,
                'layer_count': pattern.layer_count,
                'description': pattern.description
            })
        
        return pd.DataFrame(records)


def create_sample_edges_from_transactions(txs_edges_df: pd.DataFrame) -> pd.DataFrame:
    """Convert transaction edges to standard format"""
    edges = txs_edges_df.copy()
    if 'txId1' in edges.columns:
        edges = edges.rename(columns={'txId1': 'source', 'txId2': 'target'})
    
    if 'amount' not in edges.columns:
        np.random.seed(42)
        edges['amount'] = np.random.exponential(0.5, len(edges))
    
    if 'block' not in edges.columns:
        edges['block'] = np.random.randint(400000, 500000, len(edges))
    
    return edges
