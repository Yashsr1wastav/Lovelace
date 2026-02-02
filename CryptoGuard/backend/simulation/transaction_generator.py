"""
CryptoGuard - Live Transaction Generator
Simulates realistic smurfing/layering money laundering patterns
"""

import random
import string
import time
import threading
from datetime import datetime
from dataclasses import dataclass, field
from typing import List, Dict, Set, Optional, Callable
from collections import defaultdict
import uuid


def generate_wallet_address() -> str:
    """Generate a realistic-looking crypto wallet address"""
    prefix = random.choice(['0x', '1', '3', 'bc1'])
    if prefix == '0x':
        # Ethereum-style
        return prefix + ''.join(random.choices('0123456789abcdef', k=40))
    elif prefix == 'bc1':
        # Bitcoin bech32
        return prefix + ''.join(random.choices('023456789acdefghjklmnpqrstuvwxyz', k=38))
    else:
        # Bitcoin legacy
        return prefix + ''.join(random.choices('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', k=33))


@dataclass
class SimulatedTransaction:
    """Represents a single simulated transaction"""
    tx_id: str
    from_wallet: str
    to_wallet: str
    amount: float
    timestamp: datetime
    tx_type: str  # 'normal', 'fan_out', 'layering', 'fan_in'
    hop_number: int = 0
    chain_id: str = ""  # Links transactions in the same laundering chain
    is_suspicious: bool = False
    
    def to_dict(self) -> dict:
        return {
            'tx_id': self.tx_id,
            'from': self.from_wallet,
            'to': self.to_wallet,
            'amount': round(self.amount, 8),
            'timestamp': self.timestamp.isoformat(),
            'tx_type': self.tx_type,
            'hop_number': self.hop_number,
            'chain_id': self.chain_id,
            'is_suspicious': self.is_suspicious
        }


@dataclass 
class LaunderingChain:
    """Tracks a complete money laundering chain"""
    chain_id: str
    source_wallet: str
    destination_wallet: str
    total_amount: float
    current_stage: str  # 'fan_out', 'layering', 'fan_in', 'complete'
    mule_wallets: List[str] = field(default_factory=list)
    transactions: List[str] = field(default_factory=list)
    created_at: datetime = field(default_factory=datetime.now)
    

class TransactionSimulator:
    """
    Simulates realistic blockchain transactions including money laundering patterns.
    
    Smurfing Pattern:
    1. Fan-out: Source wallet splits large amount into many small transactions
    2. Layering: Intermediate wallets pass funds through multiple hops
    3. Fan-in: Multiple wallets converge funds to destination
    """
    
    def __init__(self, 
                 transaction_interval: tuple = (1.0, 2.0),
                 laundering_probability: float = 0.3,
                 peeling_rate: float = 0.02,
                 max_fan_out: int = 8,
                 max_layers: int = 4):
        
        self.transaction_interval = transaction_interval
        self.laundering_probability = laundering_probability
        self.peeling_rate = peeling_rate  # Amount lost per hop (fees/peeling)
        self.max_fan_out = max_fan_out
        self.max_layers = max_layers
        
        # State
        self.running = False
        self.thread: Optional[threading.Thread] = None
        self.transactions: List[SimulatedTransaction] = []
        self.pending_laundering_ops: List[dict] = []  # Scheduled laundering operations
        self.active_chains: Dict[str, LaunderingChain] = {}
        self.completed_chains: List[LaunderingChain] = []
        
        # Wallet tracking
        self.known_wallets: Set[str] = set()
        self.wallet_balances: Dict[str, float] = defaultdict(float)
        self.wallet_activity: Dict[str, List[str]] = defaultdict(list)  # tx_ids
        
        # Callbacks
        self.on_transaction: Optional[Callable[[SimulatedTransaction], None]] = None
        self.on_alert: Optional[Callable[[str, dict], None]] = None
        
        # Stats
        self.stats = {
            'total_transactions': 0,
            'normal_transactions': 0,
            'suspicious_transactions': 0,
            'active_chains': 0,
            'completed_chains': 0,
            'total_laundered': 0.0
        }
        
        # Pre-generate some "legitimate" wallets
        self._init_legitimate_wallets()
    
    def _init_legitimate_wallets(self, count: int = 50):
        """Create a pool of legitimate-looking wallets"""
        for _ in range(count):
            wallet = generate_wallet_address()
            self.known_wallets.add(wallet)
            self.wallet_balances[wallet] = random.uniform(0.1, 100.0)
    
    def _generate_tx_id(self) -> str:
        """Generate unique transaction ID"""
        return '0x' + ''.join(random.choices('0123456789abcdef', k=64))
    
    def _select_random_wallet(self, exclude: Set[str] = None) -> str:
        """Select a random wallet from known pool"""
        exclude = exclude or set()
        available = self.known_wallets - exclude
        if available:
            return random.choice(list(available))
        return generate_wallet_address()
    
    def _create_transaction(self, from_wallet: str, to_wallet: str, 
                           amount: float, tx_type: str,
                           hop_number: int = 0, chain_id: str = "") -> SimulatedTransaction:
        """Create a new transaction"""
        tx = SimulatedTransaction(
            tx_id=self._generate_tx_id(),
            from_wallet=from_wallet,
            to_wallet=to_wallet,
            amount=amount,
            timestamp=datetime.now(),
            tx_type=tx_type,
            hop_number=hop_number,
            chain_id=chain_id,
            is_suspicious=(tx_type != 'normal')
        )
        
        self.transactions.append(tx)
        self.wallet_activity[from_wallet].append(tx.tx_id)
        self.wallet_activity[to_wallet].append(tx.tx_id)
        self.known_wallets.add(from_wallet)
        self.known_wallets.add(to_wallet)
        
        # Update stats
        self.stats['total_transactions'] += 1
        if tx.is_suspicious:
            self.stats['suspicious_transactions'] += 1
        else:
            self.stats['normal_transactions'] += 1
        
        # Trigger callback
        if self.on_transaction:
            self.on_transaction(tx)
        
        return tx
    
    def _generate_normal_transaction(self):
        """Generate a normal (non-laundering) transaction"""
        from_wallet = self._select_random_wallet()
        to_wallet = self._select_random_wallet(exclude={from_wallet})
        amount = random.uniform(0.001, 5.0)
        
        return self._create_transaction(from_wallet, to_wallet, amount, 'normal')
    
    def _start_laundering_chain(self) -> LaunderingChain:
        """Initiate a new money laundering chain"""
        chain_id = str(uuid.uuid4())[:8]
        source = generate_wallet_address()  # New "dirty" wallet
        destination = generate_wallet_address()  # Final destination
        total_amount = random.uniform(10.0, 100.0)  # Large amount to launder
        
        # Generate mule wallets
        num_mules = random.randint(3, self.max_fan_out)
        mules = [generate_wallet_address() for _ in range(num_mules)]
        
        chain = LaunderingChain(
            chain_id=chain_id,
            source_wallet=source,
            destination_wallet=destination,
            total_amount=total_amount,
            current_stage='fan_out',
            mule_wallets=mules
        )
        
        self.active_chains[chain_id] = chain
        self.stats['active_chains'] = len(self.active_chains)
        
        # Schedule fan-out transactions
        amounts = self._split_amount(total_amount, num_mules)
        for i, (mule, amount) in enumerate(zip(mules, amounts)):
            delay = random.uniform(0.5, 2.0) * (i + 1)
            self.pending_laundering_ops.append({
                'execute_at': time.time() + delay,
                'type': 'fan_out',
                'chain_id': chain_id,
                'from': source,
                'to': mule,
                'amount': amount,
                'hop': 1
            })
        
        # Trigger alert
        if self.on_alert:
            self.on_alert('CHAIN_STARTED', {
                'chain_id': chain_id,
                'source': source[:16] + '...',
                'total_amount': round(total_amount, 4),
                'num_mules': num_mules
            })
        
        return chain
    
    def _split_amount(self, total: float, parts: int) -> List[float]:
        """Split amount into random parts (smurfing)"""
        # Add some variance to avoid detection
        weights = [random.uniform(0.5, 1.5) for _ in range(parts)]
        total_weight = sum(weights)
        amounts = [(w / total_weight) * total for w in weights]
        
        # Apply peeling (small reduction per split)
        amounts = [a * (1 - self.peeling_rate * random.uniform(0.5, 1.5)) for a in amounts]
        return amounts
    
    def _process_fan_out(self, op: dict):
        """Process fan-out stage transaction"""
        chain = self.active_chains.get(op['chain_id'])
        if not chain:
            return
        
        tx = self._create_transaction(
            from_wallet=op['from'],
            to_wallet=op['to'],
            amount=op['amount'],
            tx_type='fan_out',
            hop_number=op['hop'],
            chain_id=op['chain_id']
        )
        chain.transactions.append(tx.tx_id)
        
        # Schedule layering for this mule
        num_layers = random.randint(1, self.max_layers)
        current_wallet = op['to']
        current_amount = op['amount']
        
        for layer in range(num_layers):
            next_wallet = generate_wallet_address()
            delay = random.uniform(1.0, 3.0) * (layer + 1)
            layer_amount = current_amount * (1 - self.peeling_rate)
            
            self.pending_laundering_ops.append({
                'execute_at': time.time() + delay + random.uniform(2, 5),
                'type': 'layering',
                'chain_id': op['chain_id'],
                'from': current_wallet,
                'to': next_wallet,
                'amount': layer_amount,
                'hop': op['hop'] + layer + 1,
                'is_final': (layer == num_layers - 1)
            })
            
            current_wallet = next_wallet
            current_amount = layer_amount
        
        # Check if all fan-out ops are done
        fan_out_ops = [o for o in self.pending_laundering_ops 
                       if o['chain_id'] == op['chain_id'] and o['type'] == 'fan_out']
        if not fan_out_ops:
            chain.current_stage = 'layering'
    
    def _process_layering(self, op: dict):
        """Process layering stage transaction"""
        chain = self.active_chains.get(op['chain_id'])
        if not chain:
            return
        
        tx = self._create_transaction(
            from_wallet=op['from'],
            to_wallet=op['to'],
            amount=op['amount'],
            tx_type='layering',
            hop_number=op['hop'],
            chain_id=op['chain_id']
        )
        chain.transactions.append(tx.tx_id)
        
        # If this is the final layer for this path, schedule fan-in
        if op.get('is_final'):
            delay = random.uniform(2.0, 5.0)
            self.pending_laundering_ops.append({
                'execute_at': time.time() + delay,
                'type': 'fan_in',
                'chain_id': op['chain_id'],
                'from': op['to'],
                'to': chain.destination_wallet,
                'amount': op['amount'] * (1 - self.peeling_rate),
                'hop': op['hop'] + 1
            })
        
        # Check if all layering ops are done
        layering_ops = [o for o in self.pending_laundering_ops 
                        if o['chain_id'] == op['chain_id'] and o['type'] == 'layering']
        if not layering_ops:
            chain.current_stage = 'fan_in'
    
    def _process_fan_in(self, op: dict):
        """Process fan-in stage transaction"""
        chain = self.active_chains.get(op['chain_id'])
        if not chain:
            return
        
        tx = self._create_transaction(
            from_wallet=op['from'],
            to_wallet=op['to'],
            amount=op['amount'],
            tx_type='fan_in',
            hop_number=op['hop'],
            chain_id=op['chain_id']
        )
        chain.transactions.append(tx.tx_id)
        
        # Check if all fan-in ops are done for this chain
        fan_in_ops = [o for o in self.pending_laundering_ops 
                      if o['chain_id'] == op['chain_id'] and o['type'] == 'fan_in']
        
        if not fan_in_ops:
            # Chain complete!
            chain.current_stage = 'complete'
            self.completed_chains.append(chain)
            del self.active_chains[op['chain_id']]
            
            self.stats['completed_chains'] += 1
            self.stats['active_chains'] = len(self.active_chains)
            self.stats['total_laundered'] += chain.total_amount
            
            # Trigger alert
            if self.on_alert:
                self.on_alert('CHAIN_COMPLETE', {
                    'chain_id': op['chain_id'],
                    'source': chain.source_wallet[:16] + '...',
                    'destination': chain.destination_wallet[:16] + '...',
                    'total_amount': round(chain.total_amount, 4),
                    'num_transactions': len(chain.transactions)
                })
    
    def _process_pending_operations(self):
        """Process any pending laundering operations that are due"""
        current_time = time.time()
        due_ops = [op for op in self.pending_laundering_ops if op['execute_at'] <= current_time]
        
        for op in due_ops:
            self.pending_laundering_ops.remove(op)
            
            if op['type'] == 'fan_out':
                self._process_fan_out(op)
            elif op['type'] == 'layering':
                self._process_layering(op)
            elif op['type'] == 'fan_in':
                self._process_fan_in(op)
    
    def _simulation_loop(self):
        """Main simulation loop"""
        while self.running:
            # Process pending laundering operations
            self._process_pending_operations()
            
            # Decide whether to generate a normal tx or start laundering
            if random.random() < self.laundering_probability and len(self.active_chains) < 3:
                self._start_laundering_chain()
            else:
                self._generate_normal_transaction()
            
            # Random delay between transactions
            delay = random.uniform(*self.transaction_interval)
            time.sleep(delay)
    
    def start(self):
        """Start the transaction simulation"""
        if self.running:
            return
        
        self.running = True
        self.thread = threading.Thread(target=self._simulation_loop, daemon=True)
        self.thread.start()
    
    def stop(self):
        """Stop the transaction simulation"""
        self.running = False
        if self.thread:
            self.thread.join(timeout=2.0)
            self.thread = None
    
    def reset(self):
        """Reset the simulation state"""
        self.stop()
        self.transactions.clear()
        self.pending_laundering_ops.clear()
        self.active_chains.clear()
        self.completed_chains.clear()
        self.wallet_activity.clear()
        self.known_wallets.clear()
        self.stats = {
            'total_transactions': 0,
            'normal_transactions': 0,
            'suspicious_transactions': 0,
            'active_chains': 0,
            'completed_chains': 0,
            'total_laundered': 0.0
        }
        self._init_legitimate_wallets()
    
    def get_recent_transactions(self, limit: int = 50) -> List[dict]:
        """Get recent transactions"""
        return [tx.to_dict() for tx in self.transactions[-limit:]]
    
    def get_graph_data(self) -> dict:
        """Get current graph data for visualization"""
        nodes = {}
        edges = []
        
        for tx in self.transactions:
            # Add nodes
            for wallet in [tx.from_wallet, tx.to_wallet]:
                if wallet not in nodes:
                    activity = self.wallet_activity.get(wallet, [])
                    suspicious_count = sum(1 for tx_id in activity 
                                          for t in self.transactions 
                                          if t.tx_id == tx_id and t.is_suspicious)
                    
                    risk_score = min(1.0, suspicious_count / max(1, len(activity)))
                    
                    nodes[wallet] = {
                        'id': wallet,
                        'label': wallet[:8] + '...' + wallet[-4:],
                        'risk_score': risk_score,
                        'risk_level': 'high' if risk_score > 0.6 else ('medium' if risk_score > 0.3 else 'low'),
                        'tx_count': len(activity)
                    }
            
            # Add edge
            edges.append({
                'source': tx.from_wallet,
                'target': tx.to_wallet,
                'amount': tx.amount,
                'tx_type': tx.tx_type,
                'chain_id': tx.chain_id,
                'is_suspicious': tx.is_suspicious
            })
        
        return {
            'nodes': list(nodes.values()),
            'edges': edges
        }
    
    def get_wallet_risk_scores(self) -> List[dict]:
        """Calculate and return wallet risk scores"""
        wallet_scores = []
        
        # Calculate metrics for each wallet
        for wallet in self.known_wallets:
            activity = self.wallet_activity.get(wallet, [])
            if not activity:
                continue
            
            # Get transactions for this wallet
            wallet_txs = [tx for tx in self.transactions 
                         if tx.from_wallet == wallet or tx.to_wallet == wallet]
            
            # Calculate metrics
            outgoing = [tx for tx in wallet_txs if tx.from_wallet == wallet]
            incoming = [tx for tx in wallet_txs if tx.to_wallet == wallet]
            
            fan_out_score = min(100, len(set(tx.to_wallet for tx in outgoing)) * 15)
            fan_in_score = min(100, len(set(tx.from_wallet for tx in incoming)) * 15)
            
            suspicious_txs = [tx for tx in wallet_txs if tx.is_suspicious]
            suspicious_ratio = len(suspicious_txs) / max(1, len(wallet_txs))
            
            # Check if part of active chain
            in_active_chain = any(wallet in [chain.source_wallet, chain.destination_wallet] + chain.mule_wallets 
                                  for chain in self.active_chains.values())
            
            # Calculate overall score
            overall_score = (
                fan_out_score * 0.25 +
                fan_in_score * 0.25 +
                suspicious_ratio * 100 * 0.3 +
                (50 if in_active_chain else 0) * 0.2
            )
            
            risk_factors = []
            if fan_out_score > 50:
                risk_factors.append('High fan-out activity')
            if fan_in_score > 50:
                risk_factors.append('High fan-in activity')
            if suspicious_ratio > 0.5:
                risk_factors.append('Many suspicious transactions')
            if in_active_chain:
                risk_factors.append('Part of active laundering chain')
            
            wallet_scores.append({
                'address': wallet,
                'overall_score': round(overall_score, 2),
                'fan_out_score': round(fan_out_score, 2),
                'fan_in_score': round(fan_in_score, 2),
                'suspicious_ratio': round(suspicious_ratio * 100, 2),
                'risk_level': 'HIGH' if overall_score >= 60 else ('MEDIUM' if overall_score >= 30 else 'LOW'),
                'risk_factors': risk_factors,
                'tx_count': len(wallet_txs),
                'in_active_chain': in_active_chain
            })
        
        # Sort by risk score
        wallet_scores.sort(key=lambda x: x['overall_score'], reverse=True)
        return wallet_scores
    
    def get_detected_patterns(self) -> List[dict]:
        """Get detected laundering patterns"""
        patterns = []
        
        # Active chains
        for chain in self.active_chains.values():
            patterns.append({
                'type': 'ACTIVE_SMURFING',
                'chain_id': chain.chain_id,
                'stage': chain.current_stage,
                'source': chain.source_wallet[:16] + '...',
                'destination': chain.destination_wallet[:16] + '...',
                'amount': round(chain.total_amount, 4),
                'mule_count': len(chain.mule_wallets),
                'tx_count': len(chain.transactions),
                'risk_score': 85,
                'status': 'in_progress'
            })
        
        # Completed chains
        for chain in self.completed_chains[-10:]:  # Last 10
            patterns.append({
                'type': 'COMPLETED_SMURFING',
                'chain_id': chain.chain_id,
                'stage': 'complete',
                'source': chain.source_wallet[:16] + '...',
                'destination': chain.destination_wallet[:16] + '...',
                'amount': round(chain.total_amount, 4),
                'mule_count': len(chain.mule_wallets),
                'tx_count': len(chain.transactions),
                'risk_score': 95,
                'status': 'complete'
            })
        
        return patterns
    
    def get_alerts(self) -> List[dict]:
        """Get current alerts"""
        alerts = []
        
        for chain in self.active_chains.values():
            alerts.append({
                'type': 'warning',
                'title': '⚠️ Potential Smurfing Network Detected',
                'message': f'Active laundering chain {chain.chain_id} detected. '
                          f'Stage: {chain.current_stage}. Amount: {chain.total_amount:.4f} BTC',
                'chain_id': chain.chain_id,
                'timestamp': chain.created_at.isoformat()
            })
        
        return alerts
