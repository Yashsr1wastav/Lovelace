import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Filter, 
  Play, 
  Loader2, 
  Eye, 
  CheckCircle, 
  Network,
  Download,
  Flag,
  Copy,
  RefreshCw,
  Zap,
  Shield,
  ArrowRight,
  ChevronDown,
  Settings2,
  FileText
} from 'lucide-react';
import * as d3 from 'd3';

interface Node {
  id: string;
  label: string;
  color: string;
  size: number;
  suspicion_score: number;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

interface Edge {
  from: string;
  to: string;
  value: number;
  label: string;
  transactions: number;
}

interface DetectedPattern {
  id: string;
  type: 'fan_out' | 'fan_in' | 'layering' | 'peeling' | 'cyclic';
  name: string;
  nodes: string[];
  edges: Edge[];
  riskScore: number;
  totalValue: number;
  description: string;
  flagged?: boolean;
}

const Detection: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [graphData, setGraphData] = useState<{ nodes: Node[]; edges: Edge[] } | null>(null);
  const [patterns, setPatterns] = useState<DetectedPattern[]>([]);
  const [selectedPattern, setSelectedPattern] = useState<DetectedPattern | null>(null);
  const [detectionRan, setDetectionRan] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [showSettings, setShowSettings] = useState(false);
  const graphRef = useRef<SVGSVGElement>(null);

  // Detection parameters
  const [params, setParams] = useState({
    fan_out_threshold: 5,
    fan_in_threshold: 5,
    min_value: 1000,
    risk_threshold: 0.3
  });

  // Load graph data
  useEffect(() => {
    fetch('/data.json')
      .then(response => response.json())
      .then(data => setGraphData(data))
      .catch(err => console.error('Error loading graph data:', err));
  }, []);

  // Detect patterns from graph data
  const runDetection = async () => {
    if (!graphData) return;
    
    setLoading(true);
    setPatterns([]);
    setSelectedPattern(null);
    
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 1500));

    const detectedPatterns: DetectedPattern[] = [];
    
    // Build adjacency maps
    const outgoing = new Map<string, Edge[]>();
    const incoming = new Map<string, Edge[]>();
    
    graphData.edges.forEach(edge => {
      if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
      if (!incoming.has(edge.to)) incoming.set(edge.to, []);
      outgoing.get(edge.from)!.push(edge);
      incoming.get(edge.to)!.push(edge);
    });

    // Detect Fan-Out patterns (one source to many destinations)
    outgoing.forEach((edges, nodeId) => {
      if (edges.length >= params.fan_out_threshold) {
        const node = graphData.nodes.find(n => n.id === nodeId);
        const totalValue = edges.reduce((sum, e) => sum + e.value, 0);
        
        detectedPatterns.push({
          id: `fan_out_${nodeId.slice(0, 10)}`,
          type: 'fan_out',
          name: `Fan-Out from ${nodeId.slice(0, 12)}...`,
          nodes: [nodeId, ...edges.map(e => e.to)],
          edges: edges,
          riskScore: Math.min(95, (node?.suspicion_score || 0.5) * 100 + edges.length * 5),
          totalValue,
          description: `Single wallet distributing funds to ${edges.length} destinations totaling $${totalValue.toLocaleString()}`,
          flagged: false
        });
      }
    });

    // Detect Fan-In patterns (many sources to one destination)
    incoming.forEach((edges, nodeId) => {
      if (edges.length >= params.fan_in_threshold) {
        const node = graphData.nodes.find(n => n.id === nodeId);
        const totalValue = edges.reduce((sum, e) => sum + e.value, 0);
        
        detectedPatterns.push({
          id: `fan_in_${nodeId.slice(0, 10)}`,
          type: 'fan_in',
          name: `Fan-In to ${nodeId.slice(0, 12)}...`,
          nodes: [nodeId, ...edges.map(e => e.from)],
          edges: edges,
          riskScore: Math.min(95, (node?.suspicion_score || 0.5) * 100 + edges.length * 5),
          totalValue,
          description: `${edges.length} wallets consolidating funds to single destination totaling $${totalValue.toLocaleString()}`,
          flagged: false
        });
      }
    });

    // Detect Layering patterns (chains of transactions)
    const highRiskNodes = graphData.nodes.filter(n => n.suspicion_score > params.risk_threshold);
    highRiskNodes.forEach(node => {
      const nodeOutgoing = outgoing.get(node.id) || [];
      nodeOutgoing.forEach(edge => {
        const secondLevel = outgoing.get(edge.to) || [];
        if (secondLevel.length > 0) {
          const chainValue = edge.value + secondLevel.reduce((s, e) => s + e.value, 0);
          detectedPatterns.push({
            id: `layer_${node.id.slice(0, 8)}_${edge.to.slice(0, 8)}`,
            type: 'layering',
            name: `Layering from ${node.id.slice(0, 12)}...`,
            nodes: [node.id, edge.to, ...secondLevel.map(e => e.to)],
            edges: [edge, ...secondLevel],
            riskScore: Math.min(98, node.suspicion_score * 100 + 20),
            totalValue: chainValue,
            description: `Multi-hop transaction chain indicating potential money laundering`,
            flagged: false
          });
        }
      });
    });

    // Detect Peeling Chain patterns (decreasing amounts)
    const peelingCandidates = graphData.nodes.filter(n => {
      const out = outgoing.get(n.id) || [];
      return out.length > 2;
    });
    
    peelingCandidates.forEach(node => {
      const edges = outgoing.get(node.id) || [];
      const sorted = [...edges].sort((a, b) => b.value - a.value);
      if (sorted.length >= 3) {
        const isPeeling = sorted.slice(0, -1).every((e, i) => 
          i === sorted.length - 2 || e.value >= sorted[i + 1].value * 0.7
        );
        if (isPeeling) {
          detectedPatterns.push({
            id: `peel_${node.id.slice(0, 10)}`,
            type: 'peeling',
            name: `Peeling Chain from ${node.id.slice(0, 12)}...`,
            nodes: [node.id, ...sorted.map(e => e.to)],
            edges: sorted,
            riskScore: 75,
            totalValue: sorted.reduce((s, e) => s + e.value, 0),
            description: `Sequential withdrawals with decreasing amounts - classic peeling chain pattern`,
            flagged: false
          });
        }
      }
    });

    // Sort by risk score
    detectedPatterns.sort((a, b) => b.riskScore - a.riskScore);
    
    setPatterns(detectedPatterns);
    setDetectionRan(true);
    setLoading(false);
  };

  // Handle flag pattern
  const handleFlagPattern = (patternId: string) => {
    setPatterns(prev => prev.map(p => 
      p.id === patternId ? { ...p, flagged: !p.flagged } : p
    ));
    if (selectedPattern?.id === patternId) {
      setSelectedPattern(prev => prev ? { ...prev, flagged: !prev.flagged } : null);
    }
  };

  // Copy pattern ID
  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Export patterns
  const handleExport = (format: 'json' | 'csv') => {
    let content: string;
    let filename: string;
    let type: string;

    if (format === 'json') {
      content = JSON.stringify({
        exportedAt: new Date().toISOString(),
        totalPatterns: patterns.length,
        flaggedPatterns: patterns.filter(p => p.flagged).length,
        patterns: patterns.map(p => ({
          id: p.id,
          type: p.type,
          name: p.name,
          riskScore: p.riskScore,
          totalValue: p.totalValue,
          nodeCount: p.nodes.length,
          edgeCount: p.edges.length,
          flagged: p.flagged,
          description: p.description
        }))
      }, null, 2);
      filename = `patterns-export-${new Date().toISOString().split('T')[0]}.json`;
      type = 'application/json';
    } else {
      const headers = ['ID', 'Type', 'Name', 'Risk Score', 'Total Value', 'Nodes', 'Edges', 'Flagged'];
      const rows = patterns.map(p => [
        p.id,
        p.type,
        p.name.replace(/,/g, ';'),
        p.riskScore.toFixed(1),
        p.totalValue.toString(),
        p.nodes.length.toString(),
        p.edges.length.toString(),
        p.flagged ? 'Yes' : 'No'
      ]);
      content = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      filename = `patterns-export-${new Date().toISOString().split('T')[0]}.csv`;
      type = 'text/csv';
    }

    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setShowExportMenu(false);
  };

  // Navigate to full investigation
  const handleFullInvestigation = () => {
    if (selectedPattern) {
      navigate('/prediction', { state: { patternData: selectedPattern } });
    }
  };

  // Render pattern visualization
  useEffect(() => {
    if (!selectedPattern || !graphRef.current || !graphData) return;

    const svg = d3.select(graphRef.current);
    svg.selectAll('*').remove();

    const width = graphRef.current.clientWidth;
    const height = 400;

    const patternNodes = graphData.nodes
      .filter(n => selectedPattern.nodes.includes(n.id))
      .map(n => ({ ...n }));
    
    const nodeMap = new Map(patternNodes.map(n => [n.id, n]));
    
    const patternEdgesConverted = selectedPattern.edges
      .filter(e => nodeMap.has(e.from) && nodeMap.has(e.to))
      .map(e => ({
        ...e,
        source: e.from,
        target: e.to
      }));

    const simulation = d3.forceSimulation(patternNodes as any)
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2));

    if (patternEdgesConverted.length > 0) {
      simulation.force('link', d3.forceLink(patternEdgesConverted as any)
        .id((d: any) => d.id)
        .distance(100));
    }

    // Add gradient
    const defs = svg.append('defs');
    
    const gradient = defs.append('linearGradient')
      .attr('id', 'linkGradient')
      .attr('gradientUnits', 'userSpaceOnUse');
    gradient.append('stop').attr('offset', '0%').attr('stop-color', '#6366f1');
    gradient.append('stop').attr('offset', '100%').attr('stop-color', '#22d3ee');

    defs.append('marker')
      .attr('id', 'arrowhead')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 20)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('path')
      .attr('d', 'M 0,-5 L 10 ,0 L 0,5')
      .attr('fill', '#6366f1');

    const g = svg.append('g');

    const links = g.selectAll('line')
      .data(patternEdgesConverted)
      .enter()
      .append('line')
      .attr('stroke', 'url(#linkGradient)')
      .attr('stroke-width', 2.5)
      .attr('stroke-opacity', 0.8)
      .attr('marker-end', 'url(#arrowhead)');

    const edgeLabels = g.selectAll('text.edge-label')
      .data(patternEdgesConverted)
      .enter()
      .append('text')
      .attr('class', 'edge-label')
      .attr('fill', '#a5b4fc')
      .attr('font-size', '10px')
      .attr('text-anchor', 'middle')
      .text(d => d.label);

    const nodes = g.selectAll('circle')
      .data(patternNodes)
      .enter()
      .append('circle')
      .attr('r', d => d.size + 5)
      .attr('fill', d => d.color)
      .attr('stroke', '#fff')
      .attr('stroke-width', 2)
      .style('cursor', 'pointer')
      .style('filter', 'drop-shadow(0 0 6px rgba(99, 102, 241, 0.5))')
      .call(d3.drag<any, any>()
        .on('start', (event, d: any) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d: any) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d: any) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }) as any);

    const labels = g.selectAll('text.node-label')
      .data(patternNodes)
      .enter()
      .append('text')
      .attr('class', 'node-label')
      .attr('fill', '#fff')
      .attr('font-size', '11px')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.size + 20)
      .text(d => d.label);

    const nodeById = new Map(patternNodes.map(n => [n.id, n]));

    simulation.on('tick', () => {
      links
        .attr('x1', (d: any) => (d.source?.x !== undefined ? d.source.x : nodeById.get(d.from)?.x) || 0)
        .attr('y1', (d: any) => (d.source?.y !== undefined ? d.source.y : nodeById.get(d.from)?.y) || 0)
        .attr('x2', (d: any) => (d.target?.x !== undefined ? d.target.x : nodeById.get(d.to)?.x) || 0)
        .attr('y2', (d: any) => (d.target?.y !== undefined ? d.target.y : nodeById.get(d.to)?.y) || 0);

      edgeLabels
        .attr('x', (d: any) => {
          const sx = d.source?.x !== undefined ? d.source.x : nodeById.get(d.from)?.x || 0;
          const tx = d.target?.x !== undefined ? d.target.x : nodeById.get(d.to)?.x || 0;
          return (sx + tx) / 2;
        })
        .attr('y', (d: any) => {
          const sy = d.source?.y !== undefined ? d.source.y : nodeById.get(d.from)?.y || 0;
          const ty = d.target?.y !== undefined ? d.target.y : nodeById.get(d.to)?.y || 0;
          return (sy + ty) / 2 - 5;
        });

      nodes
        .attr('cx', (d: any) => d.x)
        .attr('cy', (d: any) => d.y);

      labels
        .attr('x', (d: any) => d.x)
        .attr('y', (d: any) => d.y);
    });

    svg.call(d3.zoom<any, any>()
      .extent([[0, 0], [width, height]])
      .scaleExtent([0.5, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      }) as any);

    return () => {
      simulation.stop();
    };
  }, [selectedPattern, graphData]);

  const patternTypes = [
    { id: 'fan_out', label: 'Fan-Out', color: '#faad14', icon: '→•••', description: 'One source, many destinations' },
    { id: 'fan_in', label: 'Fan-In', color: '#1890ff', icon: '•••→', description: 'Many sources, one destination' },
    { id: 'layering', label: 'Layering', color: '#ff4d4f', icon: '→→→', description: 'Multi-hop transaction chains' },
    { id: 'peeling', label: 'Peeling', color: '#52c41a', icon: '↘↘↘', description: 'Decreasing withdrawals' },
    { id: 'cyclic', label: 'Cyclic', color: '#722ed1', icon: '↻', description: 'Circular fund movements' },
  ];

  const getPatternCounts = () => {
    const counts: Record<string, number> = {};
    patternTypes.forEach(t => counts[t.id] = 0);
    patterns.forEach(p => {
      if (counts[p.type] !== undefined) counts[p.type]++;
    });
    return counts;
  };

  const patternCounts = getPatternCounts();

  const filteredPatterns = filterType === 'all' 
    ? patterns 
    : filterType === 'flagged'
    ? patterns.filter(p => p.flagged)
    : patterns.filter(p => p.type === filterType);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="p-2 bg-primary-500/10 rounded-xl">
              <Network className="w-6 h-6 text-primary-400" />
            </div>
            Pattern Detection
          </h1>
          <p className="text-dark-400 mt-1">Detect smurfing, layering, and suspicious transaction patterns in the network</p>
        </div>
        <div className="flex items-center gap-3">
          {patterns.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-2 px-4 py-2.5 bg-dark-800 hover:bg-dark-700 rounded-xl border border-dark-700 text-white transition-all duration-200"
              >
                <Download className="w-4 h-4" />
                Export
                <ChevronDown className={`w-4 h-4 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
              </button>
              {showExportMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
                  <div className="absolute right-0 mt-2 w-48 bg-dark-800 rounded-xl border border-dark-700 shadow-2xl z-50 overflow-hidden animate-slideDown">
                    <button
                      onClick={() => handleExport('json')}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left text-white hover:bg-dark-700 transition-colors"
                    >
                      <FileText className="w-4 h-4 text-primary-400" />
                      Export as JSON
                    </button>
                    <button
                      onClick={() => handleExport('csv')}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left text-white hover:bg-dark-700 transition-colors"
                    >
                      <FileText className="w-4 h-4 text-green-400" />
                      Export as CSV
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Detection Controls */}
      <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6 hover:border-dark-600/50 transition-all duration-300">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <Filter className="w-5 h-5 text-primary-400" />
            Detection Parameters
          </h3>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`p-2 rounded-lg transition-all duration-200 ${showSettings ? 'bg-primary-500/20 text-primary-400' : 'text-dark-400 hover:text-white hover:bg-dark-700'}`}
          >
            <Settings2 className="w-5 h-5" />
          </button>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 transition-all duration-300 ${showSettings ? 'opacity-100 max-h-96' : 'opacity-60 max-h-24 overflow-hidden'}`}>
          <div className="space-y-2">
            <label className="block text-sm text-dark-400">Fan-Out Threshold</label>
            <input
              type="number"
              value={params.fan_out_threshold}
              onChange={(e) => setParams({ ...params, fan_out_threshold: parseInt(e.target.value) || 5 })}
              className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
              min={2}
              max={20}
            />
            <span className="text-xs text-dark-500">Min outgoing edges</span>
          </div>
          <div className="space-y-2">
            <label className="block text-sm text-dark-400">Fan-In Threshold</label>
            <input
              type="number"
              value={params.fan_in_threshold}
              onChange={(e) => setParams({ ...params, fan_in_threshold: parseInt(e.target.value) || 5 })}
              className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
              min={2}
              max={20}
            />
            <span className="text-xs text-dark-500">Min incoming edges</span>
          </div>
          <div className="space-y-2">
            <label className="block text-sm text-dark-400">Min Transaction Value ($)</label>
            <input
              type="number"
              value={params.min_value}
              onChange={(e) => setParams({ ...params, min_value: parseInt(e.target.value) || 1000 })}
              className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
              min={0}
              step={1000}
            />
            <span className="text-xs text-dark-500">Filter by value</span>
          </div>
          <div className="space-y-2">
            <label className="block text-sm text-dark-400">Risk Threshold</label>
            <input
              type="number"
              value={params.risk_threshold}
              onChange={(e) => setParams({ ...params, risk_threshold: parseFloat(e.target.value) || 0.3 })}
              className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
              min={0}
              max={1}
              step={0.1}
            />
            <span className="text-xs text-dark-500">0.0 - 1.0 suspicion threshold</span>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-4">
          <button
            onClick={runDetection}
            disabled={loading || !graphData}
            className="bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 disabled:from-dark-700 disabled:to-dark-700 disabled:cursor-not-allowed text-white px-6 py-3 rounded-xl font-medium flex items-center gap-2 transition-all duration-300 shadow-lg shadow-primary-500/20 btn-press"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Play className="w-5 h-5" />
            )}
            {loading ? 'Scanning Network...' : 'Run Detection'}
          </button>
          
          <button
            onClick={() => {
              setParams({ fan_out_threshold: 5, fan_in_threshold: 5, min_value: 1000, risk_threshold: 0.3 });
            }}
            className="px-4 py-3 rounded-xl text-dark-400 hover:text-white hover:bg-dark-700 transition-all duration-200 flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Reset Defaults
          </button>
          
          {detectionRan && (
            <div className="flex items-center gap-2 ml-auto animate-fadeIn">
              <CheckCircle className="w-5 h-5 text-risk-low" />
              <span className="text-dark-400">
                Found <span className="text-white font-semibold">{patterns.length}</span> suspicious patterns
                {patterns.filter(p => p.flagged).length > 0 && (
                  <span className="text-risk-high ml-2">({patterns.filter(p => p.flagged).length} flagged)</span>
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Pattern Type Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 stagger-children">
        {patternTypes.map((type) => (
          <button
            key={type.id}
            onClick={() => setFilterType(filterType === type.id ? 'all' : type.id)}
            className={`bg-dark-800/80 backdrop-blur-sm rounded-2xl border p-4 transition-all duration-300 text-left card-hover ${
              filterType === type.id ? 'border-primary-500 ring-2 ring-primary-500/20' : 'border-dark-700/50 hover:border-dark-600'
            }`}
            style={{ borderLeftColor: type.color, borderLeftWidth: '4px' }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">{type.icon}</span>
              <span
                className="text-2xl font-bold transition-transform duration-200"
                style={{ color: type.color }}
              >
                {patternCounts[type.id]}
              </span>
            </div>
            <h4 className="font-semibold text-white text-sm">{type.label}</h4>
            <p className="text-xs text-dark-500 mt-1">{type.description}</p>
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      {patterns.length > 0 && (
        <div className="flex items-center gap-3 animate-fadeIn">
          <span className="text-dark-400 text-sm">Filter:</span>
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg text-sm transition-all duration-200 ${
              filterType === 'all' ? 'bg-primary-500 text-white' : 'bg-dark-800 text-dark-400 hover:text-white'
            }`}
          >
            All ({patterns.length})
          </button>
          <button
            onClick={() => setFilterType('flagged')}
            className={`px-3 py-1.5 rounded-lg text-sm transition-all duration-200 flex items-center gap-1.5 ${
              filterType === 'flagged' ? 'bg-risk-high text-white' : 'bg-dark-800 text-dark-400 hover:text-white'
            }`}
          >
            <Flag className="w-3 h-3" />
            Flagged ({patterns.filter(p => p.flagged).length})
          </button>
        </div>
      )}

      {/* Results */}
      {patterns.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fadeInUp">
          {/* Pattern List */}
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center justify-between">
              <span>Detected Patterns</span>
              <span className="text-sm font-normal text-dark-400">{filteredPatterns.length} results</span>
            </h3>
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
              {filteredPatterns.map((pattern, index) => (
                <div
                  key={pattern.id}
                  onClick={() => setSelectedPattern(pattern)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 hover:scale-[1.01] ${
                    selectedPattern?.id === pattern.id
                      ? 'bg-primary-600/20 border-primary-500 shadow-lg shadow-primary-500/10'
                      : 'bg-dark-900/50 border-dark-700 hover:border-dark-600 hover:bg-dark-900'
                  }`}
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {pattern.flagged && (
                          <Flag className="w-4 h-4 text-risk-high flex-shrink-0" />
                        )}
                        <h4 className="text-white font-medium text-sm truncate">{pattern.name}</h4>
                      </div>
                      <p className="text-dark-400 text-xs mt-1 line-clamp-2">{pattern.description}</p>
                    </div>
                    <div className="text-right ml-3 flex-shrink-0">
                      <span className={`text-lg font-bold ${
                        pattern.riskScore >= 70 ? 'text-risk-high' :
                        pattern.riskScore >= 40 ? 'text-risk-medium' : 'text-risk-low'
                      }`}>
                        {pattern.riskScore.toFixed(0)}%
                      </span>
                      <p className="text-dark-500 text-xs">{pattern.nodes.length} nodes</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mt-3 pt-3 border-t border-dark-700/50">
                    <span className="px-2 py-0.5 rounded-lg text-xs font-medium"
                      style={{ 
                        backgroundColor: `${patternTypes.find(t => t.id === pattern.type)?.color}15`,
                        color: patternTypes.find(t => t.id === pattern.type)?.color
                      }}
                    >
                      {pattern.type.replace('_', ' ').toUpperCase()}
                    </span>
                    <span className="text-dark-400 text-xs">
                      ${pattern.totalValue.toLocaleString()}
                    </span>
                    <span className="text-dark-400 text-xs">
                      {pattern.edges.length} txns
                    </span>
                    <div className="ml-auto flex items-center gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleCopyId(pattern.id); }}
                        className="p-1.5 rounded-lg text-dark-500 hover:text-white hover:bg-dark-700 transition-colors"
                        title="Copy ID"
                      >
                        {copiedId === pattern.id ? (
                          <CheckCircle className="w-3.5 h-3.5 text-risk-low" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleFlagPattern(pattern.id); }}
                        className={`p-1.5 rounded-lg transition-colors ${
                          pattern.flagged ? 'text-risk-high bg-risk-high/10' : 'text-dark-500 hover:text-risk-high hover:bg-dark-700'
                        }`}
                        title={pattern.flagged ? 'Unflag' : 'Flag'}
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pattern Visualization */}
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
            <h3 className="text-lg font-semibold text-white mb-4">
              {selectedPattern ? 'Pattern Visualization' : 'Select a Pattern'}
            </h3>
            {selectedPattern ? (
              <div className="animate-fadeIn">
                <svg
                  ref={graphRef}
                  width="100%"
                  height="400"
                  className="bg-dark-900/50 rounded-xl border border-dark-700/30"
                />
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="bg-dark-900/50 rounded-xl p-3 border border-dark-700/30">
                    <span className="text-dark-400 text-xs">Total Value</span>
                    <p className="text-white font-semibold">${selectedPattern.totalValue.toLocaleString()}</p>
                  </div>
                  <div className="bg-dark-900/50 rounded-xl p-3 border border-dark-700/30">
                    <span className="text-dark-400 text-xs">Risk Score</span>
                    <p className={`font-semibold ${
                      selectedPattern.riskScore >= 70 ? 'text-risk-high' :
                      selectedPattern.riskScore >= 40 ? 'text-risk-medium' : 'text-risk-low'
                    }`}>
                      {selectedPattern.riskScore.toFixed(1)}%
                    </p>
                  </div>
                  <div className="bg-dark-900/50 rounded-xl p-3 border border-dark-700/30">
                    <span className="text-dark-400 text-xs">Status</span>
                    <p className={`font-semibold ${selectedPattern.flagged ? 'text-risk-high' : 'text-dark-300'}`}>
                      {selectedPattern.flagged ? '🚩 Flagged' : 'Not Flagged'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex gap-3">
                  <button 
                    onClick={() => handleFlagPattern(selectedPattern.id)}
                    className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all duration-200 btn-press ${
                      selectedPattern.flagged 
                        ? 'bg-risk-high/20 text-risk-high border border-risk-high/30 hover:bg-risk-high/30'
                        : 'bg-dark-700 text-white hover:bg-dark-600 border border-dark-600'
                    }`}
                  >
                    <Flag className="w-4 h-4" />
                    {selectedPattern.flagged ? 'Unflag Pattern' : 'Flag Pattern'}
                  </button>
                  <button 
                    onClick={handleFullInvestigation}
                    className="flex-1 bg-gradient-to-r from-primary-600 to-cyan-600 hover:from-primary-500 hover:to-cyan-500 text-white px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all duration-300 shadow-lg shadow-primary-500/20 btn-press"
                  >
                    <Eye className="w-4 h-4" />
                    Investigate
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-[400px] text-dark-500">
                <div className="p-6 bg-dark-900/50 rounded-2xl border border-dark-700/30 mb-4">
                  <Network className="w-16 h-16 opacity-50" />
                </div>
                <p className="text-lg font-medium">No Pattern Selected</p>
                <p className="text-sm text-dark-500 mt-1">Click a pattern to visualize its network</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!detectionRan && !loading && (
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-12 text-center animate-fadeIn">
          <div className="w-24 h-24 bg-dark-900/50 rounded-3xl flex items-center justify-center mx-auto mb-6">
            <Search className="w-12 h-12 text-dark-600" />
          </div>
          <h3 className="text-2xl font-bold text-white mb-3">Ready to Scan</h3>
          <p className="text-dark-400 max-w-md mx-auto mb-6">
            Adjust the detection parameters above and click "Run Detection" to analyze the transaction network for suspicious patterns.
          </p>
          {graphData && (
            <div className="flex items-center justify-center gap-6 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-primary-500 rounded-full"></div>
                <span className="text-dark-400">{graphData.nodes.length} wallets loaded</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-cyan-500 rounded-full"></div>
                <span className="text-dark-400">{graphData.edges.length} transactions loaded</span>
              </div>
            </div>
          )}
          <button
            onClick={runDetection}
            disabled={!graphData}
            className="mt-8 bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 disabled:from-dark-700 disabled:to-dark-700 text-white px-8 py-4 rounded-xl font-medium inline-flex items-center gap-3 transition-all duration-300 shadow-lg shadow-primary-500/20"
          >
            <Zap className="w-5 h-5" />
            Start Detection
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-12 text-center animate-fadeIn">
          <div className="relative w-24 h-24 mx-auto mb-6">
            <div className="absolute inset-0 border-4 border-dark-700 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-primary-500 rounded-full border-t-transparent animate-spin"></div>
            <Shield className="absolute inset-0 m-auto w-10 h-10 text-primary-400" />
          </div>
          <h3 className="text-2xl font-bold text-white mb-3">Analyzing Network</h3>
          <p className="text-dark-400 max-w-md mx-auto">
            Scanning {graphData?.nodes.length || 0} wallets and {graphData?.edges.length || 0} transactions for suspicious patterns...
          </p>
          <div className="mt-6 flex items-center justify-center gap-2">
            <div className="w-2 h-2 bg-primary-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-2 h-2 bg-primary-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
            <div className="w-2 h-2 bg-primary-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Detection;
