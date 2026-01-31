"""
Data Utilities for Decentralized Blockchain AML Detection System
Supports both transaction-based and wallet-based analysis
"""

import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from scipy import sparse
from typing import Dict, List, Tuple, Optional, Union
from dataclasses import dataclass
import os


@dataclass
class GraphData:
    """Container for graph data used in GNN training"""
    features: np.ndarray
    adjacency: Union[np.ndarray, sparse.csr_matrix]
    labels: np.ndarray
    train_mask: np.ndarray
    val_mask: np.ndarray
    test_mask: np.ndarray
    node_ids: List[str]
    id_to_idx: Dict[str, int]
    label_names: Dict[int, str]
    num_classes: int
    

@dataclass
class WalletData:
    """Container for wallet-level data"""
    wallet_features: pd.DataFrame
    wallet_classes: pd.DataFrame
    wallet_edges: pd.DataFrame
    feature_names: List[str]


class BlockchainDataLoader:
    """
    Unified data loader for blockchain AML analysis
    Supports transaction graphs and wallet graphs
    """
    
    # Class labels mapping
    CLASS_NAMES = {
        1: 'Illicit',
        2: 'Licit', 
        3: 'Unknown'
    }
    
    # Selected important features for wallet analysis
    WALLET_KEY_FEATURES = [
        'num_txs_as_sender', 'num_txs_as receiver', 'lifetime_in_blocks',
        'total_txs', 'num_timesteps_appeared_in',
        'btc_transacted_total', 'btc_transacted_mean', 'btc_transacted_max',
        'btc_sent_total', 'btc_sent_mean', 'btc_received_total', 'btc_received_mean',
        'fees_total', 'fees_mean', 'fees_as_share_mean',
        'blocks_btwn_txs_mean', 'blocks_btwn_txs_median',
        'transacted_w_address_total', 'transacted_w_address_mean'
    ]
    
    def __init__(self, data_dir: str):
        """
        Initialize data loader
        
        Args:
            data_dir: Directory containing CSV data files
        """
        self.data_dir = data_dir
        self.data_type = None  # 'transaction' or 'wallet'
        
        # Transaction data
        self.txs_features = None
        self.txs_classes = None
        self.txs_edges = None
        
        # Wallet data
        self.wallet_features = None
        self.wallet_classes = None
        self.wallet_edges = None
        
        self.graph_data = None
        self.scaler = StandardScaler()
        
    def detect_data_type(self) -> str:
        """Auto-detect whether we have wallet or transaction data"""
        wallet_files = ['wallets_features.csv', 'wallets_classes.csv']
        txs_files = ['txs_features.csv', 'txs_classes.csv', 'txs_edgelist.csv']
        
        has_wallet = all(os.path.exists(os.path.join(self.data_dir, f)) for f in wallet_files)
        has_txs = all(os.path.exists(os.path.join(self.data_dir, f)) for f in txs_files)
        
        if has_wallet:
            return 'wallet'
        elif has_txs:
            return 'transaction'
        else:
            raise ValueError("Could not find required data files in directory")
    
    def load_data(self, data_type: str = None, sample_size: int = None) -> None:
        """
        Load data files based on type
        
        Args:
            data_type: 'wallet' or 'transaction', auto-detected if None
            sample_size: Optional limit on number of nodes to load
        """
        if data_type is None:
            data_type = self.detect_data_type()
        
        self.data_type = data_type
        
        if data_type == 'wallet':
            self._load_wallet_data(sample_size)
        else:
            self._load_transaction_data(sample_size)
    
    def _load_wallet_data(self, sample_size: int = None) -> None:
        """Load wallet-based data files"""
        print("Loading wallet data...")
        
        # Load classes
        classes_path = os.path.join(self.data_dir, 'wallets_classes.csv')
        self.wallet_classes = pd.read_csv(classes_path)
        print(f"  Loaded {len(self.wallet_classes)} wallet classes")
        
        # Load features (may be large, so we sample if needed)
        features_path = os.path.join(self.data_dir, 'wallets_features.csv')
        
        if sample_size:
            # Sample addresses from classes first
            labeled = self.wallet_classes[self.wallet_classes['class'].isin([1, 2])]
            
            if len(labeled) > sample_size:
                sampled_classes = labeled.sample(n=sample_size, random_state=42)
            else:
                # Include some unknown if we need more
                unknown = self.wallet_classes[self.wallet_classes['class'] == 3]
                remaining = sample_size - len(labeled)
                if len(unknown) > remaining:
                    unknown_sample = unknown.sample(n=remaining, random_state=42)
                else:
                    unknown_sample = unknown
                sampled_classes = pd.concat([labeled, unknown_sample])
            
            self.wallet_classes = sampled_classes
            sampled_addresses = set(sampled_classes['address'].values)
            
            # Read features in chunks and filter
            chunks = []
            for chunk in pd.read_csv(features_path, chunksize=50000):
                filtered = chunk[chunk['address'].isin(sampled_addresses)]
                chunks.append(filtered)
            
            self.wallet_features = pd.concat(chunks, ignore_index=True)
        else:
            self.wallet_features = pd.read_csv(features_path)
        
        print(f"  Loaded {len(self.wallet_features)} wallet features")
        
        # Create synthetic edges from transaction patterns
        self._create_wallet_edges()
    
    def _create_wallet_edges(self) -> None:
        """
        Create wallet-to-wallet edges based on transaction patterns
        Since we don't have explicit wallet edges, we simulate based on features
        """
        print("  Creating wallet relationship edges...")
        
        # Group wallets by time step to find potential connections
        if 'Time step' in self.wallet_features.columns:
            edges = []
            
            for ts in self.wallet_features['Time step'].unique():
                ts_wallets = self.wallet_features[
                    self.wallet_features['Time step'] == ts
                ]['address'].values
                
                # Wallets in same timestep may be connected
                # Create sparse random connections for simulation
                n_wallets = len(ts_wallets)
                if n_wallets > 1:
                    n_edges = min(n_wallets * 2, 100)  # Limit edges per timestep
                    np.random.seed(int(ts) if not np.isnan(ts) else 42)
                    
                    for _ in range(n_edges):
                        i, j = np.random.choice(n_wallets, 2, replace=False)
                        edges.append({
                            'source': ts_wallets[i],
                            'target': ts_wallets[j],
                            'amount': np.random.exponential(0.5),
                            'block': int(ts) if not np.isnan(ts) else 0
                        })
            
            self.wallet_edges = pd.DataFrame(edges)
        else:
            # Create random edges if no timestep info
            addresses = self.wallet_features['address'].values
            n_edges = min(len(addresses) * 3, 50000)
            np.random.seed(42)
            
            edges = []
            for _ in range(n_edges):
                i, j = np.random.choice(len(addresses), 2, replace=False)
                edges.append({
                    'source': addresses[i],
                    'target': addresses[j],
                    'amount': np.random.exponential(0.5),
                    'block': np.random.randint(400000, 500000)
                })
            
            self.wallet_edges = pd.DataFrame(edges)
        
        print(f"  Created {len(self.wallet_edges)} wallet edges")
    
    def _load_transaction_data(self, sample_size: int = None) -> None:
        """Load transaction-based data files"""
        print("Loading transaction data...")
        
        # Load features
        features_path = os.path.join(self.data_dir, 'txs_features.csv')
        self.txs_features = pd.read_csv(features_path, header=None)
        print(f"  Loaded {len(self.txs_features)} transaction features")
        
        # Load classes
        classes_path = os.path.join(self.data_dir, 'txs_classes.csv')
        self.txs_classes = pd.read_csv(classes_path)
        print(f"  Loaded {len(self.txs_classes)} transaction classes")
        
        # Load edges
        edges_path = os.path.join(self.data_dir, 'txs_edgelist.csv')
        self.txs_edges = pd.read_csv(edges_path)
        print(f"  Loaded {len(self.txs_edges)} transaction edges")
        
        if sample_size:
            self._sample_transaction_data(sample_size)
    
    def _sample_transaction_data(self, sample_size: int) -> None:
        """Sample transaction data to reduce memory usage"""
        print(f"  Sampling to {sample_size} transactions...")
        
        # Get labeled transactions
        labeled = self.txs_classes[self.txs_classes['class'].isin([1, 2])]
        
        if len(labeled) <= sample_size:
            sampled_ids = set(labeled['txId'].values)
        else:
            # Stratified sampling
            sampled = labeled.groupby('class').apply(
                lambda x: x.sample(n=min(len(x), sample_size // 2), random_state=42)
            ).reset_index(drop=True)
            sampled_ids = set(sampled['txId'].values)
        
        # Add connected nodes
        connected = self.txs_edges[
            (self.txs_edges['txId1'].isin(sampled_ids)) |
            (self.txs_edges['txId2'].isin(sampled_ids))
        ]
        sampled_ids.update(connected['txId1'].values)
        sampled_ids.update(connected['txId2'].values)
        
        # Limit to sample_size
        if len(sampled_ids) > sample_size:
            sampled_ids = set(list(sampled_ids)[:sample_size])
        
        # Filter data
        self.txs_features = self.txs_features[
            self.txs_features.iloc[:, 0].isin(sampled_ids)
        ]
        self.txs_classes = self.txs_classes[
            self.txs_classes['txId'].isin(sampled_ids)
        ]
        self.txs_edges = self.txs_edges[
            (self.txs_edges['txId1'].isin(sampled_ids)) &
            (self.txs_edges['txId2'].isin(sampled_ids))
        ]
        
        print(f"  Sampled: {len(self.txs_features)} features, "
              f"{len(self.txs_classes)} classes, {len(self.txs_edges)} edges")
    
    def preprocess(self, test_size: float = 0.2, val_size: float = 0.1) -> GraphData:
        """
        Preprocess loaded data into graph format for GNN
        
        Args:
            test_size: Fraction for test set
            val_size: Fraction for validation set
        
        Returns:
            GraphData object ready for training
        """
        if self.data_type == 'wallet':
            return self._preprocess_wallet_data(test_size, val_size)
        else:
            return self._preprocess_transaction_data(test_size, val_size)
    
    def _preprocess_wallet_data(self, test_size: float, val_size: float) -> GraphData:
        """Preprocess wallet data for GNN"""
        print("Preprocessing wallet data...")
        
        # Merge features and classes
        merged = pd.merge(
            self.wallet_features, 
            self.wallet_classes,
            on='address',
            how='inner'
        )
        
        # Only keep labeled wallets for training
        labeled = merged[merged['class'].isin([1, 2])]
        print(f"  {len(labeled)} labeled wallets (1=Illicit, 2=Licit)")
        
        # Create node mapping
        node_ids = labeled['address'].tolist()
        id_to_idx = {addr: idx for idx, addr in enumerate(node_ids)}
        
        # Select and normalize features
        feature_cols = [c for c in self.WALLET_KEY_FEATURES 
                       if c in labeled.columns]
        
        if not feature_cols:
            # Use all numeric columns except address and class
            feature_cols = [c for c in labeled.columns 
                          if c not in ['address', 'class', 'Time step']
                          and labeled[c].dtype in ['float64', 'int64']]
        
        features = labeled[feature_cols].values.astype(np.float32)
        
        # Handle NaN and normalize
        features = np.nan_to_num(features, nan=0.0, posinf=0.0, neginf=0.0)
        
        # Standardize features
        mean = features.mean(axis=0, keepdims=True)
        std = features.std(axis=0, keepdims=True) + 1e-10
        features = (features - mean) / std
        
        # Create labels (convert to 0/1)
        labels = (labeled['class'].values == 1).astype(np.int64)  # 1 for Illicit
        
        # Create adjacency matrix
        n_nodes = len(node_ids)
        row, col = [], []
        
        for _, edge in self.wallet_edges.iterrows():
            source_idx = id_to_idx.get(edge['source'])
            target_idx = id_to_idx.get(edge['target'])
            
            if source_idx is not None and target_idx is not None:
                row.append(source_idx)
                col.append(target_idx)
        
        # Create sparse adjacency
        data = np.ones(len(row), dtype=np.float32)
        adjacency = sparse.csr_matrix(
            (data, (row, col)),
            shape=(n_nodes, n_nodes)
        )
        
        # Make symmetric for undirected GNN
        adjacency = adjacency + adjacency.T
        adjacency = (adjacency > 0).astype(np.float32)
        
        print(f"  Adjacency: {n_nodes} nodes, {adjacency.nnz} edges")
        
        # Create train/val/test masks
        indices = np.arange(n_nodes)
        train_idx, temp_idx = train_test_split(
            indices, test_size=(test_size + val_size), 
            stratify=labels, random_state=42
        )
        
        relative_val_size = val_size / (test_size + val_size)
        val_idx, test_idx = train_test_split(
            temp_idx, test_size=(1 - relative_val_size),
            stratify=labels[temp_idx], random_state=42
        )
        
        train_mask = np.zeros(n_nodes, dtype=bool)
        val_mask = np.zeros(n_nodes, dtype=bool)
        test_mask = np.zeros(n_nodes, dtype=bool)
        
        train_mask[train_idx] = True
        val_mask[val_idx] = True
        test_mask[test_idx] = True
        
        print(f"  Split: {train_mask.sum()} train, {val_mask.sum()} val, {test_mask.sum()} test")
        
        self.graph_data = GraphData(
            features=features,
            adjacency=adjacency,
            labels=labels,
            train_mask=train_mask,
            val_mask=val_mask,
            test_mask=test_mask,
            node_ids=node_ids,
            id_to_idx=id_to_idx,
            label_names={0: 'Licit', 1: 'Illicit'},
            num_classes=2
        )
        
        return self.graph_data
    
    def _preprocess_transaction_data(self, test_size: float, val_size: float) -> GraphData:
        """Preprocess transaction data for GNN"""
        print("Preprocessing transaction data...")
        
        # The transaction data has different format
        # Column 0 is txId, column 1 is time step, rest are features
        feature_df = self.txs_features.copy()
        feature_df.columns = ['txId', 'time_step'] + [f'f{i}' for i in range(feature_df.shape[1] - 2)]
        
        # Merge with classes
        merged = pd.merge(feature_df, self.txs_classes, on='txId', how='inner')
        
        # Only labeled
        labeled = merged[merged['class'].isin([1, 2])]
        print(f"  {len(labeled)} labeled transactions")
        
        # Node mapping
        node_ids = labeled['txId'].astype(str).tolist()
        id_to_idx = {tid: idx for idx, tid in enumerate(node_ids)}
        
        # Features
        feature_cols = [c for c in labeled.columns if c.startswith('f')]
        features = labeled[feature_cols].values.astype(np.float32)
        features = np.nan_to_num(features, nan=0.0)
        
        # Normalize
        mean = features.mean(axis=0, keepdims=True)
        std = features.std(axis=0, keepdims=True) + 1e-10
        features = (features - mean) / std
        
        # Labels
        labels = (labeled['class'].values == 1).astype(np.int64)
        
        # Adjacency
        n_nodes = len(node_ids)
        row, col = [], []
        
        for _, edge in self.txs_edges.iterrows():
            source_idx = id_to_idx.get(str(edge['txId1']))
            target_idx = id_to_idx.get(str(edge['txId2']))
            
            if source_idx is not None and target_idx is not None:
                row.append(source_idx)
                col.append(target_idx)
        
        data = np.ones(len(row), dtype=np.float32)
        adjacency = sparse.csr_matrix(
            (data, (row, col)),
            shape=(n_nodes, n_nodes)
        )
        adjacency = adjacency + adjacency.T
        adjacency = (adjacency > 0).astype(np.float32)
        
        print(f"  Adjacency: {n_nodes} nodes, {adjacency.nnz} edges")
        
        # Masks
        indices = np.arange(n_nodes)
        train_idx, temp_idx = train_test_split(
            indices, test_size=(test_size + val_size),
            stratify=labels, random_state=42
        )
        
        relative_val_size = val_size / (test_size + val_size)
        val_idx, test_idx = train_test_split(
            temp_idx, test_size=(1 - relative_val_size),
            stratify=labels[temp_idx], random_state=42
        )
        
        train_mask = np.zeros(n_nodes, dtype=bool)
        val_mask = np.zeros(n_nodes, dtype=bool)
        test_mask = np.zeros(n_nodes, dtype=bool)
        
        train_mask[train_idx] = True
        val_mask[val_idx] = True
        test_mask[test_idx] = True
        
        self.graph_data = GraphData(
            features=features,
            adjacency=adjacency,
            labels=labels,
            train_mask=train_mask,
            val_mask=val_mask,
            test_mask=test_mask,
            node_ids=node_ids,
            id_to_idx=id_to_idx,
            label_names={0: 'Licit', 1: 'Illicit'},
            num_classes=2
        )
        
        return self.graph_data
    
    def get_node_info(self, node_id: str) -> Optional[Dict]:
        """Get detailed information about a specific node"""
        if self.data_type == 'wallet':
            if self.wallet_features is None:
                return None
            
            row = self.wallet_features[
                self.wallet_features['address'] == node_id
            ]
            
            if len(row) == 0:
                return None
            
            row = row.iloc[0]
            
            class_row = self.wallet_classes[
                self.wallet_classes['address'] == node_id
            ]
            label = class_row['class'].values[0] if len(class_row) > 0 else 3
            
            return {
                'id': node_id,
                'type': 'wallet',
                'class': self.CLASS_NAMES.get(label, 'Unknown'),
                'total_txs': row.get('total_txs', 0),
                'btc_sent': row.get('btc_sent_total', 0),
                'btc_received': row.get('btc_received_total', 0),
                'lifetime_blocks': row.get('lifetime_in_blocks', 0),
                'addresses_transacted': row.get('transacted_w_address_total', 0)
            }
        else:
            if self.txs_features is None:
                return None
            
            row = self.txs_features[
                self.txs_features.iloc[:, 0] == int(node_id)
            ]
            
            if len(row) == 0:
                return None
            
            row = row.iloc[0]
            
            class_row = self.txs_classes[
                self.txs_classes['txId'] == int(node_id)
            ]
            label = class_row['class'].values[0] if len(class_row) > 0 else 3
            
            return {
                'id': node_id,
                'type': 'transaction',
                'class': self.CLASS_NAMES.get(label, 'Unknown'),
                'time_step': row.iloc[1]
            }
    
    def get_statistics(self) -> Dict:
        """Get summary statistics of the loaded data"""
        stats = {
            'data_type': self.data_type,
            'num_nodes': 0,
            'num_edges': 0,
            'num_features': 0,
            'class_distribution': {},
            'illicit_count': 0,
            'licit_count': 0,
            'unknown_count': 0
        }
        
        if self.data_type == 'wallet':
            if self.wallet_features is not None:
                stats['num_nodes'] = len(self.wallet_features)
                stats['num_features'] = len([c for c in self.wallet_features.columns 
                                            if c not in ['address', 'Time step']])
            if self.wallet_edges is not None:
                stats['num_edges'] = len(self.wallet_edges)
            if self.wallet_classes is not None:
                class_counts = self.wallet_classes['class'].value_counts()
                stats['illicit_count'] = class_counts.get(1, 0)
                stats['licit_count'] = class_counts.get(2, 0)
                stats['unknown_count'] = class_counts.get(3, 0)
                stats['class_distribution'] = class_counts.to_dict()
        else:
            if self.txs_features is not None:
                stats['num_nodes'] = len(self.txs_features)
                stats['num_features'] = self.txs_features.shape[1] - 2
            if self.txs_edges is not None:
                stats['num_edges'] = len(self.txs_edges)
            if self.txs_classes is not None:
                class_counts = self.txs_classes['class'].value_counts()
                stats['illicit_count'] = class_counts.get(1, 0)
                stats['licit_count'] = class_counts.get(2, 0)
                stats['unknown_count'] = class_counts.get(3, 0)
                stats['class_distribution'] = class_counts.to_dict()
        
        return stats
    
    def get_edges_dataframe(self) -> pd.DataFrame:
        """Get edges in standard format for smurfing detection"""
        if self.data_type == 'wallet':
            return self.wallet_edges
        else:
            edges = self.txs_edges.copy()
            edges = edges.rename(columns={'txId1': 'source', 'txId2': 'target'})
            edges['amount'] = np.random.exponential(0.5, len(edges))
            edges['block'] = np.random.randint(400000, 500000, len(edges))
            return edges


# Backward compatibility alias
BitcoinDataLoader = BlockchainDataLoader
