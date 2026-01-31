import React, { useState, useEffect, useCallback } from 'react';
import { 
  TrendingUp, 
  AlertTriangle, 
  Shield, 
  Activity,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Zap,
  Globe,
  Clock,
  RefreshCw,
  Search,
  Download,
  Bell,
  Play,
  BarChart3
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import D3ForceGraph from '../components/D3ForceGraph';
import blockchainService, { WalletInfo } from '../services/blockchain';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar
} from 'recharts';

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

interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [walletInfo, setWalletInfo] = useState<WalletInfo | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRunningDetection, setIsRunningDetection] = useState(false);
  const [stats, setStats] = useState({
    totalNodes: 0,
    totalEdges: 0,
    highRiskNodes: 0,
    totalVolume: 0,
    avgRiskScore: 0
  });
  const [recentAlerts, setRecentAlerts] = useState<any[]>([]);

  const loadData = useCallback(async () => {
    try {
      const response = await fetch('/data.json');
      const data: GraphData = await response.json();
      setGraphData(data);
      
      const highRisk = data.nodes.filter(n => n.suspicion_score > 0.5).length;
      const totalValue = data.edges.reduce((sum, e) => sum + e.value, 0);
      const avgRisk = data.nodes.reduce((sum, n) => sum + n.suspicion_score, 0) / data.nodes.length;
      
      setStats({
        totalNodes: data.nodes.length,
        totalEdges: data.edges.length,
        highRiskNodes: highRisk,
        totalVolume: totalValue,
        avgRiskScore: avgRisk * 100
      });

      // Generate recent alerts
      const alerts = data.nodes
        .filter(n => n.suspicion_score > 0.6)
        .slice(0, 5)
        .map((n, i) => ({
          id: i,
          wallet: n.label.slice(0, 12) + '...',
          type: n.suspicion_score > 0.8 ? 'critical' : 'warning',
          message: n.suspicion_score > 0.8 ? 'Critical risk pattern detected' : 'Suspicious activity flagged',
          time: `${Math.floor(Math.random() * 60)}m ago`,
          score: (n.suspicion_score * 100).toFixed(0)
        }));
      setRecentAlerts(alerts);
      
      setLoading(false);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Error loading graph:', err);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    if (blockchainService.isConnected()) {
      const account = blockchainService.getAccount();
      if (account) {
        blockchainService.getWalletInfo(account).then(setWalletInfo);
      }
    }

    blockchainService.on('connect', setWalletInfo);
    blockchainService.on('disconnect', () => setWalletInfo(null));
  }, [loadData]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleRunDetection = async () => {
    setIsRunningDetection(true);
    // Simulate detection
    await new Promise(resolve => setTimeout(resolve, 2000));
    setIsRunningDetection(false);
    navigate('/detection');
  };

  const handleExportReport = () => {
    // Create a simple report
    const report = {
      generated: new Date().toISOString(),
      stats,
      highRiskWallets: graphData?.nodes.filter(n => n.suspicion_score > 0.5).length || 0,
      totalTransactions: stats.totalEdges
    };
    
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cryptoguard-report-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  // Mock activity data for chart
  const activityData = [
    { time: '00:00', transactions: 45, alerts: 2 },
    { time: '04:00', transactions: 32, alerts: 1 },
    { time: '08:00', transactions: 78, alerts: 5 },
    { time: '12:00', transactions: 156, alerts: 8 },
    { time: '16:00', transactions: 124, alerts: 6 },
    { time: '20:00', transactions: 89, alerts: 3 },
    { time: 'Now', transactions: 67, alerts: 2 },
  ];

  // Risk distribution data
  const riskDistribution = [
    { name: 'Low Risk', value: stats.totalNodes - stats.highRiskNodes - Math.floor(stats.totalNodes * 0.2), color: '#10b981' },
    { name: 'Medium Risk', value: Math.floor(stats.totalNodes * 0.2), color: '#f59e0b' },
    { name: 'High Risk', value: stats.highRiskNodes, color: '#ef4444' },
  ];

  // Weekly trend data
  const weeklyTrend = [
    { day: 'Mon', value: 65 },
    { day: 'Tue', value: 78 },
    { day: 'Wed', value: 92 },
    { day: 'Thu', value: 85 },
    { day: 'Fri', value: 110 },
    { day: 'Sat', value: 95 },
    { day: 'Sun', value: 88 },
  ];

  const handleNodeClick = (node: GraphNode) => {
    setSelectedNode(node);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Welcome Section */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-2">
            Welcome back
            {walletInfo && (
              <span className="text-primary-400">, {blockchainService.formatAddress(walletInfo.address, 4)}</span>
            )}
            <span className="animate-wiggle inline-block">👋</span>
          </h1>
          <p className="text-dark-400 mt-1">Here's what's happening with your AML monitoring today</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-dark-800/80 rounded-xl border border-dark-700/50 backdrop-blur-sm">
            <Clock className="w-4 h-4 text-dark-400" />
            <span className="text-sm text-dark-300">
              Last updated: {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-2.5 bg-dark-800/80 hover:bg-dark-700 rounded-xl border border-dark-700/50 text-dark-400 hover:text-white transition-all duration-300"
          >
            <RefreshCw className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 stagger-children">
        {/* Total Wallets */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-900 rounded-2xl border border-dark-700/50 p-6 hover:border-primary-500/30 transition-all duration-300 group card-hover">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-dark-400 text-sm font-medium">Total Wallets</p>
              <p className="text-3xl font-bold text-white mt-2">{stats.totalNodes.toLocaleString()}</p>
              <div className="flex items-center gap-1 mt-2">
                <ArrowUpRight className="w-4 h-4 text-risk-low" />
                <span className="text-risk-low text-sm font-medium">+12.5%</span>
                <span className="text-dark-500 text-xs">vs last week</span>
              </div>
            </div>
            <div className="p-3 bg-primary-500/10 rounded-xl group-hover:bg-primary-500/20 group-hover:scale-110 transition-all duration-300">
              <Wallet className="w-6 h-6 text-primary-400" />
            </div>
          </div>
        </div>

        {/* Transactions */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-900 rounded-2xl border border-dark-700/50 p-6 hover:border-cyan-500/30 transition-all duration-300 group card-hover">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-dark-400 text-sm font-medium">Total Transactions</p>
              <p className="text-3xl font-bold text-white mt-2">{stats.totalEdges.toLocaleString()}</p>
              <div className="flex items-center gap-1 mt-2">
                <ArrowUpRight className="w-4 h-4 text-risk-low" />
                <span className="text-risk-low text-sm font-medium">+8.2%</span>
                <span className="text-dark-500 text-xs">vs last week</span>
              </div>
            </div>
            <div className="p-3 bg-cyan-500/10 rounded-xl group-hover:bg-cyan-500/20 group-hover:scale-110 transition-all duration-300">
              <Activity className="w-6 h-6 text-cyan-400" />
            </div>
          </div>
        </div>

        {/* High Risk Alerts */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-900 rounded-2xl border border-risk-high/30 p-6 hover:border-risk-high/50 transition-all duration-300 group card-hover">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-dark-400 text-sm font-medium">High Risk Alerts</p>
              <p className="text-3xl font-bold text-risk-high mt-2">{stats.highRiskNodes}</p>
              <div className="flex items-center gap-1 mt-2">
                <ArrowDownRight className="w-4 h-4 text-risk-low" />
                <span className="text-risk-low text-sm font-medium">-3.1%</span>
                <span className="text-dark-500 text-xs">vs last week</span>
              </div>
            </div>
            <div className="p-3 bg-risk-high/10 rounded-xl group-hover:bg-risk-high/20 group-hover:scale-110 transition-all duration-300 relative">
              <AlertTriangle className="w-6 h-6 text-risk-high" />
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-risk-high rounded-full animate-ping"></span>
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-risk-high rounded-full"></span>
            </div>
          </div>
        </div>

        {/* Transaction Volume */}
        <div className="bg-gradient-to-br from-dark-800 to-dark-900 rounded-2xl border border-dark-700/50 p-6 hover:border-amber-500/30 transition-all duration-300 group card-hover">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-dark-400 text-sm font-medium">Total Volume</p>
              <p className="text-3xl font-bold text-white mt-2">
                ${(stats.totalVolume / 1000000).toFixed(2)}M
              </p>
              <div className="flex items-center gap-1 mt-2">
                <ArrowUpRight className="w-4 h-4 text-risk-low" />
                <span className="text-risk-low text-sm font-medium">+24.5%</span>
                <span className="text-dark-500 text-xs">vs last week</span>
              </div>
            </div>
            <div className="p-3 bg-amber-500/10 rounded-xl group-hover:bg-amber-500/20 group-hover:scale-110 transition-all duration-300">
              <TrendingUp className="w-6 h-6 text-amber-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Transaction Network - Takes 2 columns */}
        <div className="lg:col-span-2 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 overflow-hidden">
          <div className="p-4 border-b border-dark-700/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary-500/10 rounded-lg">
                <Globe className="w-5 h-5 text-primary-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">Transaction Network</h3>
                <p className="text-xs text-dark-500">Real-time visualization of wallet connections</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => navigate('/visualization')}
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-primary-400 hover:text-primary-300 hover:bg-primary-500/10 rounded-lg transition-all duration-200"
              >
                <Eye className="w-4 h-4" />
                Full View
              </button>
            </div>
          </div>
          <div className="h-[400px] relative">
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-10 h-10 spinner"></div>
              </div>
            ) : (
              <D3ForceGraph 
                data={graphData!} 
                width={800} 
                height={400}
                onNodeClick={handleNodeClick}
              />
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Risk Distribution */}
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-risk-high/10 rounded-lg">
                <Shield className="w-5 h-5 text-risk-high" />
              </div>
              <h3 className="text-lg font-semibold text-white">Risk Distribution</h3>
            </div>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={riskDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {riskDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 mt-4">
              {riskDistribution.map((item, index) => (
                <div key={index} className="flex items-center justify-between group cursor-pointer hover:bg-dark-700/50 rounded-lg p-2 -mx-2 transition-all duration-200">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full transition-transform duration-200 group-hover:scale-125" style={{ backgroundColor: item.color }}></div>
                    <span className="text-sm text-dark-400 group-hover:text-white transition-colors">{item.name}</span>
                  </div>
                  <span className="text-sm font-medium text-white">{item.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Selected Node Info or Weekly Trend */}
          {selectedNode ? (
            <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-primary-500/30 p-6 animate-scaleIn">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary-500/10 rounded-lg">
                    <Zap className="w-5 h-5 text-primary-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">Selected Wallet</h3>
                </div>
                <button 
                  onClick={() => setSelectedNode(null)}
                  className="text-dark-400 hover:text-white text-sm"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <span className="text-xs text-dark-500">Address</span>
                  <p className="text-white font-mono text-sm truncate">{selectedNode.label}</p>
                </div>
                <div className="flex justify-between">
                  <div>
                    <span className="text-xs text-dark-500">Risk Score</span>
                    <p className={`text-2xl font-bold ${
                      selectedNode.suspicion_score > 0.5 ? 'text-risk-high' :
                      selectedNode.suspicion_score > 0.3 ? 'text-risk-medium' : 'text-risk-low'
                    }`}>
                      {(selectedNode.suspicion_score * 100).toFixed(1)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-dark-500">Connections</span>
                    <p className="text-2xl font-bold text-white">{selectedNode.size.toFixed(0)}</p>
                  </div>
                </div>
                <div className="h-2 bg-dark-700 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      selectedNode.suspicion_score > 0.5 ? 'bg-gradient-to-r from-risk-high to-risk-critical' :
                      selectedNode.suspicion_score > 0.3 ? 'bg-gradient-to-r from-risk-medium to-risk-high' : 
                      'bg-gradient-to-r from-risk-low to-accent-cyan'
                    }`}
                    style={{ width: `${selectedNode.suspicion_score * 100}%` }}
                  />
                </div>
                <button 
                  onClick={() => navigate('/prediction')}
                  className="w-full py-3 mt-2 bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-medium rounded-xl transition-all duration-300 flex items-center justify-center gap-2 shadow-lg shadow-primary-500/20"
                >
                  <Search className="w-4 h-4" />
                  Analyze Wallet
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-cyan-500/10 rounded-lg">
                  <BarChart3 className="w-5 h-5 text-cyan-400" />
                </div>
                <h3 className="text-lg font-semibold text-white">Weekly Trend</h3>
              </div>
              <div className="h-32">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyTrend}>
                    <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-between mt-2 text-xs text-dark-500">
                {weeklyTrend.map((d, i) => (
                  <span key={i}>{d.day}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Activity Chart & Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Activity Chart */}
        <div className="lg:col-span-2 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-cyan-500/10 rounded-lg">
                <Activity className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">Network Activity</h3>
                <p className="text-xs text-dark-500">Transaction volume and alerts over time</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-primary-500 rounded-full"></div>
                <span className="text-xs text-dark-400">Transactions</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-risk-high rounded-full"></div>
                <span className="text-xs text-dark-400">Alerts</span>
              </div>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activityData}>
                <defs>
                  <linearGradient id="transactionGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="alertGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis dataKey="time" stroke="#6b7280" fontSize={12} />
                <YAxis stroke="#6b7280" fontSize={12} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#1f2937', 
                    border: '1px solid #374151',
                    borderRadius: '12px'
                  }}
                />
                <Area type="monotone" dataKey="transactions" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#transactionGradient)" />
                <Area type="monotone" dataKey="alerts" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#alertGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-risk-high/10 rounded-lg relative">
                <Bell className="w-5 h-5 text-risk-high" />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-risk-high text-[10px] font-bold text-white rounded-full flex items-center justify-center">
                  {recentAlerts.length}
                </span>
              </div>
              <h3 className="text-lg font-semibold text-white">Recent Alerts</h3>
            </div>
            <button 
              onClick={() => navigate('/detection')}
              className="text-xs text-primary-400 hover:text-primary-300"
            >
              View All
            </button>
          </div>
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {recentAlerts.map((alert, index) => (
              <div 
                key={index}
                className={`p-3 rounded-xl cursor-pointer transition-all duration-200 hover:scale-102 ${
                  alert.type === 'critical' ? 'bg-risk-high/10 border border-risk-high/30' : 'bg-risk-medium/10 border border-risk-medium/30'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className={`w-4 h-4 ${alert.type === 'critical' ? 'text-risk-high' : 'text-risk-medium'}`} />
                    <span className="text-sm font-medium text-white">{alert.wallet}</span>
                  </div>
                  <span className={`text-xs font-bold ${alert.type === 'critical' ? 'text-risk-high' : 'text-risk-medium'}`}>
                    {alert.score}%
                  </span>
                </div>
                <p className="text-xs text-dark-400 mt-1">{alert.message}</p>
                <p className="text-xs text-dark-500 mt-1">{alert.time}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <button 
          onClick={handleRunDetection}
          disabled={isRunningDetection}
          className="p-6 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 hover:border-primary-500/50 hover:bg-dark-700/50 transition-all duration-300 group text-left card-hover btn-press"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary-500/10 rounded-xl group-hover:bg-primary-500/20 group-hover:scale-110 transition-all duration-300">
              {isRunningDetection ? (
                <div className="w-6 h-6 spinner"></div>
              ) : (
                <Play className="w-6 h-6 text-primary-400" />
              )}
            </div>
            <div>
              <h4 className="text-white font-semibold">Run Detection</h4>
              <p className="text-dark-400 text-sm">Scan for suspicious patterns</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => navigate('/training')}
          className="p-6 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 hover:border-cyan-500/50 hover:bg-dark-700/50 transition-all duration-300 group text-left card-hover btn-press"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 bg-cyan-500/10 rounded-xl group-hover:bg-cyan-500/20 group-hover:scale-110 transition-all duration-300">
              <Zap className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h4 className="text-white font-semibold">Train Model</h4>
              <p className="text-dark-400 text-sm">Update ML models</p>
            </div>
          </div>
        </button>

        <button 
          onClick={handleExportReport}
          className="p-6 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 hover:border-amber-500/50 hover:bg-dark-700/50 transition-all duration-300 group text-left card-hover btn-press"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 bg-amber-500/10 rounded-xl group-hover:bg-amber-500/20 group-hover:scale-110 transition-all duration-300">
              <Download className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h4 className="text-white font-semibold">Export Report</h4>
              <p className="text-dark-400 text-sm">Download analysis report</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => navigate('/wallet')}
          className="p-6 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 hover:border-green-500/50 hover:bg-dark-700/50 transition-all duration-300 group text-left card-hover btn-press"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 bg-green-500/10 rounded-xl group-hover:bg-green-500/20 group-hover:scale-110 transition-all duration-300">
              <Wallet className="w-6 h-6 text-green-400" />
            </div>
            <div>
              <h4 className="text-white font-semibold">Manage Wallet</h4>
              <p className="text-dark-400 text-sm">Connect & send crypto</p>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};

export default Dashboard;
