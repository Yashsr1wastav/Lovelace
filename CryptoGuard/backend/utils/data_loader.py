"""
CryptoGuard - Blockchain Data Loader
Handles loading and preprocessing of blockchain transaction data
"""

import pandas as pd
import numpy as np
from typing import Dict, Tuple, Optional, List
from dataclasses import dataclass, field
from scipy import sparse
import os


@dataclass
class GraphData:
    """Container for graph data ready for GNN"""
    features: np.ndarray
    labels: np.ndarray
    adjacency: sparse.csr_matrix
    train_mask: np.ndarray
    val_mask: np.ndarray
    test_mask: np.ndarray
    id_to_idx: Dict[str, int] = field(default_factory=dict)
    idx_to_id: Dict[int, str] = field(default_factory=dict)


class BlockchainDataLoader:
    """
    Loader for blockchain transaction data from CSV files
    Supports both transaction-based and wallet-based analysis
    """
    
    def __init__(self, data_dir: str):
        self.data_dir = data_dir
        self.classes_df: Optional[pd.DataFrame] = None
        self.edges_df: Optional[pd.DataFrame] = None
        self.features_df: Optional[pd.DataFrame] = None
        self.data_type: str = 'transaction'
        
        # ID mappings
        self.id_to_idx: Dict[str, int] = {}
        self.idx_to_id: Dict[int, str] = {}
    
    def load_data(self, data_type: str = 'transaction', sample_size: int = None) -> bool:
        """
        Load blockchain data from CSV files
        
        Args:
            data_type: 'transaction' or 'wallet'
            sample_size: If set, sample this many nodes
        """
        self.data_type = data_type
        
        if data_type == 'wallet':
            return self._load_wallet_data(sample_size)
        else:
            return self._load_transaction_data(sample_size)
    
    def _load_transaction_data(self, sample_size: int = None) -> bool:
        """Load transaction-based data"""
        try:
            # Load classes
            classes_path = os.path.join(self.data_dir, 'txs_classes.csv')
            if os.path.exists(classes_path):
                self.classes_df = pd.read_csv(classes_path)
                if sample_size and len(self.classes_df) > sample_size:
                    # Stratified sampling
                    self.classes_df = self._stratified_sample(self.classes_df, sample_size)
            
            # Load edges
            edges_path = os.path.join(self.data_dir, 'txs_edgelist.csv')
            if os.path.exists(edges_path):
                self.edges_df = pd.read_csv(edges_path)
                # Filter edges to sampled nodes if applicable
                if self.classes_df is not None:
                    valid_ids = set(self.classes_df.iloc[:, 0].astype(str))
                    self.edges_df = self.edges_df[
                        self.edges_df.iloc[:, 0].astype(str).isin(valid_ids) |
                        self.edges_df.iloc[:, 1].astype(str).isin(valid_ids)
                    ]
            
            # Load features (optional - may be too large)
            features_path = os.path.join(self.data_dir, 'txs_features.csv')
            if os.path.exists(features_path):
                try:
                    # Try to load features
                    if sample_size and sample_size <= 20000:
                        self.features_df = pd.read_csv(features_path, nrows=sample_size * 2)
                        if self.classes_df is not None:
                            valid_ids = set(self.classes_df.iloc[:, 0])
                            self.features_df = self.features_df[
                                self.features_df.iloc[:, 0].isin(valid_ids)
                            ]
                except Exception as e:
                    print(f"Features file too large, using generated features: {e}")
                    self.features_df = None
            
            return True
            
        except Exception as e:
            print(f"Error loading transaction data: {e}")
            return False
    
    def _load_wallet_data(self, sample_size: int = None) -> bool:
        """Load wallet-based data"""
        try:
            # Load wallet classes
            classes_path = os.path.join(self.data_dir, 'wallets_classes.csv')
            if os.path.exists(classes_path):
                self.classes_df = pd.read_csv(classes_path)
                if sample_size and len(self.classes_df) > sample_size:
                    self.classes_df = self._stratified_sample(self.classes_df, sample_size)
            
            # Load wallet features
            features_path = os.path.join(self.data_dir, 'wallets_features.csv')
            if os.path.exists(features_path):
                try:
                    if sample_size and sample_size <= 20000:
                        self.features_df = pd.read_csv(features_path, nrows=sample_size * 2)
                except Exception as e:
                    print(f"Features file too large: {e}")
                    self.features_df = None
            
            # For wallet data, we need to construct edges from transactions
            edges_path = os.path.join(self.data_dir, 'txs_edgelist.csv')
            if os.path.exists(edges_path):
                self.edges_df = pd.read_csv(edges_path)
            
            return True
            
        except Exception as e:
            print(f"Error loading wallet data: {e}")
            return False
    
    def _stratified_sample(self, df: pd.DataFrame, sample_size: int) -> pd.DataFrame:
        """Stratified sampling to maintain class distribution"""
        label_col = df.columns[1] if len(df.columns) > 1 else df.columns[0]
        
        # Count by class
        class_counts = df[label_col].value_counts()
        
        # Sample proportionally
        sampled = []
        for class_val, count in class_counts.items():
            class_df = df[df[label_col] == class_val]
            n_samples = max(1, int(sample_size * count / len(df)))
            n_samples = min(n_samples, len(class_df))
            sampled.append(class_df.sample(n=n_samples, random_state=42))
        
        result = pd.concat(sampled, ignore_index=True)
        
        # If still too many, randomly sample
        if len(result) > sample_size:
            result = result.sample(n=sample_size, random_state=42)
        
        return result
    
    def preprocess(self, train_ratio: float = 0.6, val_ratio: float = 0.2) -> GraphData:
        """
        Preprocess data for GNN training
        
        Returns:
            GraphData object with features, labels, adjacency matrix, and masks
        """
        if self.classes_df is None:
            raise ValueError("No data loaded. Call load_data() first.")
        
        # Build ID mappings
        unique_ids = self.classes_df.iloc[:, 0].astype(str).unique()
        self.id_to_idx = {str(id_): idx for idx, id_ in enumerate(unique_ids)}
        self.idx_to_id = {idx: str(id_) for id_, idx in self.id_to_idx.items()}
        
        n_nodes = len(unique_ids)
        
        # Build adjacency matrix
        adjacency = self._build_adjacency_matrix(n_nodes)
        
        # Build feature matrix
        features = self._build_feature_matrix(n_nodes)
        
        # Build labels
        labels = self._build_labels(n_nodes)
        
        # Create masks
        train_mask, val_mask, test_mask = self._create_masks(labels, train_ratio, val_ratio)
        
        return GraphData(
            features=features,
            labels=labels,
            adjacency=adjacency,
            train_mask=train_mask,
            val_mask=val_mask,
            test_mask=test_mask,
            id_to_idx=self.id_to_idx,
            idx_to_id=self.idx_to_id
        )
    
    def _build_adjacency_matrix(self, n_nodes: int) -> sparse.csr_matrix:
        """Build sparse adjacency matrix from edges"""
        if self.edges_df is None or len(self.edges_df) == 0:
            # Return identity matrix if no edges
            return sparse.eye(n_nodes, format='csr')
        
        rows = []
        cols = []
        
        for _, row in self.edges_df.iterrows():
            source = str(row.iloc[0])
            target = str(row.iloc[1])
            
            if source in self.id_to_idx and target in self.id_to_idx:
                src_idx = self.id_to_idx[source]
                tgt_idx = self.id_to_idx[target]
                rows.append(src_idx)
                cols.append(tgt_idx)
        
        if len(rows) == 0:
            return sparse.eye(n_nodes, format='csr')
        
        # Create sparse matrix
        data = np.ones(len(rows))
        adj = sparse.csr_matrix((data, (rows, cols)), shape=(n_nodes, n_nodes))
        
        # Add self-loops and make symmetric
        adj = adj + adj.T
        adj = adj + sparse.eye(n_nodes)
        
        # Binarize (multiple edges → single edge)
        adj.data = np.ones_like(adj.data)
        
        return adj
    
    def _build_feature_matrix(self, n_nodes: int) -> np.ndarray:
        """Build node feature matrix"""
        if self.features_df is not None and len(self.features_df) > 0:
            # Use provided features
            feature_cols = self.features_df.columns[1:]  # Skip ID column
            
            # Build feature matrix
            features = np.zeros((n_nodes, len(feature_cols)))
            
            for _, row in self.features_df.iterrows():
                node_id = str(row.iloc[0])
                if node_id in self.id_to_idx:
                    idx = self.id_to_idx[node_id]
                    features[idx] = row.iloc[1:].values
            
            # Normalize features
            features = self._normalize_features(features)
            
        else:
            # Generate structural features
            features = self._generate_structural_features(n_nodes)
        
        return features.astype(np.float32)
    
    def _generate_structural_features(self, n_nodes: int) -> np.ndarray:
        """Generate structural features from graph topology"""
        import networkx as nx
        
        # Build networkx graph for feature calculation
        G = nx.DiGraph()
        
        if self.edges_df is not None:
            for _, row in self.edges_df.iterrows():
                source = str(row.iloc[0])
                target = str(row.iloc[1])
                if source in self.id_to_idx and target in self.id_to_idx:
                    amount = row.iloc[2] if len(row) > 2 else 1.0
                    G.add_edge(source, target, amount=amount)
        
        n_features = 16
        features = np.zeros((n_nodes, n_features))
        
        for node_id, idx in self.id_to_idx.items():
            if node_id in G:
                # Degree features
                features[idx, 0] = G.in_degree(node_id)
                features[idx, 1] = G.out_degree(node_id)
                features[idx, 2] = G.degree(node_id)
                
                # Amount features
                in_amounts = [G[pred][node_id].get('amount', 0) for pred in G.predecessors(node_id)]
                out_amounts = [G[node_id][succ].get('amount', 0) for succ in G.successors(node_id)]
                
                features[idx, 3] = sum(in_amounts) if in_amounts else 0
                features[idx, 4] = sum(out_amounts) if out_amounts else 0
                features[idx, 5] = np.mean(in_amounts) if in_amounts else 0
                features[idx, 6] = np.mean(out_amounts) if out_amounts else 0
                features[idx, 7] = np.std(in_amounts) if len(in_amounts) > 1 else 0
                features[idx, 8] = np.std(out_amounts) if len(out_amounts) > 1 else 0
                
                # Balance
                features[idx, 9] = features[idx, 3] - features[idx, 4]
                
                # Ratios
                features[idx, 10] = features[idx, 0] / (features[idx, 1] + 1)  # In/out degree ratio
                features[idx, 11] = features[idx, 3] / (features[idx, 4] + 1)  # In/out amount ratio
                
                # Local clustering (undirected)
                try:
                    features[idx, 12] = nx.clustering(G.to_undirected(), node_id)
                except:
                    features[idx, 12] = 0
                
                # Neighbor stats
                neighbors = list(G.predecessors(node_id)) + list(G.successors(node_id))
                features[idx, 13] = len(set(neighbors))  # Unique neighbors
                features[idx, 14] = len(neighbors) - len(set(neighbors))  # Repeated connections
                features[idx, 15] = 1 if G.in_degree(node_id) > 5 and G.out_degree(node_id) > 5 else 0
        
        return self._normalize_features(features)
    
    def _normalize_features(self, features: np.ndarray) -> np.ndarray:
        """Normalize features to zero mean, unit variance"""
        mean = features.mean(axis=0)
        std = features.std(axis=0)
        std[std == 0] = 1  # Avoid division by zero
        return (features - mean) / std
    
    def _build_labels(self, n_nodes: int) -> np.ndarray:
        """Build label array from classes dataframe"""
        labels = np.zeros(n_nodes, dtype=np.int64)
        
        id_col = self.classes_df.columns[0]
        label_col = self.classes_df.columns[1] if len(self.classes_df.columns) > 1 else id_col
        
        for _, row in self.classes_df.iterrows():
            node_id = str(row[id_col])
            if node_id in self.id_to_idx:
                idx = self.id_to_idx[node_id]
                label = row[label_col]
                
                # Map labels: 1 (illicit) → 1, 2 (licit) → 0, 3 (unknown) → 0
                if label == 1:
                    labels[idx] = 1
                else:
                    labels[idx] = 0
        
        return labels
    
    def _create_masks(self, labels: np.ndarray, 
                     train_ratio: float, val_ratio: float) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Create train/val/test masks with stratification"""
        n_nodes = len(labels)
        
        # Get indices for each class
        illicit_idx = np.where(labels == 1)[0]
        licit_idx = np.where(labels == 0)[0]
        
        # Shuffle
        np.random.seed(42)
        np.random.shuffle(illicit_idx)
        np.random.shuffle(licit_idx)
        
        # Split each class
        def split_indices(indices):
            n = len(indices)
            train_end = int(n * train_ratio)
            val_end = int(n * (train_ratio + val_ratio))
            return indices[:train_end], indices[train_end:val_end], indices[val_end:]
        
        illicit_train, illicit_val, illicit_test = split_indices(illicit_idx)
        licit_train, licit_val, licit_test = split_indices(licit_idx)
        
        # Create masks
        train_mask = np.zeros(n_nodes, dtype=bool)
        val_mask = np.zeros(n_nodes, dtype=bool)
        test_mask = np.zeros(n_nodes, dtype=bool)
        
        train_mask[np.concatenate([illicit_train, licit_train])] = True
        val_mask[np.concatenate([illicit_val, licit_val])] = True
        test_mask[np.concatenate([illicit_test, licit_test])] = True
        
        return train_mask, val_mask, test_mask
    
    def get_edges_dataframe(self) -> pd.DataFrame:
        """Get edges dataframe for graph construction"""
        return self.edges_df
    
    def get_statistics(self) -> Dict:
        """Get dataset statistics"""
        stats = {
            'data_type': self.data_type,
            'num_nodes': len(self.id_to_idx),
            'num_edges': len(self.edges_df) if self.edges_df is not None else 0,
            'has_features': self.features_df is not None,
            'feature_dim': len(self.features_df.columns) - 1 if self.features_df is not None else 16
        }
        
        if self.classes_df is not None:
            label_col = self.classes_df.columns[1] if len(self.classes_df.columns) > 1 else self.classes_df.columns[0]
            class_counts = self.classes_df[label_col].value_counts().to_dict()
            stats['class_distribution'] = {
                'illicit': class_counts.get(1, 0),
                'licit': class_counts.get(2, 0),
                'unknown': class_counts.get(3, 0)
            }
        
        return stats
