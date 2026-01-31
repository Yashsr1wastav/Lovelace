"""
CryptoGuard - GNN Models for AML Detection
Custom Graph Neural Network implementations
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
from scipy import sparse


class GCNLayer(nn.Module):
    """Graph Convolutional Network Layer"""
    
    def __init__(self, in_features: int, out_features: int, bias: bool = True):
        super().__init__()
        self.weight = nn.Parameter(torch.FloatTensor(in_features, out_features))
        if bias:
            self.bias = nn.Parameter(torch.FloatTensor(out_features))
        else:
            self.register_parameter('bias', None)
        self.reset_parameters()
    
    def reset_parameters(self):
        nn.init.xavier_uniform_(self.weight)
        if self.bias is not None:
            nn.init.zeros_(self.bias)
    
    def forward(self, x, adj):
        support = torch.mm(x, self.weight)
        output = torch.spmm(adj, support)
        if self.bias is not None:
            output = output + self.bias
        return output


class GATLayer(nn.Module):
    """Graph Attention Network Layer"""
    
    def __init__(self, in_features: int, out_features: int, 
                 num_heads: int = 4, dropout: float = 0.1, concat: bool = True):
        super().__init__()
        self.num_heads = num_heads
        self.out_features = out_features
        self.concat = concat
        
        self.W = nn.Parameter(torch.FloatTensor(in_features, num_heads * out_features))
        self.a_src = nn.Parameter(torch.FloatTensor(num_heads, out_features))
        self.a_dst = nn.Parameter(torch.FloatTensor(num_heads, out_features))
        
        self.leaky_relu = nn.LeakyReLU(0.2)
        self.dropout = nn.Dropout(dropout)
        
        self.reset_parameters()
    
    def reset_parameters(self):
        nn.init.xavier_uniform_(self.W)
        nn.init.xavier_uniform_(self.a_src.view(1, -1))
        nn.init.xavier_uniform_(self.a_dst.view(1, -1))
    
    def forward(self, x, adj):
        N = x.size(0)
        
        # Linear transformation
        h = torch.mm(x, self.W).view(N, self.num_heads, self.out_features)
        
        # Compute attention scores
        attn_src = (h * self.a_src).sum(dim=-1)
        attn_dst = (h * self.a_dst).sum(dim=-1)
        
        # Use adjacency for masking
        if adj.is_sparse:
            adj_dense = adj.to_dense()
        else:
            adj_dense = adj
        
        attn = attn_src.unsqueeze(2) + attn_dst.unsqueeze(1)
        attn = self.leaky_relu(attn)
        
        # Mask attention where no edge exists
        mask = (adj_dense == 0).unsqueeze(0).expand(self.num_heads, -1, -1).permute(1, 0, 2)
        attn = attn.masked_fill(mask, float('-inf'))
        
        # Softmax and dropout
        attn = F.softmax(attn, dim=-1)
        attn = torch.nan_to_num(attn, nan=0.0)
        attn = self.dropout(attn)
        
        # Apply attention
        h_prime = torch.bmm(attn.permute(1, 0, 2), h.permute(1, 0, 2))
        h_prime = h_prime.permute(1, 0, 2)
        
        if self.concat:
            return h_prime.reshape(N, -1)
        else:
            return h_prime.mean(dim=1)


class GraphSAGELayer(nn.Module):
    """GraphSAGE Layer with mean aggregation"""
    
    def __init__(self, in_features: int, out_features: int, bias: bool = True):
        super().__init__()
        self.weight_self = nn.Linear(in_features, out_features, bias=False)
        self.weight_neigh = nn.Linear(in_features, out_features, bias=False)
        if bias:
            self.bias = nn.Parameter(torch.FloatTensor(out_features))
        else:
            self.register_parameter('bias', None)
        self.reset_parameters()
    
    def reset_parameters(self):
        nn.init.xavier_uniform_(self.weight_self.weight)
        nn.init.xavier_uniform_(self.weight_neigh.weight)
        if self.bias is not None:
            nn.init.zeros_(self.bias)
    
    def forward(self, x, adj):
        # Self transformation
        self_feat = self.weight_self(x)
        
        # Neighbor aggregation (mean)
        if adj.is_sparse:
            row_sum = torch.sparse.sum(adj, dim=1).to_dense().unsqueeze(1)
        else:
            row_sum = adj.sum(dim=1, keepdim=True)
        row_sum = torch.clamp(row_sum, min=1)
        
        neigh_feat = torch.spmm(adj, x) / row_sum
        neigh_feat = self.weight_neigh(neigh_feat)
        
        # Combine
        output = self_feat + neigh_feat
        if self.bias is not None:
            output = output + self.bias
        
        return F.normalize(output, p=2, dim=1)


class GCNModel(nn.Module):
    """Graph Convolutional Network"""
    
    def __init__(self, input_dim: int, hidden_dim: int, output_dim: int, 
                 num_layers: int = 2, dropout: float = 0.5):
        super().__init__()
        self.layers = nn.ModuleList()
        
        # Input layer
        self.layers.append(GCNLayer(input_dim, hidden_dim))
        
        # Hidden layers
        for _ in range(num_layers - 2):
            self.layers.append(GCNLayer(hidden_dim, hidden_dim))
        
        # Output layer
        self.layers.append(GCNLayer(hidden_dim, output_dim))
        
        self.dropout = dropout
    
    def forward(self, x, adj):
        for i, layer in enumerate(self.layers[:-1]):
            x = layer(x, adj)
            x = F.relu(x)
            x = F.dropout(x, p=self.dropout, training=self.training)
        
        x = self.layers[-1](x, adj)
        return x


class GATModel(nn.Module):
    """Graph Attention Network"""
    
    def __init__(self, input_dim: int, hidden_dim: int, output_dim: int,
                 num_layers: int = 2, num_heads: int = 4, dropout: float = 0.5):
        super().__init__()
        self.layers = nn.ModuleList()
        
        # Input layer
        self.layers.append(GATLayer(input_dim, hidden_dim, num_heads, dropout, concat=True))
        
        # Hidden layers
        for _ in range(num_layers - 2):
            self.layers.append(GATLayer(hidden_dim * num_heads, hidden_dim, num_heads, dropout, concat=True))
        
        # Output layer
        self.layers.append(GATLayer(hidden_dim * num_heads, output_dim, 1, dropout, concat=False))
        
        self.dropout = dropout
    
    def forward(self, x, adj):
        for layer in self.layers[:-1]:
            x = layer(x, adj)
            x = F.elu(x)
            x = F.dropout(x, p=self.dropout, training=self.training)
        
        x = self.layers[-1](x, adj)
        return x


class GraphSAGEModel(nn.Module):
    """GraphSAGE Model"""
    
    def __init__(self, input_dim: int, hidden_dim: int, output_dim: int,
                 num_layers: int = 2, dropout: float = 0.5):
        super().__init__()
        self.layers = nn.ModuleList()
        
        # Input layer
        self.layers.append(GraphSAGELayer(input_dim, hidden_dim))
        
        # Hidden layers
        for _ in range(num_layers - 2):
            self.layers.append(GraphSAGELayer(hidden_dim, hidden_dim))
        
        # Output layer
        self.layers.append(GraphSAGELayer(hidden_dim, output_dim))
        
        self.dropout = dropout
    
    def forward(self, x, adj):
        for layer in self.layers[:-1]:
            x = layer(x, adj)
            x = F.relu(x)
            x = F.dropout(x, p=self.dropout, training=self.training)
        
        x = self.layers[-1](x, adj)
        return x


class AMLDetectionGNN(nn.Module):
    """
    Specialized GNN for Anti-Money Laundering Detection
    Combines multiple GNN architectures for robust detection
    """
    
    def __init__(self, input_dim: int, hidden_dim: int = 128, output_dim: int = 2,
                 num_layers: int = 3, dropout: float = 0.3):
        super().__init__()
        
        # Feature preprocessing
        self.input_bn = nn.BatchNorm1d(input_dim)
        self.input_proj = nn.Linear(input_dim, hidden_dim)
        
        # GCN branch
        self.gcn_layers = nn.ModuleList([
            GCNLayer(hidden_dim, hidden_dim) for _ in range(num_layers)
        ])
        
        # GraphSAGE branch
        self.sage_layers = nn.ModuleList([
            GraphSAGELayer(hidden_dim, hidden_dim) for _ in range(num_layers)
        ])
        
        # Layer norms
        self.layer_norms = nn.ModuleList([
            nn.LayerNorm(hidden_dim) for _ in range(num_layers)
        ])
        
        # Skip connection weights
        self.skip_weights = nn.ParameterList([
            nn.Parameter(torch.tensor(0.5)) for _ in range(num_layers)
        ])
        
        # Classification head
        self.classifier = nn.Sequential(
            nn.Linear(hidden_dim * 2, hidden_dim),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, output_dim)
        )
        
        self.dropout = dropout
    
    def forward(self, x, adj):
        # Input preprocessing
        x = self.input_bn(x)
        x = F.relu(self.input_proj(x))
        
        gcn_out = x
        sage_out = x
        
        # Pass through both branches
        for i, (gcn_layer, sage_layer, ln) in enumerate(
            zip(self.gcn_layers, self.sage_layers, self.layer_norms)
        ):
            # GCN branch
            gcn_new = gcn_layer(gcn_out, adj)
            gcn_new = ln(gcn_new)
            gcn_new = F.relu(gcn_new)
            gcn_out = self.skip_weights[i] * gcn_out + (1 - self.skip_weights[i]) * gcn_new
            gcn_out = F.dropout(gcn_out, p=self.dropout, training=self.training)
            
            # GraphSAGE branch
            sage_new = sage_layer(sage_out, adj)
            sage_new = ln(sage_new)
            sage_new = F.relu(sage_new)
            sage_out = self.skip_weights[i] * sage_out + (1 - self.skip_weights[i]) * sage_new
            sage_out = F.dropout(sage_out, p=self.dropout, training=self.training)
        
        # Combine branches
        combined = torch.cat([gcn_out, sage_out], dim=1)
        
        # Classify
        return self.classifier(combined)


def get_model(model_type: str, input_dim: int, hidden_dim: int, output_dim: int,
              num_layers: int = 2, dropout: float = 0.5, **kwargs) -> nn.Module:
    """Factory function to create GNN models"""
    
    models = {
        'GCN': lambda: GCNModel(input_dim, hidden_dim, output_dim, num_layers, dropout),
        'GAT': lambda: GATModel(input_dim, hidden_dim, output_dim, num_layers, 
                                kwargs.get('num_heads', 4), dropout),
        'GraphSAGE': lambda: GraphSAGEModel(input_dim, hidden_dim, output_dim, num_layers, dropout),
        'AML': lambda: AMLDetectionGNN(input_dim, hidden_dim, output_dim, num_layers, dropout)
    }
    
    if model_type not in models:
        raise ValueError(f"Unknown model type: {model_type}. Choose from {list(models.keys())}")
    
    return models[model_type]()
