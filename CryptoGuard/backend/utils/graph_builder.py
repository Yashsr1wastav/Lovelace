"""
CryptoGuard - Graph Builder
Utilities for building and normalizing transaction graphs
"""

import numpy as np
import networkx as nx
import pandas as pd
from scipy import sparse
from typing import Dict, Tuple, Optional
import torch


def normalize_adjacency(adj: sparse.csr_matrix) -> torch.Tensor:
    """
    Normalize adjacency matrix using symmetric normalization
    A_norm = D^(-1/2) * A * D^(-1/2)
    
    Memory-efficient implementation using sparse operations
    """
    # Get degree
    rowsum = np.array(adj.sum(axis=1)).flatten()
    
    # D^(-1/2)
    d_inv_sqrt = np.power(rowsum, -0.5)
    d_inv_sqrt[np.isinf(d_inv_sqrt)] = 0.0
    d_inv_sqrt[np.isnan(d_inv_sqrt)] = 0.0
    
    # Create sparse diagonal matrix
    d_mat_inv_sqrt = sparse.diags(d_inv_sqrt)
    
    # Symmetric normalization
    adj_normalized = d_mat_inv_sqrt.dot(adj).dot(d_mat_inv_sqrt)
    
    # Convert to COO format for torch
    adj_coo = adj_normalized.tocoo()
    
    indices = torch.LongTensor([adj_coo.row, adj_coo.col])
    values = torch.FloatTensor(adj_coo.data)
    
    return torch.sparse.FloatTensor(indices, values, torch.Size(adj_coo.shape))


class GraphBuilder:
    """
    Builds and manages transaction graphs for analysis
    """
    
    def __init__(self):
        self.graph = nx.DiGraph()
        self.node_features: Dict[str, Dict] = {}
    
    def build_graph(self, edges_df: pd.DataFrame) -> nx.DiGraph:
        """
        Build directed graph from edges dataframe
        
        Args:
            edges_df: DataFrame with columns [source, target, amount?, timestamp?]
        """
        self.graph = nx.DiGraph()
        
        if edges_df is None or len(edges_df) == 0:
            return self.graph
        
        for _, row in edges_df.iterrows():
            source = str(row.iloc[0])
            target = str(row.iloc[1])
            amount = float(row.iloc[2]) if len(row) > 2 else 1.0
            timestamp = row.iloc[3] if len(row) > 3 else 0
            
            if self.graph.has_edge(source, target):
                # Aggregate multiple edges
                self.graph[source][target]['amount'] += amount
                self.graph[source][target]['tx_count'] += 1
                self.graph[source][target]['timestamps'].append(timestamp)
            else:
                self.graph.add_edge(
                    source, target,
                    amount=amount,
                    tx_count=1,
                    timestamps=[timestamp]
                )
        
        return self.graph
    
    def get_subgraph(self, nodes: list, max_hops: int = 2) -> nx.DiGraph:
        """
        Get subgraph containing specified nodes and their neighbors
        """
        # Collect nodes within max_hops
        all_nodes = set(nodes)
        
        for _ in range(max_hops):
            new_nodes = set()
            for node in all_nodes:
                if node in self.graph:
                    new_nodes.update(self.graph.predecessors(node))
                    new_nodes.update(self.graph.successors(node))
            all_nodes.update(new_nodes)
        
        return self.graph.subgraph(all_nodes).copy()
    
    def get_ego_graph(self, center: str, radius: int = 2) -> nx.DiGraph:
        """Get ego graph centered on a node"""
        if center not in self.graph:
            return nx.DiGraph()
        
        return nx.ego_graph(self.graph, center, radius=radius)
    
    def find_paths(self, source: str, target: str, 
                   max_length: int = 6) -> list:
        """Find all simple paths between two nodes"""
        try:
            return list(nx.all_simple_paths(
                self.graph, source, target, cutoff=max_length
            ))
        except nx.NetworkXNoPath:
            return []
    
    def get_statistics(self) -> Dict:
        """Get graph statistics"""
        if len(self.graph) == 0:
            return {'nodes': 0, 'edges': 0}
        
        stats = {
            'nodes': self.graph.number_of_nodes(),
            'edges': self.graph.number_of_edges(),
            'density': nx.density(self.graph),
            'avg_in_degree': np.mean([d for n, d in self.graph.in_degree()]),
            'avg_out_degree': np.mean([d for n, d in self.graph.out_degree()]),
            'max_in_degree': max(d for n, d in self.graph.in_degree()),
            'max_out_degree': max(d for n, d in self.graph.out_degree()),
        }
        
        # Weakly connected components
        try:
            wcc = list(nx.weakly_connected_components(self.graph))
            stats['num_components'] = len(wcc)
            stats['largest_component'] = max(len(c) for c in wcc) if wcc else 0
        except:
            stats['num_components'] = 0
            stats['largest_component'] = 0
        
        return stats
    
    def get_node_metrics(self, node: str) -> Dict:
        """Get metrics for a specific node"""
        if node not in self.graph:
            return {'error': 'Node not found'}
        
        metrics = {
            'in_degree': self.graph.in_degree(node),
            'out_degree': self.graph.out_degree(node),
            'predecessors': list(self.graph.predecessors(node)),
            'successors': list(self.graph.successors(node)),
        }
        
        # Amount statistics
        in_amounts = [
            self.graph[pred][node].get('amount', 0)
            for pred in self.graph.predecessors(node)
        ]
        out_amounts = [
            self.graph[node][succ].get('amount', 0)
            for succ in self.graph.successors(node)
        ]
        
        metrics['total_in_amount'] = sum(in_amounts)
        metrics['total_out_amount'] = sum(out_amounts)
        metrics['balance'] = metrics['total_in_amount'] - metrics['total_out_amount']
        
        if in_amounts:
            metrics['avg_in_amount'] = np.mean(in_amounts)
        if out_amounts:
            metrics['avg_out_amount'] = np.mean(out_amounts)
        
        return metrics
    
    def to_pyvis(self, max_nodes: int = 500) -> Optional[object]:
        """
        Convert to PyVis network for visualization
        Returns None if pyvis is not installed
        """
        try:
            from pyvis.network import Network
        except ImportError:
            return None
        
        # Sample if too large
        if len(self.graph) > max_nodes:
            nodes = list(self.graph.nodes())[:max_nodes]
            subgraph = self.graph.subgraph(nodes)
        else:
            subgraph = self.graph
        
        net = Network(height="600px", width="100%", directed=True)
        
        for node in subgraph.nodes():
            in_deg = subgraph.in_degree(node)
            out_deg = subgraph.out_degree(node)
            
            # Color based on degree pattern
            if in_deg > 10:
                color = "#ff6b6b"  # Red for high in-degree (potential aggregation)
            elif out_deg > 10:
                color = "#feca57"  # Yellow for high out-degree (potential distribution)
            else:
                color = "#48dbfb"  # Blue for normal
            
            net.add_node(
                str(node),
                label=str(node)[:8] + "...",
                title=f"In: {in_deg}, Out: {out_deg}",
                color=color,
                size=10 + min(in_deg + out_deg, 30)
            )
        
        for source, target, data in subgraph.edges(data=True):
            amount = data.get('amount', 0)
            net.add_edge(
                str(source), 
                str(target),
                title=f"Amount: {amount:.4f}",
                value=min(amount * 10, 10)
            )
        
        return net
    
    def to_adjacency_matrix(self) -> Tuple[sparse.csr_matrix, Dict[str, int]]:
        """
        Convert graph to sparse adjacency matrix
        Returns matrix and node-to-index mapping
        """
        nodes = list(self.graph.nodes())
        node_to_idx = {node: idx for idx, node in enumerate(nodes)}
        n = len(nodes)
        
        rows, cols, data = [], [], []
        
        for source, target, edge_data in self.graph.edges(data=True):
            i = node_to_idx[source]
            j = node_to_idx[target]
            rows.append(i)
            cols.append(j)
            data.append(1)  # Binary adjacency
        
        adj = sparse.csr_matrix((data, (rows, cols)), shape=(n, n))
        
        return adj, node_to_idx
    
    def export_graphml(self, filepath: str):
        """Export graph to GraphML format"""
        nx.write_graphml(self.graph, filepath)
    
    def export_gexf(self, filepath: str):
        """Export graph to GEXF format (for Gephi)"""
        nx.write_gexf(self.graph, filepath)
