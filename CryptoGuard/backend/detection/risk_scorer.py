"""
CryptoGuard - Risk Scorer
Calculates wallet and transaction risk scores
"""

import numpy as np
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
import networkx as nx


@dataclass
class RiskAssessment:
    """Complete risk assessment for a wallet"""
    wallet_address: str
    overall_risk_score: float
    risk_level: str  # HIGH, MEDIUM, LOW, UNKNOWN
    confidence: float
    components: Dict[str, float]
    risk_factors: List[str]
    recommendations: List[str]
    connected_high_risk: int
    transaction_history_score: float
    behavioral_score: float


class RiskScorer:
    """
    Multi-factor risk scoring for blockchain wallets
    """
    
    # Risk thresholds
    HIGH_RISK_THRESHOLD = 70
    MEDIUM_RISK_THRESHOLD = 40
    
    # Component weights
    WEIGHTS = {
        'graph_position': 0.20,
        'transaction_behavior': 0.25,
        'connection_risk': 0.20,
        'pattern_involvement': 0.25,
        'ml_prediction': 0.10
    }
    
    def __init__(self, graph: nx.DiGraph = None):
        self.graph = graph or nx.DiGraph()
        self.known_illicit: set = set()
        self.known_licit: set = set()
        self.pagerank_scores: Dict[str, float] = {}
        self.betweenness_scores: Dict[str, float] = {}
    
    def set_graph(self, graph: nx.DiGraph):
        """Set the transaction graph"""
        self.graph = graph
        self._calculate_graph_metrics()
    
    def set_known_labels(self, illicit: set, licit: set):
        """Set known illicit and licit addresses"""
        self.known_illicit = illicit
        self.known_licit = licit
    
    def _calculate_graph_metrics(self):
        """Pre-calculate graph centrality metrics"""
        if len(self.graph.nodes()) == 0:
            return
        
        try:
            self.pagerank_scores = nx.pagerank(self.graph, max_iter=100)
        except:
            self.pagerank_scores = {n: 0 for n in self.graph.nodes()}
        
        # Only calculate betweenness for smaller graphs
        if len(self.graph.nodes()) < 5000:
            try:
                self.betweenness_scores = nx.betweenness_centrality(self.graph, k=min(100, len(self.graph.nodes())))
            except:
                self.betweenness_scores = {n: 0 for n in self.graph.nodes()}
        else:
            self.betweenness_scores = {n: 0 for n in self.graph.nodes()}
    
    def calculate_graph_position_score(self, wallet: str) -> Tuple[float, List[str]]:
        """
        Score based on graph centrality and position
        High centrality in money flow = higher risk
        """
        factors = []
        
        if wallet not in self.graph:
            return 0, ["Wallet not found in graph"]
        
        # In/out degree
        in_degree = self.graph.in_degree(wallet)
        out_degree = self.graph.out_degree(wallet)
        
        # Normalize degrees
        max_in = max(d for _, d in self.graph.in_degree()) if len(self.graph) > 0 else 1
        max_out = max(d for _, d in self.graph.out_degree()) if len(self.graph) > 0 else 1
        
        degree_score = (
            (in_degree / max_in * 50) +
            (out_degree / max_out * 50)
        ) / 2
        
        if in_degree > 10:
            factors.append(f"High incoming connections ({in_degree})")
        if out_degree > 10:
            factors.append(f"High outgoing connections ({out_degree})")
        
        # PageRank
        pr_score = self.pagerank_scores.get(wallet, 0)
        pr_percentile = sum(1 for v in self.pagerank_scores.values() if v < pr_score) / max(1, len(self.pagerank_scores))
        pagerank_risk = pr_percentile * 100
        
        if pr_percentile > 0.9:
            factors.append("Very high PageRank (central to money flow)")
        
        # Betweenness
        bt_score = self.betweenness_scores.get(wallet, 0)
        bt_percentile = sum(1 for v in self.betweenness_scores.values() if v < bt_score) / max(1, len(self.betweenness_scores))
        betweenness_risk = bt_percentile * 100
        
        if bt_percentile > 0.9:
            factors.append("High betweenness (potential mixing/layering hub)")
        
        # Combined score
        score = (degree_score * 0.4 + pagerank_risk * 0.35 + betweenness_risk * 0.25)
        
        return min(100, score), factors
    
    def calculate_transaction_behavior_score(self, wallet: str) -> Tuple[float, List[str]]:
        """
        Score based on transaction patterns and behavior
        """
        factors = []
        
        if wallet not in self.graph:
            return 0, ["Wallet not found in graph"]
        
        # Get transaction amounts
        out_amounts = [
            self.graph[wallet][succ].get('amount', 0)
            for succ in self.graph.successors(wallet)
        ]
        in_amounts = [
            self.graph[pred][wallet].get('amount', 0)
            for pred in self.graph.predecessors(wallet)
        ]
        
        all_amounts = out_amounts + in_amounts
        
        if not all_amounts:
            return 0, ["No transaction data"]
        
        # Amount variance (low variance = structured transactions)
        if len(all_amounts) > 1:
            variance_ratio = np.std(all_amounts) / (np.mean(all_amounts) + 1e-10)
            if variance_ratio < 0.1:
                variance_score = 80
                factors.append("Very uniform transaction amounts (smurfing indicator)")
            elif variance_ratio < 0.3:
                variance_score = 50
                factors.append("Low variance in transaction amounts")
            else:
                variance_score = 20
        else:
            variance_score = 30
        
        # Round number transactions (suspicious)
        round_count = sum(1 for a in all_amounts if a == round(a, 2) and a > 0)
        round_ratio = round_count / len(all_amounts)
        round_score = round_ratio * 60
        
        if round_ratio > 0.8:
            factors.append("Most transactions are round numbers")
        
        # Transaction velocity
        tx_count = len(all_amounts)
        if tx_count > 50:
            velocity_score = 70
            factors.append(f"High transaction count ({tx_count})")
        elif tx_count > 20:
            velocity_score = 40
        else:
            velocity_score = 10
        
        # Combined
        score = (variance_score * 0.4 + round_score * 0.3 + velocity_score * 0.3)
        
        return min(100, score), factors
    
    def calculate_connection_risk_score(self, wallet: str) -> Tuple[float, List[str]]:
        """
        Score based on connections to known illicit/licit addresses
        """
        factors = []
        
        if wallet not in self.graph:
            return 50, ["Wallet not found in graph"]  # Neutral if unknown
        
        # Direct connections to illicit
        neighbors = set(self.graph.predecessors(wallet)) | set(self.graph.successors(wallet))
        
        illicit_connections = neighbors & self.known_illicit
        licit_connections = neighbors & self.known_licit
        
        illicit_count = len(illicit_connections)
        licit_count = len(licit_connections)
        total_neighbors = len(neighbors)
        
        if illicit_count > 0:
            factors.append(f"Direct connections to {illicit_count} illicit address(es)")
        
        # Check 2-hop connections
        two_hop_illicit = 0
        for neighbor in neighbors:
            if neighbor in self.graph:
                second_hop = set(self.graph.predecessors(neighbor)) | set(self.graph.successors(neighbor))
                two_hop_illicit += len(second_hop & self.known_illicit)
        
        if two_hop_illicit > 5:
            factors.append(f"{two_hop_illicit} illicit addresses within 2 hops")
        
        # Calculate score
        if total_neighbors == 0:
            return 50, ["No connections"]
        
        illicit_ratio = illicit_count / total_neighbors
        licit_ratio = licit_count / total_neighbors
        
        # Base score on illicit ratio
        direct_score = illicit_ratio * 100
        
        # Boost for 2-hop connections
        two_hop_score = min(30, two_hop_illicit * 2)
        
        # Reduce for licit connections
        licit_reduction = licit_ratio * 20
        
        score = max(0, direct_score + two_hop_score - licit_reduction)
        
        return min(100, score), factors
    
    def calculate_pattern_involvement_score(self, wallet: str, 
                                           detected_patterns: List = None) -> Tuple[float, List[str]]:
        """
        Score based on involvement in detected patterns
        """
        factors = []
        pattern_count = 0
        max_pattern_risk = 0
        
        if detected_patterns is None:
            return 0, ["No pattern detection data"]
        
        for pattern in detected_patterns:
            involved = False
            
            if wallet in pattern.source_wallets:
                involved = True
                factors.append(f"Source in {pattern.pattern_type} pattern")
            elif wallet in pattern.destination_wallets:
                involved = True
                factors.append(f"Destination in {pattern.pattern_type} pattern")
            elif wallet in pattern.intermediate_wallets:
                involved = True
                factors.append(f"Intermediate in {pattern.pattern_type} pattern")
            
            if involved:
                pattern_count += 1
                max_pattern_risk = max(max_pattern_risk, pattern.risk_score)
        
        if pattern_count == 0:
            return 0, ["Not involved in detected patterns"]
        
        # Score based on pattern involvement
        involvement_score = min(100, pattern_count * 15)
        pattern_risk_score = max_pattern_risk
        
        score = (involvement_score * 0.4 + pattern_risk_score * 0.6)
        
        factors.append(f"Involved in {pattern_count} pattern(s)")
        
        return min(100, score), factors
    
    def assess_wallet_risk(self, wallet: str, 
                          ml_prediction: float = None,
                          detected_patterns: List = None) -> RiskAssessment:
        """
        Complete risk assessment for a wallet
        """
        components = {}
        all_factors = []
        
        # Graph position
        graph_score, graph_factors = self.calculate_graph_position_score(wallet)
        components['graph_position'] = graph_score
        all_factors.extend(graph_factors)
        
        # Transaction behavior
        tx_score, tx_factors = self.calculate_transaction_behavior_score(wallet)
        components['transaction_behavior'] = tx_score
        all_factors.extend(tx_factors)
        
        # Connection risk
        conn_score, conn_factors = self.calculate_connection_risk_score(wallet)
        components['connection_risk'] = conn_score
        all_factors.extend(conn_factors)
        
        # Pattern involvement
        pattern_score, pattern_factors = self.calculate_pattern_involvement_score(wallet, detected_patterns)
        components['pattern_involvement'] = pattern_score
        all_factors.extend(pattern_factors)
        
        # ML prediction (if available)
        if ml_prediction is not None:
            components['ml_prediction'] = ml_prediction * 100
        else:
            components['ml_prediction'] = 50  # Neutral
        
        # Calculate weighted overall score
        overall_score = sum(
            components[key] * self.WEIGHTS[key]
            for key in self.WEIGHTS
        )
        
        # Determine risk level
        if overall_score >= self.HIGH_RISK_THRESHOLD:
            risk_level = 'HIGH'
        elif overall_score >= self.MEDIUM_RISK_THRESHOLD:
            risk_level = 'MEDIUM'
        else:
            risk_level = 'LOW'
        
        # Known label override
        if wallet in self.known_illicit:
            risk_level = 'HIGH'
            overall_score = max(overall_score, 90)
            all_factors.append("KNOWN ILLICIT ADDRESS")
        elif wallet in self.known_licit:
            if overall_score < 60:
                risk_level = 'LOW'
            all_factors.append("Known licit address")
        
        # Generate recommendations
        recommendations = self._generate_recommendations(risk_level, all_factors)
        
        # Count connected high risk
        connected_high_risk = len([
            n for n in (set(self.graph.predecessors(wallet)) | set(self.graph.successors(wallet)))
            if n in self.known_illicit
        ]) if wallet in self.graph else 0
        
        # Calculate confidence
        data_points = sum(1 for c in components.values() if c > 0)
        confidence = min(1.0, data_points / len(self.WEIGHTS) * 1.2)
        
        return RiskAssessment(
            wallet_address=wallet,
            overall_risk_score=overall_score,
            risk_level=risk_level,
            confidence=confidence,
            components=components,
            risk_factors=all_factors[:10],  # Top 10 factors
            recommendations=recommendations,
            connected_high_risk=connected_high_risk,
            transaction_history_score=tx_score,
            behavioral_score=graph_score
        )
    
    def _generate_recommendations(self, risk_level: str, factors: List[str]) -> List[str]:
        """Generate recommendations based on risk assessment"""
        recommendations = []
        
        if risk_level == 'HIGH':
            recommendations.append("IMMEDIATE: File Suspicious Activity Report (SAR)")
            recommendations.append("Block further transactions pending investigation")
            recommendations.append("Escalate to compliance officer")
            if any('illicit' in f.lower() for f in factors):
                recommendations.append("Coordinate with law enforcement if required")
        elif risk_level == 'MEDIUM':
            recommendations.append("Enhanced Due Diligence (EDD) required")
            recommendations.append("Add to enhanced monitoring watchlist")
            recommendations.append("Review transaction history manually")
            recommendations.append("Consider filing SAR if additional red flags emerge")
        else:
            recommendations.append("Continue standard monitoring")
            recommendations.append("Periodic review as part of normal AML program")
        
        return recommendations
    
    def batch_assess(self, wallets: List[str], 
                    ml_predictions: Dict[str, float] = None,
                    detected_patterns: List = None) -> List[RiskAssessment]:
        """Assess multiple wallets"""
        results = []
        
        for wallet in wallets:
            ml_pred = ml_predictions.get(wallet) if ml_predictions else None
            assessment = self.assess_wallet_risk(wallet, ml_pred, detected_patterns)
            results.append(assessment)
        
        return results
