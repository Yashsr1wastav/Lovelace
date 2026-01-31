"""
CryptoGuard - Smurfing Pattern Detection
Detects layering, fan-out, fan-in, peeling chains, and cyclic flows
"""

import numpy as np
import pandas as pd
import networkx as nx
from dataclasses import dataclass, field
from typing import List, Dict, Set, Tuple, Optional
from collections import defaultdict


@dataclass
class SmurfingPattern:
    """Represents a detected smurfing/layering pattern"""
    pattern_type: str
    source_wallets: List[str]
    destination_wallets: List[str]
    intermediate_wallets: List[str]
    total_amount: float
    transaction_count: int
    layer_count: int
    risk_score: float
    detected_at: str = ""
    description: str = ""
    transactions: List[Dict] = field(default_factory=list)


@dataclass
class WalletSuspicionScore:
    """Suspicion score for a wallet"""
    address: str
    overall_score: float
    fan_out_score: float
    fan_in_score: float
    velocity_score: float
    amount_variance_score: float
    cyclic_score: float
    risk_factors: List[str] = field(default_factory=list)


class SmurfingDetector:
    """
    Detects smurfing and layering patterns in blockchain transaction graphs
    """
    
    def __init__(self, fan_out_threshold: int = 5, fan_in_threshold: int = 5,
                 time_window: int = 100, amount_similarity_threshold: float = 0.15,
                 min_layer_depth: int = 2, max_layer_depth: int = 6):
        self.fan_out_threshold = fan_out_threshold
        self.fan_in_threshold = fan_in_threshold
        self.time_window = time_window
        self.amount_similarity_threshold = amount_similarity_threshold
        self.min_layer_depth = min_layer_depth
        self.max_layer_depth = max_layer_depth
        
        self.graph = nx.DiGraph()
        self.detected_patterns: List[SmurfingPattern] = []
        self.wallet_scores: Dict[str, WalletSuspicionScore] = {}
    
    def build_graph(self, edges_df: pd.DataFrame):
        """Build transaction graph from edges dataframe"""
        self.graph = nx.DiGraph()
        
        for _, row in edges_df.iterrows():
            source = str(row.iloc[0])
            target = str(row.iloc[1])
            amount = row.iloc[2] if len(row) > 2 else 1.0
            timestamp = row.iloc[3] if len(row) > 3 else 0
            
            if self.graph.has_edge(source, target):
                self.graph[source][target]['amount'] += amount
                self.graph[source][target]['tx_count'] += 1
            else:
                self.graph.add_edge(source, target, amount=amount, 
                                   tx_count=1, timestamp=timestamp)
        
        return self.graph
    
    def detect_fan_out_patterns(self) -> List[SmurfingPattern]:
        """Detect fan-out patterns (one source to many destinations)"""
        patterns = []
        
        for node in self.graph.nodes():
            out_degree = self.graph.out_degree(node)
            
            if out_degree >= self.fan_out_threshold:
                successors = list(self.graph.successors(node))
                
                # Calculate amounts
                amounts = [self.graph[node][succ].get('amount', 0) for succ in successors]
                total_amount = sum(amounts)
                
                # Check amount similarity (smurfing indicator)
                if len(amounts) > 1 and np.std(amounts) / (np.mean(amounts) + 1e-10) < self.amount_similarity_threshold:
                    risk_score = min(100, 50 + (out_degree - self.fan_out_threshold) * 5)
                else:
                    risk_score = min(80, 30 + (out_degree - self.fan_out_threshold) * 3)
                
                pattern = SmurfingPattern(
                    pattern_type="fan_out",
                    source_wallets=[node],
                    destination_wallets=successors,
                    intermediate_wallets=[],
                    total_amount=total_amount,
                    transaction_count=out_degree,
                    layer_count=1,
                    risk_score=risk_score,
                    description=f"Fan-out: {node[:8]}... → {out_degree} destinations, "
                               f"total {total_amount:.4f} BTC"
                )
                patterns.append(pattern)
        
        return patterns
    
    def detect_fan_in_patterns(self) -> List[SmurfingPattern]:
        """Detect fan-in patterns (many sources to one destination)"""
        patterns = []
        
        for node in self.graph.nodes():
            in_degree = self.graph.in_degree(node)
            
            if in_degree >= self.fan_in_threshold:
                predecessors = list(self.graph.predecessors(node))
                
                amounts = [self.graph[pred][node].get('amount', 0) for pred in predecessors]
                total_amount = sum(amounts)
                
                # Similar amounts indicate structured deposits
                if len(amounts) > 1 and np.std(amounts) / (np.mean(amounts) + 1e-10) < self.amount_similarity_threshold:
                    risk_score = min(100, 55 + (in_degree - self.fan_in_threshold) * 5)
                else:
                    risk_score = min(80, 35 + (in_degree - self.fan_in_threshold) * 3)
                
                pattern = SmurfingPattern(
                    pattern_type="fan_in",
                    source_wallets=predecessors,
                    destination_wallets=[node],
                    intermediate_wallets=[],
                    total_amount=total_amount,
                    transaction_count=in_degree,
                    layer_count=1,
                    risk_score=risk_score,
                    description=f"Fan-in: {in_degree} sources → {node[:8]}..., "
                               f"total {total_amount:.4f} BTC"
                )
                patterns.append(pattern)
        
        return patterns
    
    def detect_peeling_chains(self, min_chain_length: int = 3) -> List[SmurfingPattern]:
        """Detect peeling chain patterns"""
        patterns = []
        visited = set()
        
        for node in self.graph.nodes():
            if node in visited:
                continue
            
            out_degree = self.graph.out_degree(node)
            in_degree = self.graph.in_degree(node)
            
            # Peeling chains: one input, two outputs (main + peel)
            if in_degree == 1 and out_degree == 2:
                chain = self._trace_peeling_chain(node)
                
                if len(chain) >= min_chain_length:
                    visited.update(chain)
                    
                    # Calculate total peeled amount
                    total_peeled = 0
                    for wallet in chain:
                        for succ in self.graph.successors(wallet):
                            if succ not in chain:
                                total_peeled += self.graph[wallet][succ].get('amount', 0)
                    
                    risk_score = min(100, 40 + len(chain) * 8)
                    
                    pattern = SmurfingPattern(
                        pattern_type="peeling_chain",
                        source_wallets=[chain[0]],
                        destination_wallets=[chain[-1]],
                        intermediate_wallets=chain[1:-1],
                        total_amount=total_peeled,
                        transaction_count=len(chain) * 2,
                        layer_count=len(chain),
                        risk_score=risk_score,
                        description=f"Peeling chain: {len(chain)} hops, "
                                   f"peeled {total_peeled:.4f} BTC"
                    )
                    patterns.append(pattern)
        
        return patterns
    
    def _trace_peeling_chain(self, start_node: str, max_length: int = 20) -> List[str]:
        """Trace a peeling chain from a starting node"""
        chain = [start_node]
        current = start_node
        
        for _ in range(max_length):
            successors = list(self.graph.successors(current))
            
            if len(successors) != 2:
                break
            
            # Find the main chain continuation (larger amount)
            amounts = [(s, self.graph[current][s].get('amount', 0)) for s in successors]
            amounts.sort(key=lambda x: x[1], reverse=True)
            
            main_successor = amounts[0][0]
            
            # Check if it continues the pattern
            if (self.graph.in_degree(main_successor) == 1 and 
                self.graph.out_degree(main_successor) <= 2):
                chain.append(main_successor)
                current = main_successor
            else:
                break
        
        return chain
    
    def detect_cyclic_flows(self, max_cycle_length: int = 6) -> List[SmurfingPattern]:
        """Detect cyclic transaction patterns"""
        patterns = []
        
        try:
            # Find simple cycles up to max length
            cycles = list(nx.simple_cycles(self.graph))
            
            for cycle in cycles:
                if self.min_layer_depth <= len(cycle) <= max_cycle_length:
                    # Calculate cycle amount
                    total_amount = 0
                    for i in range(len(cycle)):
                        src = cycle[i]
                        dst = cycle[(i + 1) % len(cycle)]
                        if self.graph.has_edge(src, dst):
                            total_amount += self.graph[src][dst].get('amount', 0)
                    
                    risk_score = min(100, 60 + len(cycle) * 5)
                    
                    pattern = SmurfingPattern(
                        pattern_type="cyclic_flow",
                        source_wallets=[cycle[0]],
                        destination_wallets=[cycle[-1]],
                        intermediate_wallets=cycle[1:-1],
                        total_amount=total_amount,
                        transaction_count=len(cycle),
                        layer_count=len(cycle),
                        risk_score=risk_score,
                        description=f"Cyclic flow: {len(cycle)} wallets, "
                                   f"total {total_amount:.4f} BTC"
                    )
                    patterns.append(pattern)
        except:
            pass  # Graph may be too large for cycle detection
        
        return patterns
    
    def detect_full_layering(self) -> List[SmurfingPattern]:
        """
        Detect complete layering patterns (fan-out → layers → fan-in)
        This is the classic smurfing pattern
        """
        patterns = []
        
        fan_out_nodes = [n for n in self.graph.nodes() 
                        if self.graph.out_degree(n) >= self.fan_out_threshold]
        fan_in_nodes = [n for n in self.graph.nodes() 
                       if self.graph.in_degree(n) >= self.fan_in_threshold]
        
        for source in fan_out_nodes[:50]:  # Limit for performance
            for sink in fan_in_nodes[:50]:
                if source == sink:
                    continue
                
                try:
                    # Find all simple paths
                    paths = list(nx.all_simple_paths(
                        self.graph, source, sink, 
                        cutoff=self.max_layer_depth
                    ))
                    
                    if len(paths) >= 3:  # Multiple paths = layering
                        # Collect intermediate wallets
                        intermediates = set()
                        for path in paths:
                            intermediates.update(path[1:-1])
                        
                        # Calculate total amount
                        total_amount = sum(
                            self.graph[source][succ].get('amount', 0)
                            for succ in self.graph.successors(source)
                        )
                        
                        avg_path_length = np.mean([len(p) for p in paths])
                        risk_score = min(100, 70 + len(paths) * 2 + avg_path_length * 3)
                        
                        pattern = SmurfingPattern(
                            pattern_type="full_layering",
                            source_wallets=[source],
                            destination_wallets=[sink],
                            intermediate_wallets=list(intermediates)[:20],
                            total_amount=total_amount,
                            transaction_count=sum(len(p) for p in paths),
                            layer_count=int(avg_path_length),
                            risk_score=risk_score,
                            description=f"Layering: {source[:8]}... → "
                                       f"{len(intermediates)} intermediates → {sink[:8]}..., "
                                       f"{len(paths)} paths"
                        )
                        patterns.append(pattern)
                        
                except nx.NetworkXNoPath:
                    continue
                except Exception:
                    continue
        
        return patterns
    
    def detect_all_patterns(self) -> Dict:
        """Run all pattern detection algorithms"""
        results = {
            'fan_out': self.detect_fan_out_patterns(),
            'fan_in': self.detect_fan_in_patterns(),
            'peeling_chain': self.detect_peeling_chains(),
            'cyclic_flow': self.detect_cyclic_flows(),
            'full_layering': self.detect_full_layering()
        }
        
        # Combine all patterns
        self.detected_patterns = []
        for pattern_type, patterns in results.items():
            self.detected_patterns.extend(patterns)
        
        # Sort by risk score
        self.detected_patterns.sort(key=lambda p: p.risk_score, reverse=True)
        
        return results
    
    def calculate_wallet_suspicion_scores(self) -> Dict[str, WalletSuspicionScore]:
        """Calculate suspicion scores for all wallets"""
        scores = {}
        
        for node in self.graph.nodes():
            # Base metrics
            out_degree = self.graph.out_degree(node)
            in_degree = self.graph.in_degree(node)
            
            # Fan-out score
            if out_degree >= self.fan_out_threshold:
                fan_out_score = min(100, (out_degree / self.fan_out_threshold) * 50)
            else:
                fan_out_score = (out_degree / self.fan_out_threshold) * 20
            
            # Fan-in score
            if in_degree >= self.fan_in_threshold:
                fan_in_score = min(100, (in_degree / self.fan_in_threshold) * 50)
            else:
                fan_in_score = (in_degree / self.fan_in_threshold) * 20
            
            # Transaction velocity (approximate)
            tx_count = sum(
                self.graph[node][succ].get('tx_count', 1)
                for succ in self.graph.successors(node)
            )
            velocity_score = min(100, tx_count * 5)
            
            # Amount variance
            amounts = [
                self.graph[node][succ].get('amount', 0)
                for succ in self.graph.successors(node)
            ]
            if len(amounts) > 1:
                variance_ratio = np.std(amounts) / (np.mean(amounts) + 1e-10)
                amount_variance_score = max(0, 50 - variance_ratio * 100)  # Low variance = suspicious
            else:
                amount_variance_score = 0
            
            # Cyclic participation
            cyclic_score = 0
            for pattern in self.detected_patterns:
                if pattern.pattern_type == 'cyclic_flow':
                    if (node in pattern.source_wallets or 
                        node in pattern.destination_wallets or
                        node in pattern.intermediate_wallets):
                        cyclic_score = min(100, cyclic_score + 30)
            
            # Risk factors
            risk_factors = []
            if fan_out_score >= 50:
                risk_factors.append(f"High fan-out ({out_degree} outputs)")
            if fan_in_score >= 50:
                risk_factors.append(f"High fan-in ({in_degree} inputs)")
            if velocity_score >= 50:
                risk_factors.append(f"High transaction velocity ({tx_count} txs)")
            if amount_variance_score >= 40:
                risk_factors.append("Similar transaction amounts (smurfing indicator)")
            if cyclic_score >= 30:
                risk_factors.append("Participates in cyclic flows")
            
            # Overall score (weighted average)
            overall_score = (
                fan_out_score * 0.25 +
                fan_in_score * 0.25 +
                velocity_score * 0.15 +
                amount_variance_score * 0.20 +
                cyclic_score * 0.15
            )
            
            scores[node] = WalletSuspicionScore(
                address=node,
                overall_score=overall_score,
                fan_out_score=fan_out_score,
                fan_in_score=fan_in_score,
                velocity_score=velocity_score,
                amount_variance_score=amount_variance_score,
                cyclic_score=cyclic_score,
                risk_factors=risk_factors
            )
        
        self.wallet_scores = scores
        return scores
    
    def get_pattern_summary(self) -> Dict:
        """Get summary statistics of detected patterns"""
        summary = {
            'total_patterns': len(self.detected_patterns),
            'by_type': {},
            'high_risk_count': 0,
            'medium_risk_count': 0,
            'low_risk_count': 0,
            'total_amount_at_risk': 0.0
        }
        
        for pattern in self.detected_patterns:
            pattern_type = pattern.pattern_type
            if pattern_type not in summary['by_type']:
                summary['by_type'][pattern_type] = {
                    'count': 0,
                    'total_amount': 0,
                    'avg_risk_score': 0
                }
            
            summary['by_type'][pattern_type]['count'] += 1
            summary['by_type'][pattern_type]['total_amount'] += pattern.total_amount
            
            if pattern.risk_score >= 70:
                summary['high_risk_count'] += 1
            elif pattern.risk_score >= 40:
                summary['medium_risk_count'] += 1
            else:
                summary['low_risk_count'] += 1
            
            summary['total_amount_at_risk'] += pattern.total_amount
        
        # Calculate averages
        for pattern_type in summary['by_type']:
            count = summary['by_type'][pattern_type]['count']
            if count > 0:
                type_patterns = [p for p in self.detected_patterns if p.pattern_type == pattern_type]
                summary['by_type'][pattern_type]['avg_risk_score'] = np.mean([p.risk_score for p in type_patterns])
        
        return summary
    
    def get_high_risk_wallets(self, threshold: float = 60) -> List[WalletSuspicionScore]:
        """Get wallets with suspicion score above threshold"""
        return [
            score for score in self.wallet_scores.values()
            if score.overall_score >= threshold
        ]
    
    def export_compliance_report(self) -> pd.DataFrame:
        """Export patterns as compliance report"""
        records = []
        
        for i, pattern in enumerate(self.detected_patterns):
            risk_level = 'HIGH' if pattern.risk_score >= 70 else ('MEDIUM' if pattern.risk_score >= 40 else 'LOW')
            
            records.append({
                'sar_id': f'SAR-{i+1:04d}',
                'pattern_type': pattern.pattern_type,
                'risk_level': risk_level,
                'risk_score': pattern.risk_score,
                'source_wallets': ';'.join(pattern.source_wallets[:5]),
                'destination_wallets': ';'.join(pattern.destination_wallets[:5]),
                'intermediate_count': len(pattern.intermediate_wallets),
                'total_amount_btc': pattern.total_amount,
                'transaction_count': pattern.transaction_count,
                'layer_count': pattern.layer_count,
                'description': pattern.description,
                'recommendation': self._get_recommendation(pattern)
            })
        
        return pd.DataFrame(records)
    
    def _get_recommendation(self, pattern: SmurfingPattern) -> str:
        """Generate recommendation based on pattern"""
        if pattern.risk_score >= 80:
            return "URGENT: Immediate investigation required. File SAR with FinCEN."
        elif pattern.risk_score >= 60:
            return "HIGH PRIORITY: Enhanced due diligence recommended. Consider filing SAR."
        elif pattern.risk_score >= 40:
            return "MONITOR: Add to watchlist for continued monitoring."
        else:
            return "LOW PRIORITY: Standard monitoring procedures."
