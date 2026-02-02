import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  AlertTriangle,
  Activity,
  Network,
  Shield,
  ArrowRight,
  TrendingUp,
  Zap,
  Eye,
  Clock,
  DollarSign
} from 'lucide-react';
import D3ForceGraph from '../components/D3ForceGraph';

// Types
interface Transaction {
  tx_id: string;
  from: string;
  to: string;
  amount: number;
  timestamp: string;
  tx_type: 'normal' | 'fan_out' | 'layering' | 'fan_in';
  hop_number: number;
  chain_id: string;
  is_suspicious: boolean;
}

interface WalletScore {
  address: string;
  overall_score: number;
  fan_out_score: number;
  fan_in_score: number;
  suspicious_ratio: number;
  risk_level: 'HIGH' | 'MEDIUM' | 'LOW';
  risk_factors: string[];
  tx_count: number;
  in_active_chain: boolean;
}

interface Pattern {
  type: string;
  chain_id: string;
  stage: string;
  source: string;
  destination: string;
  amount: number;
  mule_count: number;
  tx_count: number;
  risk_score: number;
  status: string;
}

interface Alert {
  type: string;
  title: string;
  message: string;
  chain_id: string;
  timestamp: string;
}

interface SimulationStats {
  total_transactions: number;
  normal_transactions: number;
  suspicious_transactions: number;
  active_chains: number;
  completed_chains: number;
  total_laundered: number;
}

interface GraphNode {
  id: string;
  label: string;
  color: string;
  size: number;
  suspicion_score: number;
}

interface GraphEdge {
  from: string;
  to: string;
  value: number;
  label: string;
  transactions: number;
}

const API_BASE = 'http://localhost:5000/api';

const LiveSimulation: React.FC = () => {
  // State
  const [isRunning, setIsRunning] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [walletScores, setWalletScores] = useState<WalletScore[]>([]);
  const [patterns, setPatterns] = useState<Pattern[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [stats, setStats] = useState<SimulationStats>({
    total_transactions: 0,
    normal_transactions: 0,
    suspicious_transactions: 0,
    active_chains: 0,
    completed_chains: 0,
    total_laundered: 0
  });
  const [graphData, setGraphData] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [showAlertBanner, setShowAlertBanner] = useState(false);
  const [latestAlert, setLatestAlert] = useState<Alert | null>(null);
  
  const lastTxIdRef = useRef<string | null>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const transactionListRef = useRef<HTMLDivElement>(null);

  // Fetch simulation status
  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/status`);
      const data = await response.json();
      setIsRunning(data.running);
      setStats(data.stats);
    } catch (error) {
      console.error('Error fetching status:', error);
    }
  }, []);

  // Fetch live transactions
  const fetchTransactions = useCallback(async () => {
    try {
      const url = lastTxIdRef.current 
        ? `${API_BASE}/simulation/transactions?limit=50&since=${lastTxIdRef.current}`
        : `${API_BASE}/simulation/transactions?limit=50`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.transactions.length > 0) {
        setTransactions(prev => {
          const combined = [...prev, ...data.transactions];
          return combined.slice(-100); // Keep last 100
        });
        lastTxIdRef.current = data.transactions[data.transactions.length - 1].tx_id;
        
        // Auto-scroll transaction list
        if (transactionListRef.current) {
          transactionListRef.current.scrollTop = transactionListRef.current.scrollHeight;
        }
      }
    } catch (error) {
      console.error('Error fetching transactions:', error);
    }
  }, []);

  // Fetch wallet scores
  const fetchWalletScores = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/wallet-scores?limit=20&min_score=20`);
      const data = await response.json();
      setWalletScores(data.wallets);
    } catch (error) {
      console.error('Error fetching wallet scores:', error);
    }
  }, []);

  // Fetch patterns
  const fetchPatterns = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/patterns`);
      const data = await response.json();
      setPatterns(data.patterns);
    } catch (error) {
      console.error('Error fetching patterns:', error);
    }
  }, []);

  // Fetch alerts
  const fetchAlerts = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/alerts`);
      const data = await response.json();
      
      if (data.alerts.length > 0 && data.alerts.length !== alerts.length) {
        setAlerts(data.alerts);
        setLatestAlert(data.alerts[0]);
        setShowAlertBanner(true);
        
        // Auto-hide banner after 5 seconds
        setTimeout(() => setShowAlertBanner(false), 5000);
      }
    } catch (error) {
      console.error('Error fetching alerts:', error);
    }
  }, [alerts.length]);

  // Fetch graph data
  const fetchGraphData = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/graph`);
      const data = await response.json();
      
      // Transform to D3ForceGraph format
      const nodes = data.nodes.map((n: any) => ({
        id: n.id,
        label: n.label,
        color: n.risk_level === 'high' ? '#ff4d4f' : 
               n.risk_level === 'medium' ? '#faad14' : '#52c41a',
        size: Math.max(5, Math.min(20, n.tx_count * 2)),
        suspicion_score: n.risk_score
      }));
      
      const edges = data.edges.map((e: any) => ({
        from: e.source,
        to: e.target,
        value: e.amount,
        label: `${e.amount.toFixed(4)} BTC`,
        transactions: 1
      }));
      
      setGraphData({ nodes, edges });
    } catch (error) {
      console.error('Error fetching graph:', error);
    }
  }, []);

  // Start simulation
  const startSimulation = async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          reset: true,
          min_interval: 1.0,
          max_interval: 2.0,
          laundering_probability: 0.35
        })
      });
      const data = await response.json();
      
      if (data.success) {
        setIsRunning(true);
        setTransactions([]);
        lastTxIdRef.current = null;
      }
    } catch (error) {
      console.error('Error starting simulation:', error);
    }
  };

  // Stop simulation
  const stopSimulation = async () => {
    try {
      const response = await fetch(`${API_BASE}/simulation/stop`, {
        method: 'POST'
      });
      const data = await response.json();
      
      if (data.success) {
        setIsRunning(false);
      }
    } catch (error) {
      console.error('Error stopping simulation:', error);
    }
  };

  // Reset simulation
  const resetSimulation = async () => {
    try {
      await fetch(`${API_BASE}/simulation/reset`, { method: 'POST' });
      setTransactions([]);
      setWalletScores([]);
      setPatterns([]);
      setAlerts([]);
      setGraphData(null);
      setStats({
        total_transactions: 0,
        normal_transactions: 0,
        suspicious_transactions: 0,
        active_chains: 0,
        completed_chains: 0,
        total_laundered: 0
      });
      lastTxIdRef.current = null;
    } catch (error) {
      console.error('Error resetting simulation:', error);
    }
  };

  // Polling effect
  useEffect(() => {
    fetchStatus();
    
    if (isRunning) {
      pollIntervalRef.current = setInterval(() => {
        fetchTransactions();
        fetchWalletScores();
        fetchPatterns();
        fetchAlerts();
        fetchGraphData();
        fetchStatus();
      }, 1000);
    }
    
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [isRunning, fetchStatus, fetchTransactions, fetchWalletScores, fetchPatterns, fetchAlerts, fetchGraphData]);

  // Initial fetch
  useEffect(() => {
    fetchStatus();
    fetchGraphData();
  }, [fetchStatus, fetchGraphData]);

  const getTxTypeColor = (type: string) => {
    switch (type) {
      case 'fan_out': return 'text-red-400 bg-red-500/20';
      case 'layering': return 'text-orange-400 bg-orange-500/20';
      case 'fan_in': return 'text-purple-400 bg-purple-500/20';
      default: return 'text-green-400 bg-green-500/20';
    }
  };

  const getTxTypeBadge = (type: string) => {
    switch (type) {
      case 'fan_out': return '🔴 FAN-OUT';
      case 'layering': return '🟠 LAYER';
      case 'fan_in': return '🟣 FAN-IN';
      default: return '🟢 NORMAL';
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Alert Banner */}
      {showAlertBanner && latestAlert && (
        <div className="fixed top-4 right-4 z-50 animate-slideIn">
          <div className="bg-gradient-to-r from-red-600 to-orange-600 text-white px-6 py-4 rounded-xl shadow-2xl border border-red-400/50 max-w-md">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 flex-shrink-0 animate-pulse" />
              <div>
                <h4 className="font-bold text-lg">{latestAlert.title}</h4>
                <p className="text-sm text-red-100 mt-1">{latestAlert.message}</p>
              </div>
              <button 
                onClick={() => setShowAlertBanner(false)}
                className="text-white/70 hover:text-white ml-2"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-red-500/20 to-orange-500/20 rounded-xl">
              <Activity className="w-6 h-6 text-red-400" />
            </div>
            Live AML Monitoring
          </h1>
          <p className="text-dark-400 mt-1">Real-time money laundering detection simulation</p>
        </div>
        
        <div className="flex items-center gap-3">
          {/* Status Indicator */}
          <div className={`flex items-center gap-2 px-4 py-2 rounded-xl ${
            isRunning 
              ? 'bg-green-500/20 border border-green-500/50' 
              : 'bg-dark-700 border border-dark-600'
          }`}>
            <div className={`w-3 h-3 rounded-full ${
              isRunning ? 'bg-green-500 animate-pulse' : 'bg-dark-500'
            }`} />
            <span className={isRunning ? 'text-green-400' : 'text-dark-400'}>
              {isRunning ? 'MONITORING ACTIVE' : 'MONITORING STOPPED'}
            </span>
          </div>
          
          {/* Controls */}
          <button
            onClick={isRunning ? stopSimulation : startSimulation}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
              isRunning
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white shadow-lg shadow-green-500/25'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-5 h-5" />
                Stop Monitoring
              </>
            ) : (
              <>
                <Play className="w-5 h-5" />
                Start Live Monitoring
              </>
            )}
          </button>
          
          <button
            onClick={resetSimulation}
            className="p-3 bg-dark-700 hover:bg-dark-600 rounded-xl text-dark-300 hover:text-white transition-all"
            title="Reset Simulation"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-dark-700/50 p-4">
          <div className="flex items-center gap-2 text-dark-400 text-sm mb-1">
            <Activity className="w-4 h-4" />
            Total Transactions
          </div>
          <p className="text-2xl font-bold text-white">{stats.total_transactions}</p>
        </div>
        
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-green-500/30 p-4">
          <div className="flex items-center gap-2 text-green-400 text-sm mb-1">
            <Shield className="w-4 h-4" />
            Normal
          </div>
          <p className="text-2xl font-bold text-green-400">{stats.normal_transactions}</p>
        </div>
        
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-red-500/30 p-4">
          <div className="flex items-center gap-2 text-red-400 text-sm mb-1">
            <AlertTriangle className="w-4 h-4" />
            Suspicious
          </div>
          <p className="text-2xl font-bold text-red-400">{stats.suspicious_transactions}</p>
        </div>
        
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-orange-500/30 p-4">
          <div className="flex items-center gap-2 text-orange-400 text-sm mb-1">
            <Zap className="w-4 h-4" />
            Active Chains
          </div>
          <p className="text-2xl font-bold text-orange-400">{stats.active_chains}</p>
        </div>
        
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-purple-500/30 p-4">
          <div className="flex items-center gap-2 text-purple-400 text-sm mb-1">
            <Network className="w-4 h-4" />
            Completed
          </div>
          <p className="text-2xl font-bold text-purple-400">{stats.completed_chains}</p>
        </div>
        
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-yellow-500/30 p-4">
          <div className="flex items-center gap-2 text-yellow-400 text-sm mb-1">
            <DollarSign className="w-4 h-4" />
            Total Laundered
          </div>
          <p className="text-2xl font-bold text-yellow-400">{stats.total_laundered.toFixed(4)} BTC</p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Live Graph */}
        <div className="lg:col-span-2 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 overflow-hidden">
          <div className="p-4 border-b border-dark-700 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Network className="w-5 h-5 text-cyan-400" />
              <h2 className="text-lg font-semibold text-white">Live Transaction Network</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-dark-400">
                {graphData ? `${graphData.nodes.length} wallets • ${graphData.edges.length} transactions` : 'Waiting for data...'}
              </span>
            </div>
          </div>
          
          <div className="h-[450px] relative">
            {graphData && graphData.nodes.length > 0 ? (
              <D3ForceGraph 
                data={graphData} 
                width={700} 
                height={450}
                onNodeClick={(node) => setSelectedNode(node)}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <Network className="w-16 h-16 text-dark-600 mx-auto mb-4" />
                  <p className="text-dark-400">
                    {isRunning ? 'Building transaction graph...' : 'Start monitoring to see live transactions'}
                  </p>
                </div>
              </div>
            )}
          </div>
          
          {/* Legend */}
          <div className="p-3 border-t border-dark-700 flex items-center justify-center gap-6">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span className="text-xs text-dark-400">Low Risk</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <span className="text-xs text-dark-400">Medium Risk</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span className="text-xs text-dark-400">High Risk</span>
            </div>
            <div className="flex items-center gap-2">
              <ArrowRight className="w-4 h-4 text-cyan-500" />
              <span className="text-xs text-dark-400">Transaction Flow</span>
            </div>
          </div>
        </div>

        {/* Live Transactions Feed */}
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 overflow-hidden">
          <div className="p-4 border-b border-dark-700 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-green-400" />
              <h2 className="text-lg font-semibold text-white">Live Transactions</h2>
            </div>
            <div className="flex items-center gap-1">
              {isRunning && (
                <span className="flex items-center gap-1 text-xs text-green-400">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                  LIVE
                </span>
              )}
            </div>
          </div>
          
          <div 
            ref={transactionListRef}
            className="h-[450px] overflow-y-auto p-2 space-y-2"
          >
            {transactions.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <p className="text-dark-500 text-sm">Waiting for transactions...</p>
              </div>
            ) : (
              transactions.slice(-50).map((tx, idx) => (
                <div 
                  key={tx.tx_id}
                  className={`p-3 rounded-lg border transition-all duration-300 ${
                    tx.is_suspicious 
                      ? 'bg-red-500/10 border-red-500/30 animate-fadeIn' 
                      : 'bg-dark-700/50 border-dark-600/50'
                  }`}
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-xs px-2 py-0.5 rounded ${getTxTypeColor(tx.tx_type)}`}>
                      {getTxTypeBadge(tx.tx_type)}
                    </span>
                    <span className="text-xs text-dark-500">
                      {new Date(tx.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-dark-400 font-mono truncate max-w-[80px]">
                      {tx.from.slice(0, 8)}...
                    </span>
                    <ArrowRight className="w-3 h-3 text-cyan-500 flex-shrink-0" />
                    <span className="text-dark-400 font-mono truncate max-w-[80px]">
                      {tx.to.slice(0, 8)}...
                    </span>
                  </div>
                  
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-sm font-semibold text-white">
                      {tx.amount.toFixed(6)} BTC
                    </span>
                    {tx.chain_id && (
                      <span className="text-xs text-orange-400">
                        Chain: {tx.chain_id}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid - Patterns & Wallet Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Detected Patterns */}
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 overflow-hidden">
          <div className="p-4 border-b border-dark-700 flex items-center gap-2">
            <Eye className="w-5 h-5 text-orange-400" />
            <h2 className="text-lg font-semibold text-white">Detected Laundering Patterns</h2>
          </div>
          
          <div className="p-4 space-y-3 max-h-[300px] overflow-y-auto">
            {patterns.length === 0 ? (
              <p className="text-dark-500 text-center py-8">No patterns detected yet</p>
            ) : (
              patterns.map((pattern, idx) => (
                <div 
                  key={`${pattern.chain_id}-${idx}`}
                  className={`p-4 rounded-xl border ${
                    pattern.status === 'in_progress' 
                      ? 'bg-gradient-to-r from-red-500/10 to-orange-500/10 border-red-500/30 animate-pulse' 
                      : 'bg-dark-700/50 border-dark-600'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded text-xs font-bold ${
                        pattern.status === 'in_progress' 
                          ? 'bg-red-500 text-white' 
                          : 'bg-purple-500/30 text-purple-400'
                      }`}>
                        {pattern.status === 'in_progress' ? '🔴 ACTIVE' : '✓ COMPLETE'}
                      </span>
                      <span className="text-sm text-dark-400">
                        Chain: {pattern.chain_id}
                      </span>
                    </div>
                    <span className="text-lg font-bold text-white">
                      {pattern.amount.toFixed(4)} BTC
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 text-sm mb-2">
                    <span className="text-dark-400">Source:</span>
                    <span className="text-red-400 font-mono">{pattern.source}</span>
                    <ArrowRight className="w-4 h-4 text-dark-500" />
                    <span className="text-dark-400">Dest:</span>
                    <span className="text-purple-400 font-mono">{pattern.destination}</span>
                  </div>
                  
                  <div className="flex items-center gap-4 text-xs text-dark-400">
                    <span>Stage: <span className="text-white">{pattern.stage}</span></span>
                    <span>Mules: <span className="text-orange-400">{pattern.mule_count}</span></span>
                    <span>Txs: <span className="text-cyan-400">{pattern.tx_count}</span></span>
                    <span>Risk: <span className="text-red-400">{pattern.risk_score}%</span></span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* High Risk Wallets */}
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 overflow-hidden">
          <div className="p-4 border-b border-dark-700 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-red-400" />
            <h2 className="text-lg font-semibold text-white">High Risk Wallets</h2>
          </div>
          
          <div className="p-4 space-y-2 max-h-[300px] overflow-y-auto">
            {walletScores.length === 0 ? (
              <p className="text-dark-500 text-center py-8">No high-risk wallets identified</p>
            ) : (
              walletScores.map((wallet, idx) => (
                <div 
                  key={wallet.address}
                  className={`p-3 rounded-xl border ${
                    wallet.risk_level === 'HIGH' 
                      ? 'bg-red-500/10 border-red-500/30' 
                      : wallet.risk_level === 'MEDIUM'
                        ? 'bg-yellow-500/10 border-yellow-500/30'
                        : 'bg-dark-700/50 border-dark-600'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-sm text-white truncate max-w-[200px]">
                      {wallet.address.slice(0, 12)}...{wallet.address.slice(-6)}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      wallet.risk_level === 'HIGH' 
                        ? 'bg-red-500 text-white' 
                        : wallet.risk_level === 'MEDIUM'
                          ? 'bg-yellow-500 text-black'
                          : 'bg-green-500 text-white'
                    }`}>
                      {wallet.overall_score.toFixed(0)}%
                    </span>
                  </div>
                  
                  <div className="h-2 bg-dark-600 rounded-full overflow-hidden mb-2">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${
                        wallet.risk_level === 'HIGH' 
                          ? 'bg-gradient-to-r from-red-500 to-orange-500' 
                          : wallet.risk_level === 'MEDIUM'
                            ? 'bg-gradient-to-r from-yellow-500 to-orange-400'
                            : 'bg-gradient-to-r from-green-500 to-cyan-500'
                      }`}
                      style={{ width: `${wallet.overall_score}%` }}
                    />
                  </div>
                  
                  <div className="flex flex-wrap gap-1">
                    {wallet.risk_factors.slice(0, 3).map((factor, fIdx) => (
                      <span 
                        key={fIdx}
                        className="text-xs px-2 py-0.5 rounded bg-dark-600 text-dark-300"
                      >
                        {factor}
                      </span>
                    ))}
                    {wallet.in_active_chain && (
                      <span className="text-xs px-2 py-0.5 rounded bg-red-500/30 text-red-400 animate-pulse">
                        🔴 In Active Chain
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Alerts History */}
      {alerts.length > 0 && (
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-red-500/30 overflow-hidden">
          <div className="p-4 border-b border-dark-700 flex items-center gap-2 bg-red-500/10">
            <AlertTriangle className="w-5 h-5 text-red-400" />
            <h2 className="text-lg font-semibold text-white">Active Alerts</h2>
            <span className="ml-auto px-2 py-1 rounded bg-red-500 text-white text-xs font-bold">
              {alerts.length}
            </span>
          </div>
          
          <div className="p-4 space-y-2">
            {alerts.map((alert, idx) => (
              <div 
                key={idx}
                className="flex items-start gap-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20"
              >
                <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-semibold text-red-400">{alert.title}</h4>
                  <p className="text-sm text-dark-300 mt-1">{alert.message}</p>
                  <div className="flex items-center gap-2 mt-2 text-xs text-dark-500">
                    <Clock className="w-3 h-3" />
                    {new Date(alert.timestamp).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default LiveSimulation;
