"""
Graph Neural Network Models for Blockchain AML Detection
Implements GCN, GAT, GraphSAGE, and specialized AML detection models
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
from scipy import sparse
from typing import Optional, Tuple, Union, Dict


def normalize_adjacency(adj: Union[np.ndarray, sparse.csr_matrix], 
                        add_self_loops: bool = True) -> torch.Tensor:
    """
    Normalize adjacency matrix using symmetric normalization: D^(-1/2) * A * D^(-1/2)
    Supports both dense and sparse matrices for memory efficiency
    
    Args:
        adj: Adjacency matrix (dense numpy array or sparse CSR matrix)
        add_self_loops: Whether to add self-loops
    
    Returns:
        Normalized adjacency as torch tensor
    """
    # Convert to sparse if dense and large
    if isinstance(adj, np.ndarray):
        if adj.shape[0] > 5000:
            adj = sparse.csr_matrix(adj)
        else:
            if add_self_loops:
                adj = adj + np.eye(adj.shape[0])
            
            # Compute degree
            degree = np.sum(adj, axis=1).A1 if sparse.issparse(adj) else np.sum(adj, axis=1)
            degree = np.maximum(degree, 1e-10)
            d_inv_sqrt = np.power(degree, -0.5)
            d_inv_sqrt[np.isinf(d_inv_sqrt)] = 0.0
            d_mat = np.diag(d_inv_sqrt)
            
            normalized = d_mat @ adj @ d_mat
            return torch.FloatTensor(normalized)
    
    # Sparse matrix path
    if add_self_loops:
        adj = adj + sparse.eye(adj.shape[0], format='csr')
    
    # Compute degree
    degree = np.array(adj.sum(axis=1)).flatten()
    degree = np.maximum(degree, 1e-10)
    d_inv_sqrt = np.power(degree, -0.5)
    d_inv_sqrt[np.isinf(d_inv_sqrt)] = 0.0
    
    # Create diagonal matrix
    d_mat = sparse.diags(d_inv_sqrt)
    
    # Normalize
    normalized = d_mat @ adj @ d_mat
    
    # Convert to torch sparse tensor
    normalized_coo = normalized.tocoo()
    indices = torch.LongTensor(np.vstack([normalized_coo.row, normalized_coo.col]))
    values = torch.FloatTensor(normalized_coo.data)
    shape = torch.Size(normalized_coo.shape)
    
    return torch.sparse_coo_tensor(indices, values, shape)


class GCNLayer(nn.Module):
    """
    Graph Convolutional Layer
    Implements: H' = σ(Ã * H * W)
    """
    
    def __init__(self, in_features: int, out_features: int, 
                 bias: bool = True, activation: bool = True,
                 dropout: float = 0.0):
        super(GCNLayer, self).__init__()
        
        self.linear = nn.Linear(in_features, out_features, bias=bias)
        self.activation = activation
        self.dropout = nn.Dropout(dropout) if dropout > 0 else None
        
        # Initialize weights
        nn.init.xavier_uniform_(self.linear.weight)
        if bias:
            nn.init.zeros_(self.linear.bias)
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """
        Forward pass
        
        Args:
            x: Node feature matrix (N, in_features)
            adj: Normalized adjacency matrix (N, N)
        
        Returns:
            Updated node features (N, out_features)
        """
        # Apply linear transformation
        h = self.linear(x)
        
        # Aggregate using adjacency
        if adj.is_sparse:
            h = torch.sparse.mm(adj, h)
        else:
            h = torch.mm(adj, h)
        
        # Apply activation and dropout
        if self.activation:
            h = F.relu(h)
        
        if self.dropout is not None:
            h = self.dropout(h)
        
        return h


class GATLayer(nn.Module):
    """
    Graph Attention Layer
    Implements attention-based message passing
    """
    
    def __init__(self, in_features: int, out_features: int,
                 num_heads: int = 4, dropout: float = 0.1,
                 concat: bool = True, negative_slope: float = 0.2):
        super(GATLayer, self).__init__()
        
        self.in_features = in_features
        self.out_features = out_features
        self.num_heads = num_heads
        self.concat = concat
        self.negative_slope = negative_slope
        
        # Linear transformation for each head
        self.W = nn.Linear(in_features, out_features * num_heads, bias=False)
        
        # Attention parameters
        self.a_src = nn.Parameter(torch.zeros(num_heads, out_features))
        self.a_dst = nn.Parameter(torch.zeros(num_heads, out_features))
        
        self.leaky_relu = nn.LeakyReLU(negative_slope)
        self.dropout = nn.Dropout(dropout)
        
        self._reset_parameters()
    
    def _reset_parameters(self):
        nn.init.xavier_uniform_(self.W.weight)
        nn.init.xavier_uniform_(self.a_src)
        nn.init.xavier_uniform_(self.a_dst)
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """
        Forward pass with attention mechanism
        
        Args:
            x: Node features (N, in_features)
            adj: Adjacency matrix (N, N)
        
        Returns:
            Updated features (N, out_features * num_heads) if concat else (N, out_features)
        """
        N = x.size(0)
        
        # Linear transformation: (N, in_features) -> (N, num_heads * out_features)
        h = self.W(x).view(N, self.num_heads, self.out_features)
        
        # Compute attention scores
        # (N, num_heads, out_features) * (num_heads, out_features) -> (N, num_heads)
        attn_src = (h * self.a_src).sum(dim=-1)  # (N, num_heads)
        attn_dst = (h * self.a_dst).sum(dim=-1)  # (N, num_heads)
        
        # Compute pairwise attention: e_ij = LeakyReLU(a^T [Wh_i || Wh_j])
        # For efficiency, we compute this as attn_src[i] + attn_dst[j]
        attn = attn_src.unsqueeze(1) + attn_dst.unsqueeze(0)  # (N, N, num_heads)
        attn = self.leaky_relu(attn)
        
        # Mask attention where there's no edge
        if adj.is_sparse:
            adj_dense = adj.to_dense()
        else:
            adj_dense = adj
        
        mask = (adj_dense == 0).unsqueeze(-1).expand_as(attn)
        attn = attn.masked_fill(mask, float('-inf'))
        
        # Softmax over neighbors
        attn = F.softmax(attn, dim=1)
        attn = self.dropout(attn)
        
        # Replace NaN with 0 (for isolated nodes)
        attn = torch.nan_to_num(attn, nan=0.0)
        
        # Aggregate: (N, N, num_heads) @ (N, num_heads, out_features) -> (N, num_heads, out_features)
        h = h.permute(1, 0, 2)  # (num_heads, N, out_features)
        attn = attn.permute(2, 0, 1)  # (num_heads, N, N)
        
        out = torch.bmm(attn, h)  # (num_heads, N, out_features)
        out = out.permute(1, 0, 2)  # (N, num_heads, out_features)
        
        if self.concat:
            return out.reshape(N, -1)  # (N, num_heads * out_features)
        else:
            return out.mean(dim=1)  # (N, out_features)


class GraphSAGELayer(nn.Module):
    """
    GraphSAGE Layer with mean aggregation
    Implements: h_v' = σ(W * [h_v || AGG(h_u : u ∈ N(v))])
    """
    
    def __init__(self, in_features: int, out_features: int,
                 dropout: float = 0.0, bias: bool = True,
                 normalize: bool = True):
        super(GraphSAGELayer, self).__init__()
        
        self.in_features = in_features
        self.out_features = out_features
        self.normalize = normalize
        
        # Transformation for self features
        self.linear_self = nn.Linear(in_features, out_features, bias=bias)
        
        # Transformation for neighbor features
        self.linear_neigh = nn.Linear(in_features, out_features, bias=bias)
        
        self.dropout = nn.Dropout(dropout) if dropout > 0 else None
        
        self._reset_parameters()
    
    def _reset_parameters(self):
        nn.init.xavier_uniform_(self.linear_self.weight)
        nn.init.xavier_uniform_(self.linear_neigh.weight)
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """
        Forward pass
        
        Args:
            x: Node features (N, in_features)
            adj: Adjacency matrix (N, N)
        
        Returns:
            Updated features (N, out_features)
        """
        # Self transformation
        h_self = self.linear_self(x)
        
        # Neighbor aggregation (mean)
        if adj.is_sparse:
            # Normalize adjacency for mean aggregation
            adj_dense = adj.to_dense()
        else:
            adj_dense = adj
        
        # Compute degree for normalization
        degree = adj_dense.sum(dim=1, keepdim=True).clamp(min=1)
        adj_norm = adj_dense / degree
        
        # Aggregate neighbor features
        h_neigh = torch.mm(adj_norm, x)
        h_neigh = self.linear_neigh(h_neigh)
        
        # Combine
        h = h_self + h_neigh
        
        if self.normalize:
            h = F.normalize(h, p=2, dim=1)
        
        h = F.relu(h)
        
        if self.dropout is not None:
            h = self.dropout(h)
        
        return h


class GCNModel(nn.Module):
    """
    Multi-layer Graph Convolutional Network for node classification
    """
    
    def __init__(self, input_dim: int, hidden_dim: int = 128,
                 output_dim: int = 2, num_layers: int = 2,
                 dropout: float = 0.3):
        super(GCNModel, self).__init__()
        
        self.layers = nn.ModuleList()
        
        # Input layer
        self.layers.append(GCNLayer(input_dim, hidden_dim, dropout=dropout))
        
        # Hidden layers
        for _ in range(num_layers - 2):
            self.layers.append(GCNLayer(hidden_dim, hidden_dim, dropout=dropout))
        
        # Output layer (no activation)
        if num_layers > 1:
            self.layers.append(GCNLayer(hidden_dim, output_dim, activation=False))
        else:
            self.layers = nn.ModuleList([
                GCNLayer(input_dim, output_dim, activation=False)
            ])
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """
        Forward pass through all layers
        
        Args:
            x: Input features (N, input_dim)
            adj: Normalized adjacency matrix (N, N)
        
        Returns:
            Output logits (N, output_dim)
        """
        for layer in self.layers:
            x = layer(x, adj)
        return x
    
    def get_embeddings(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """Get node embeddings from the penultimate layer"""
        for layer in self.layers[:-1]:
            x = layer(x, adj)
        return x


class GATModel(nn.Module):
    """
    Graph Attention Network for node classification
    """
    
    def __init__(self, input_dim: int, hidden_dim: int = 64,
                 output_dim: int = 2, num_heads: int = 4,
                 num_layers: int = 2, dropout: float = 0.3):
        super(GATModel, self).__init__()
        
        self.layers = nn.ModuleList()
        
        # Input layer with multi-head attention
        self.layers.append(
            GATLayer(input_dim, hidden_dim, num_heads=num_heads, 
                    dropout=dropout, concat=True)
        )
        
        # Hidden layers
        for _ in range(num_layers - 2):
            self.layers.append(
                GATLayer(hidden_dim * num_heads, hidden_dim, 
                        num_heads=num_heads, dropout=dropout, concat=True)
            )
        
        # Output layer
        if num_layers > 1:
            in_dim = hidden_dim * num_heads
        else:
            in_dim = input_dim
            self.layers = nn.ModuleList()
        
        self.output_layer = GATLayer(
            in_dim if num_layers > 1 else input_dim, 
            output_dim, num_heads=1, dropout=0.0, concat=False
        )
        
        self.dropout = nn.Dropout(dropout)
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """Forward pass"""
        for layer in self.layers:
            x = F.elu(layer(x, adj))
            x = self.dropout(x)
        
        x = self.output_layer(x, adj)
        return x


class GraphSAGEModel(nn.Module):
    """
    GraphSAGE model for node classification
    """
    
    def __init__(self, input_dim: int, hidden_dim: int = 128,
                 output_dim: int = 2, num_layers: int = 2,
                 dropout: float = 0.3):
        super(GraphSAGEModel, self).__init__()
        
        self.layers = nn.ModuleList()
        
        # Input layer
        self.layers.append(GraphSAGELayer(input_dim, hidden_dim, dropout=dropout))
        
        # Hidden layers
        for _ in range(num_layers - 2):
            self.layers.append(GraphSAGELayer(hidden_dim, hidden_dim, dropout=dropout))
        
        # Output layer
        self.output = nn.Linear(hidden_dim if num_layers > 1 else input_dim, output_dim)
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """Forward pass"""
        for layer in self.layers:
            x = layer(x, adj)
        return self.output(x)


class AMLDetectionGNN(nn.Module):
    """
    Specialized GNN for Anti-Money Laundering detection
    Combines structural features with attention mechanism
    """
    
    def __init__(self, input_dim: int, hidden_dim: int = 128,
                 output_dim: int = 2, num_layers: int = 3,
                 num_heads: int = 4, dropout: float = 0.3):
        super(AMLDetectionGNN, self).__init__()
        
        # Initial feature projection
        self.input_proj = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim)
        )
        
        # GCN layers for structural learning
        self.gcn_layers = nn.ModuleList([
            GCNLayer(hidden_dim, hidden_dim, dropout=dropout)
            for _ in range(num_layers - 1)
        ])
        
        # Attention layer for final refinement
        self.attention = GATLayer(
            hidden_dim, hidden_dim // num_heads,
            num_heads=num_heads, dropout=dropout, concat=True
        )
        
        # Classification head
        self.classifier = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim // 2, output_dim)
        )
        
        # Skip connection weight
        self.skip_weight = nn.Parameter(torch.ones(1) * 0.5)
    
    def forward(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """Forward pass with skip connections"""
        # Project input
        h = self.input_proj(x)
        h0 = h.clone()
        
        # GCN layers with residual
        for layer in self.gcn_layers:
            h = layer(h, adj) + self.skip_weight * h
        
        # Attention refinement
        h = self.attention(h, adj)
        
        # Add skip from input projection
        h = h + self.skip_weight * h0
        
        # Classify
        return self.classifier(h)
    
    def get_embeddings(self, x: torch.Tensor, adj: torch.Tensor) -> torch.Tensor:
        """Get node embeddings"""
        h = self.input_proj(x)
        
        for layer in self.gcn_layers:
            h = layer(h, adj) + self.skip_weight * h
        
        h = self.attention(h, adj)
        return h


def get_model(model_type: str, input_dim: int, hidden_dim: int = 128,
              output_dim: int = 2, num_layers: int = 2,
              dropout: float = 0.3, **kwargs) -> nn.Module:
    """
    Factory function to create models
    
    Args:
        model_type: One of 'GCN', 'GAT', 'GraphSAGE', 'AML'
        input_dim: Input feature dimension
        hidden_dim: Hidden layer dimension
        output_dim: Output dimension (number of classes)
        num_layers: Number of GNN layers
        dropout: Dropout rate
    
    Returns:
        Instantiated model
    """
    model_type = model_type.upper()
    
    if model_type == 'GCN':
        return GCNModel(input_dim, hidden_dim, output_dim, num_layers, dropout)
    elif model_type == 'GAT':
        num_heads = kwargs.get('num_heads', 4)
        return GATModel(input_dim, hidden_dim, output_dim, num_heads, num_layers, dropout)
    elif model_type == 'GRAPHSAGE' or model_type == 'SAGE':
        return GraphSAGEModel(input_dim, hidden_dim, output_dim, num_layers, dropout)
    elif model_type == 'AML':
        num_heads = kwargs.get('num_heads', 4)
        return AMLDetectionGNN(input_dim, hidden_dim, output_dim, num_layers, num_heads, dropout)
    else:
        raise ValueError(f"Unknown model type: {model_type}")


class Trainer:
    """
    Trainer class for GNN models
    """
    
    def __init__(self, model: nn.Module, learning_rate: float = 0.01,
                 weight_decay: float = 5e-4, class_weights: Optional[torch.Tensor] = None):
        self.model = model
        self.optimizer = torch.optim.Adam(
            model.parameters(), 
            lr=learning_rate, 
            weight_decay=weight_decay
        )
        
        if class_weights is not None:
            self.criterion = nn.CrossEntropyLoss(weight=class_weights)
        else:
            self.criterion = nn.CrossEntropyLoss()
        
        self.scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
            self.optimizer, mode='max', factor=0.5, patience=10
        )
        
        self.train_losses = []
        self.val_losses = []
        self.train_accs = []
        self.val_accs = []
    
    def train_epoch(self, x: torch.Tensor, adj: torch.Tensor,
                    labels: torch.Tensor, train_mask: torch.Tensor) -> Tuple[float, float]:
        """Train for one epoch"""
        self.model.train()
        self.optimizer.zero_grad()
        
        out = self.model(x, adj)
        loss = self.criterion(out[train_mask], labels[train_mask])
        
        loss.backward()
        torch.nn.utils.clip_grad_norm_(self.model.parameters(), max_norm=1.0)
        self.optimizer.step()
        
        # Compute accuracy
        pred = out[train_mask].argmax(dim=1)
        acc = (pred == labels[train_mask]).float().mean().item()
        
        return loss.item(), acc
    
    @torch.no_grad()
    def evaluate(self, x: torch.Tensor, adj: torch.Tensor,
                labels: torch.Tensor, mask: torch.Tensor) -> Tuple[float, float, np.ndarray, np.ndarray]:
        """Evaluate model"""
        self.model.eval()
        
        out = self.model(x, adj)
        loss = self.criterion(out[mask], labels[mask]).item()
        
        probs = F.softmax(out[mask], dim=1)
        pred = out[mask].argmax(dim=1)
        acc = (pred == labels[mask]).float().mean().item()
        
        return loss, acc, pred.numpy(), probs.numpy()
    
    def train(self, x: torch.Tensor, adj: torch.Tensor, labels: torch.Tensor,
              train_mask: torch.Tensor, val_mask: torch.Tensor,
              epochs: int = 100, early_stopping: int = 20,
              verbose: bool = True) -> Dict:
        """
        Full training loop with early stopping
        
        Returns:
            Dictionary with training history
        """
        best_val_acc = 0
        patience_counter = 0
        best_state = None
        
        for epoch in range(epochs):
            train_loss, train_acc = self.train_epoch(x, adj, labels, train_mask)
            val_loss, val_acc, _, _ = self.evaluate(x, adj, labels, val_mask)
            
            self.train_losses.append(train_loss)
            self.val_losses.append(val_loss)
            self.train_accs.append(train_acc)
            self.val_accs.append(val_acc)
            
            self.scheduler.step(val_acc)
            
            if val_acc > best_val_acc:
                best_val_acc = val_acc
                patience_counter = 0
                best_state = self.model.state_dict().copy()
            else:
                patience_counter += 1
            
            if verbose and epoch % 10 == 0:
                print(f"Epoch {epoch:3d}: Train Loss={train_loss:.4f}, "
                      f"Train Acc={train_acc:.4f}, Val Acc={val_acc:.4f}")
            
            if patience_counter >= early_stopping:
                if verbose:
                    print(f"Early stopping at epoch {epoch}")
                break
        
        # Restore best model
        if best_state is not None:
            self.model.load_state_dict(best_state)
        
        return {
            'train_losses': self.train_losses,
            'val_losses': self.val_losses,
            'train_accs': self.train_accs,
            'val_accs': self.val_accs,
            'best_val_acc': best_val_acc,
            'epochs_trained': len(self.train_losses)
        }
    
    @torch.no_grad()
    def predict(self, x: torch.Tensor, adj: torch.Tensor) -> Tuple[np.ndarray, np.ndarray]:
        """Get predictions for all nodes"""
        self.model.eval()
        out = self.model(x, adj)
        probs = F.softmax(out, dim=1)
        preds = out.argmax(dim=1)
        return preds.numpy(), probs.numpy()
