import React, { useState, useEffect, useCallback } from 'react';
import { 
  Network, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  Download, 
  Filter,
  RefreshCw,
  Eye,
  EyeOff,
  Layers,
  Settings2,
  Search
} from 'lucide-react';
import D3ForceGraph from '../components/D3ForceGraph';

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

const Visualization: React.FC = () => {
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showEdges, setShowEdges] = useState(true);
  const [filterRisk, setFilterRisk] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [zoomLevel, setZoomLevel] = useState(1);
  const [showSettings, setShowSettings] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch('/data.json');
      const data: GraphData = await response.json();
      setGraphData(data);
      setLoading(false);
    } catch (err) {
      console.error('Error loading graph:', err);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleNodeClick = (node: GraphNode) => {
    setSelectedNode(node);
  };

  const handleExport = () => {
    if (!graphData) return;
    const blob = new Blob([JSON.stringify(graphData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `network-graph-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const filteredData = graphData ? {
    nodes: graphData.nodes.filter(node => {
      // Filter by risk
      if (filterRisk !== 'all') {
        if (filterRisk === 'high' && node.suspicion_score < 0.6) return false;
        if (filterRisk === 'medium' && (node.suspicion_score < 0.3 || node.suspicion_score >= 0.6)) return false;
        if (filterRisk === 'low' && node.suspicion_score >= 0.3) return false;
      }
      // Filter by search
      if (searchQuery && !node.label.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      return true;
    }),
    edges: graphData.edges.filter(edge => {
      const nodes = graphData.nodes.filter(node => {
        if (filterRisk !== 'all') {
          if (filterRisk === 'high' && node.suspicion_score < 0.6) return false;
          if (filterRisk === 'medium' && (node.suspicion_score < 0.3 || node.suspicion_score >= 0.6)) return false;
          if (filterRisk === 'low' && node.suspicion_score >= 0.3) return false;
        }
        if (searchQuery && !node.label.toLowerCase().includes(searchQuery.toLowerCase())) {
          return false;
        }
        return true;
      });
      const nodeIds = new Set(nodes.map(n => n.id));
      return nodeIds.has(edge.from) && nodeIds.has(edge.to);
    })
  } : null;

  const stats = graphData ? {
    totalNodes: graphData.nodes.length,
    totalEdges: graphData.edges.length,
    highRisk: graphData.nodes.filter(n => n.suspicion_score >= 0.6).length,
    mediumRisk: graphData.nodes.filter(n => n.suspicion_score >= 0.3 && n.suspicion_score < 0.6).length,
    lowRisk: graphData.nodes.filter(n => n.suspicion_score < 0.3).length
  } : null;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="p-2 bg-cyan-500/10 rounded-xl">
              <Network className="w-6 h-6 text-cyan-400" />
            </div>
            Network Visualization
          </h1>
          <p className="text-dark-400 mt-1">Interactive force-directed graph of transaction relationships</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-dark-800 hover:bg-dark-700 rounded-xl border border-dark-700 text-white transition-all duration-200"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2.5 bg-dark-800 hover:bg-dark-700 rounded-xl border border-dark-700 text-white transition-all duration-200"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-2.5 bg-dark-800 hover:bg-dark-700 rounded-xl border border-dark-700 text-white transition-all duration-200"
          >
            <Maximize2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-[300px]">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-dark-500" />
            <input
              type="text"
              placeholder="Search nodes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-dark-900 border border-dark-700 rounded-xl pl-10 pr-4 py-2.5 text-white placeholder-dark-500 focus:outline-none focus:border-primary-500 transition-all duration-200"
            />
          </div>

          {/* Risk Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-dark-400" />
            <select
              value={filterRisk}
              onChange={(e) => setFilterRisk(e.target.value as any)}
              className="bg-dark-900 border border-dark-700 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-primary-500 transition-all duration-200"
            >
              <option value="all">All Risk Levels</option>
              <option value="high">High Risk Only</option>
              <option value="medium">Medium Risk Only</option>
              <option value="low">Low Risk Only</option>
            </select>
          </div>

          {/* View Toggles */}
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => setShowLabels(!showLabels)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-200 ${
                showLabels ? 'bg-primary-500/20 text-primary-400' : 'bg-dark-700 text-dark-400 hover:text-white'
              }`}
            >
              {showLabels ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              Labels
            </button>
            <button
              onClick={() => setShowEdges(!showEdges)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-200 ${
                showEdges ? 'bg-cyan-500/20 text-cyan-400' : 'bg-dark-700 text-dark-400 hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4" />
              Edges
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`p-2 rounded-lg transition-all duration-200 ${
                showSettings ? 'bg-primary-500/20 text-primary-400' : 'text-dark-400 hover:text-white hover:bg-dark-700'
              }`}
            >
              <Settings2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <div className="mt-4 pt-4 border-t border-dark-700 animate-fadeIn">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm text-dark-400 mb-2">Zoom Level</label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setZoomLevel(Math.max(0.5, zoomLevel - 0.25))}
                    className="p-2 bg-dark-700 rounded-lg text-white hover:bg-dark-600 transition-colors"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-white font-medium w-12 text-center">{(zoomLevel * 100).toFixed(0)}%</span>
                  <button
                    onClick={() => setZoomLevel(Math.min(3, zoomLevel + 0.25))}
                    className="p-2 bg-dark-700 rounded-lg text-white hover:bg-dark-600 transition-colors"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-dark-700/50 p-4">
            <p className="text-dark-400 text-sm">Total Nodes</p>
            <p className="text-2xl font-bold text-white">{stats.totalNodes}</p>
          </div>
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-dark-700/50 p-4">
            <p className="text-dark-400 text-sm">Total Edges</p>
            <p className="text-2xl font-bold text-white">{stats.totalEdges}</p>
          </div>
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-risk-high/30 p-4">
            <p className="text-dark-400 text-sm">High Risk</p>
            <p className="text-2xl font-bold text-risk-high">{stats.highRisk}</p>
          </div>
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-risk-medium/30 p-4">
            <p className="text-dark-400 text-sm">Medium Risk</p>
            <p className="text-2xl font-bold text-risk-medium">{stats.mediumRisk}</p>
          </div>
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-xl border border-risk-low/30 p-4">
            <p className="text-dark-400 text-sm">Low Risk</p>
            <p className="text-2xl font-bold text-risk-low">{stats.lowRisk}</p>
          </div>
        </div>
      )}

      {/* Main Graph Area */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Graph */}
        <div className="lg:col-span-3 bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 overflow-hidden">
          <div className="h-[600px] relative">
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <div className="w-12 h-12 border-4 border-dark-700 border-t-primary-500 rounded-full animate-spin mb-4"></div>
                  <p className="text-dark-400">Loading network...</p>
                </div>
              </div>
            ) : filteredData && filteredData.nodes.length > 0 ? (
              <D3ForceGraph 
                data={filteredData} 
                width={900} 
                height={600}
                onNodeClick={handleNodeClick}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <Network className="w-16 h-16 text-dark-600 mx-auto mb-4" />
                  <p className="text-dark-400">No nodes match your filters</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Node Details Panel */}
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
          <h3 className="text-lg font-semibold text-white mb-4">Node Details</h3>
          {selectedNode ? (
            <div className="space-y-4 animate-fadeIn">
              <div>
                <span className="text-xs text-dark-500">Address</span>
                <p className="text-white font-mono text-sm break-all">{selectedNode.label}</p>
              </div>
              <div>
                <span className="text-xs text-dark-500">Node ID</span>
                <p className="text-dark-300 text-sm">{selectedNode.id}</p>
              </div>
              <div>
                <span className="text-xs text-dark-500">Risk Score</span>
                <div className="mt-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-2xl font-bold ${
                      selectedNode.suspicion_score >= 0.6 ? 'text-risk-high' :
                      selectedNode.suspicion_score >= 0.3 ? 'text-risk-medium' : 'text-risk-low'
                    }`}>
                      {(selectedNode.suspicion_score * 100).toFixed(1)}%
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                      selectedNode.suspicion_score >= 0.6 ? 'bg-risk-high/20 text-risk-high' :
                      selectedNode.suspicion_score >= 0.3 ? 'bg-risk-medium/20 text-risk-medium' : 'bg-risk-low/20 text-risk-low'
                    }`}>
                      {selectedNode.suspicion_score >= 0.6 ? 'HIGH' :
                       selectedNode.suspicion_score >= 0.3 ? 'MEDIUM' : 'LOW'}
                    </span>
                  </div>
                  <div className="h-2 bg-dark-700 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${
                        selectedNode.suspicion_score >= 0.6 ? 'bg-gradient-to-r from-risk-high to-risk-critical' :
                        selectedNode.suspicion_score >= 0.3 ? 'bg-gradient-to-r from-risk-medium to-risk-high' : 
                        'bg-gradient-to-r from-risk-low to-accent-cyan'
                      }`}
                      style={{ width: `${selectedNode.suspicion_score * 100}%` }}
                    />
                  </div>
                </div>
              </div>
              <div>
                <span className="text-xs text-dark-500">Connections</span>
                <p className="text-white text-lg font-semibold">{selectedNode.size.toFixed(0)}</p>
              </div>
              <div 
                className="w-full h-4 rounded"
                style={{ backgroundColor: selectedNode.color }}
              >
                <span className="sr-only">Node color</span>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <Network className="w-12 h-12 text-dark-600 mx-auto mb-3" />
              <p className="text-dark-500 text-sm">Click on a node to view details</p>
            </div>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-4">
        <div className="flex flex-wrap items-center justify-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full bg-risk-low"></div>
            <span className="text-sm text-dark-400">Low Risk (&lt;30%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full bg-risk-medium"></div>
            <span className="text-sm text-dark-400">Medium Risk (30-60%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full bg-risk-high"></div>
            <span className="text-sm text-dark-400">High Risk (&gt;60%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-0.5 bg-gradient-to-r from-primary-500 to-cyan-500"></div>
            <span className="text-sm text-dark-400">Transaction Flow</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Visualization;
