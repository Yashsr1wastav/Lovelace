"""
CryptoGuard - Model Trainer
Training pipeline for GNN models
"""

import torch
import torch.nn as nn
import torch.optim as optim
import numpy as np
from typing import Dict, List, Tuple, Optional
from copy import deepcopy


class Trainer:
    """
    Trainer class for GNN models with early stopping and best model tracking
    """
    
    def __init__(self, model: nn.Module, learning_rate: float = 0.01,
                 weight_decay: float = 5e-4, class_weights: Optional[List[float]] = None):
        self.model = model
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.model.to(self.device)
        
        self.optimizer = optim.Adam(
            model.parameters(), 
            lr=learning_rate, 
            weight_decay=weight_decay
        )
        
        # Handle class imbalance
        if class_weights:
            weights = torch.FloatTensor(class_weights).to(self.device)
            self.criterion = nn.CrossEntropyLoss(weight=weights)
        else:
            self.criterion = nn.CrossEntropyLoss()
        
        self.best_model_state = None
        self.best_val_loss = float('inf')
        self.best_val_acc = 0.0
    
    def train_epoch(self, features: torch.Tensor, adj: torch.Tensor,
                    labels: torch.Tensor, train_mask: torch.Tensor) -> Tuple[float, float]:
        """Train for one epoch"""
        self.model.train()
        
        features = features.to(self.device)
        adj = adj.to(self.device)
        labels = labels.to(self.device)
        train_mask = train_mask.to(self.device)
        
        self.optimizer.zero_grad()
        
        output = self.model(features, adj)
        loss = self.criterion(output[train_mask], labels[train_mask])
        
        loss.backward()
        torch.nn.utils.clip_grad_norm_(self.model.parameters(), max_norm=1.0)
        self.optimizer.step()
        
        # Calculate accuracy
        _, predicted = output[train_mask].max(dim=1)
        correct = (predicted == labels[train_mask]).sum().item()
        accuracy = correct / train_mask.sum().item()
        
        return loss.item(), accuracy
    
    @torch.no_grad()
    def validate(self, features: torch.Tensor, adj: torch.Tensor,
                 labels: torch.Tensor, val_mask: torch.Tensor) -> Tuple[float, float]:
        """Validate the model"""
        self.model.eval()
        
        features = features.to(self.device)
        adj = adj.to(self.device)
        labels = labels.to(self.device)
        val_mask = val_mask.to(self.device)
        
        output = self.model(features, adj)
        loss = self.criterion(output[val_mask], labels[val_mask])
        
        _, predicted = output[val_mask].max(dim=1)
        correct = (predicted == labels[val_mask]).sum().item()
        accuracy = correct / val_mask.sum().item()
        
        return loss.item(), accuracy
    
    def train(self, features: torch.Tensor, adj: torch.Tensor,
              labels: torch.Tensor, train_mask: torch.Tensor,
              val_mask: torch.Tensor, epochs: int = 200,
              early_stopping: int = 30, verbose: bool = True) -> Dict:
        """
        Full training loop with early stopping
        
        Returns:
            Dictionary with training history
        """
        history = {
            'train_losses': [],
            'val_losses': [],
            'train_accs': [],
            'val_accs': [],
            'best_epoch': 0,
            'best_val_loss': float('inf'),
            'best_val_acc': 0.0,
            'epochs_trained': 0
        }
        
        patience_counter = 0
        
        for epoch in range(epochs):
            # Training
            train_loss, train_acc = self.train_epoch(features, adj, labels, train_mask)
            
            # Validation
            val_loss, val_acc = self.validate(features, adj, labels, val_mask)
            
            # Record history
            history['train_losses'].append(train_loss)
            history['val_losses'].append(val_loss)
            history['train_accs'].append(train_acc)
            history['val_accs'].append(val_acc)
            
            # Check for improvement
            if val_acc > self.best_val_acc:
                self.best_val_acc = val_acc
                self.best_val_loss = val_loss
                self.best_model_state = deepcopy(self.model.state_dict())
                history['best_epoch'] = epoch
                history['best_val_loss'] = val_loss
                history['best_val_acc'] = val_acc
                patience_counter = 0
            else:
                patience_counter += 1
            
            if verbose and (epoch + 1) % 10 == 0:
                print(f"Epoch {epoch+1}/{epochs} - "
                      f"Train Loss: {train_loss:.4f}, Train Acc: {train_acc:.4f}, "
                      f"Val Loss: {val_loss:.4f}, Val Acc: {val_acc:.4f}")
            
            # Early stopping
            if patience_counter >= early_stopping:
                if verbose:
                    print(f"Early stopping at epoch {epoch+1}")
                break
        
        history['epochs_trained'] = epoch + 1
        
        # Load best model
        if self.best_model_state is not None:
            self.model.load_state_dict(self.best_model_state)
        
        return history
    
    @torch.no_grad()
    def evaluate(self, features: torch.Tensor, adj: torch.Tensor,
                 labels: torch.Tensor, test_mask: torch.Tensor) -> Tuple[float, float, np.ndarray, np.ndarray]:
        """
        Evaluate model on test set
        
        Returns:
            Tuple of (loss, accuracy, predictions, probabilities)
        """
        self.model.eval()
        
        features = features.to(self.device)
        adj = adj.to(self.device)
        labels = labels.to(self.device)
        test_mask = test_mask.to(self.device)
        
        output = self.model(features, adj)
        loss = self.criterion(output[test_mask], labels[test_mask])
        
        probabilities = torch.softmax(output[test_mask], dim=1)
        _, predictions = output[test_mask].max(dim=1)
        
        correct = (predictions == labels[test_mask]).sum().item()
        accuracy = correct / test_mask.sum().item()
        
        return loss.item(), accuracy, predictions.cpu().numpy(), probabilities.cpu().numpy()
    
    @torch.no_grad()
    def predict(self, features: torch.Tensor, adj: torch.Tensor) -> Tuple[np.ndarray, np.ndarray]:
        """
        Make predictions for all nodes
        
        Returns:
            Tuple of (predictions, probabilities)
        """
        self.model.eval()
        
        features = features.to(self.device)
        adj = adj.to(self.device)
        
        output = self.model(features, adj)
        probabilities = torch.softmax(output, dim=1)
        _, predictions = output.max(dim=1)
        
        return predictions.cpu().numpy(), probabilities.cpu().numpy()
    
    def save_model(self, path: str):
        """Save model state dict"""
        torch.save({
            'model_state_dict': self.model.state_dict(),
            'optimizer_state_dict': self.optimizer.state_dict(),
            'best_val_acc': self.best_val_acc,
            'best_val_loss': self.best_val_loss
        }, path)
    
    def load_model(self, path: str):
        """Load model state dict"""
        checkpoint = torch.load(path, map_location=self.device)
        self.model.load_state_dict(checkpoint['model_state_dict'])
        self.optimizer.load_state_dict(checkpoint['optimizer_state_dict'])
        self.best_val_acc = checkpoint.get('best_val_acc', 0.0)
        self.best_val_loss = checkpoint.get('best_val_loss', float('inf'))


class EnsembleTrainer:
    """
    Ensemble trainer that combines multiple GNN models
    """
    
    def __init__(self, models: List[nn.Module], learning_rate: float = 0.01):
        self.trainers = [Trainer(model, learning_rate) for model in models]
        self.models = models
    
    def train(self, features: torch.Tensor, adj: torch.Tensor,
              labels: torch.Tensor, train_mask: torch.Tensor,
              val_mask: torch.Tensor, epochs: int = 200,
              early_stopping: int = 30) -> List[Dict]:
        """Train all models in the ensemble"""
        histories = []
        for i, trainer in enumerate(self.trainers):
            print(f"\nTraining model {i+1}/{len(self.trainers)}")
            history = trainer.train(features, adj, labels, train_mask, val_mask,
                                   epochs, early_stopping)
            histories.append(history)
        return histories
    
    @torch.no_grad()
    def predict(self, features: torch.Tensor, adj: torch.Tensor) -> Tuple[np.ndarray, np.ndarray]:
        """
        Ensemble prediction using average voting
        """
        all_probs = []
        
        for trainer in self.trainers:
            _, probs = trainer.predict(features, adj)
            all_probs.append(probs)
        
        # Average probabilities
        avg_probs = np.mean(all_probs, axis=0)
        predictions = np.argmax(avg_probs, axis=1)
        
        return predictions, avg_probs
