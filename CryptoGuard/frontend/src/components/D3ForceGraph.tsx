import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as d3 from 'd3';

interface GraphNode {
  id: string;
  label: string;
  color: string;
  size: number;
  suspicion_score: number;
  highlighted?: boolean;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

interface GraphEdge {
  from: string;
  to: string;
  value: number;
  label: string;
  transactions: number;
  width?: number;
  source?: GraphNode | string;
  target?: GraphNode | string;
}

interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface D3ForceGraphProps {
  data?: GraphData;
  width?: number;
  height?: number;
  onNodeClick?: (node: GraphNode) => void;
  onNodeHover?: (node: GraphNode | null) => void;
}

const D3ForceGraph: React.FC<D3ForceGraphProps> = ({
  data,
  width = 800,
  height = 600,
  onNodeClick,
  onNodeHover
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);

  // Load data from JSON file if not provided
  useEffect(() => {
    if (data) {
      setGraphData(data);
      setLoading(false);
    } else {
      fetch('/data.json')
        .then(response => response.json())
        .then((jsonData: GraphData) => {
          setGraphData(jsonData);
          setLoading(false);
        })
        .catch(error => {
          console.error('Error loading graph data:', error);
          setLoading(false);
        });
    }
  }, [data]);

  const renderGraph = useCallback(() => {
    if (!svgRef.current || !graphData) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    // Create container group for zoom/pan
    const container = svg.append('g').attr('class', 'container');

    // Setup zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        container.attr('transform', event.transform);
      });

    svg.call(zoom);

    // Create arrow marker for directed edges
    svg.append('defs').append('marker')
      .attr('id', 'arrowhead')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 20)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', '#666');

    // Create node map for validation
    const nodeMap = new Map(graphData.nodes.map(n => [n.id, n]));
    
    // Copy nodes for simulation
    const nodes = graphData.nodes.map(node => ({ ...node }));

    // Process edges to use source/target format - filter out edges with missing nodes
    const links = graphData.edges
      .filter(edge => nodeMap.has(edge.from) && nodeMap.has(edge.to))
      .map(edge => ({
        ...edge,
        source: edge.from,
        target: edge.to
      }));

    // Create force simulation with nodes first
    const simulation = d3.forceSimulation(nodes as d3.SimulationNodeDatum[])
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius((d: any) => d.size + 10));

    // Add link force only if we have valid links
    if (links.length > 0) {
      simulation.force('link', d3.forceLink(links)
        .id((d: any) => d.id)
        .distance(100)
        .strength(0.5));
    }

    // Create gradient definitions for edges
    const gradient = svg.select('defs')
      .selectAll('linearGradient')
      .data(links)
      .enter()
      .append('linearGradient')
      .attr('id', (d, i) => `gradient-${i}`)
      .attr('gradientUnits', 'userSpaceOnUse');

    gradient.append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#4f46e5');

    gradient.append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#06b6d4');

    // Draw edges
    const link = container.append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', (d) => {
        const value = d.value;
        if (value > 30000) return '#ff4d4f';
        if (value > 10000) return '#faad14';
        return '#52c41a';
      })
      .attr('stroke-opacity', 0.6)
      .attr('stroke-width', (d) => Math.max(1, Math.min(5, d.value / 10000)))
      .attr('marker-end', 'url(#arrowhead)');

    // Draw edge labels
    const linkLabels = container.append('g')
      .attr('class', 'link-labels')
      .selectAll('text')
      .data(links)
      .enter()
      .append('text')
      .attr('class', 'link-label')
      .attr('font-size', '8px')
      .attr('fill', '#888')
      .attr('text-anchor', 'middle')
      .text(d => d.label);

    // Draw nodes
    const node = container.append('g')
      .attr('class', 'nodes')
      .selectAll('g')
      .data(nodes)
      .enter()
      .append('g')
      .attr('class', 'node')
      .style('cursor', 'pointer')
      .call(d3.drag<SVGGElement, GraphNode>()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }) as any);

    // Add glow filter for high-risk nodes
    const filter = svg.select('defs')
      .append('filter')
      .attr('id', 'glow')
      .attr('x', '-50%')
      .attr('y', '-50%')
      .attr('width', '200%')
      .attr('height', '200%');

    filter.append('feGaussianBlur')
      .attr('stdDeviation', '3')
      .attr('result', 'coloredBlur');

    const feMerge = filter.append('feMerge');
    feMerge.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Node circles
    node.append('circle')
      .attr('r', (d) => Math.max(8, d.size))
      .attr('fill', (d) => d.color)
      .attr('stroke', (d) => {
        if (d.suspicion_score > 0.5) return '#ff4d4f';
        if (d.suspicion_score > 0.3) return '#faad14';
        return '#1a1a1a';
      })
      .attr('stroke-width', (d) => d.suspicion_score > 0.3 ? 3 : 1)
      .attr('filter', (d) => d.suspicion_score > 0.5 ? 'url(#glow)' : null)
      .on('mouseover', function(event, d) {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', (d: any) => Math.max(8, d.size) * 1.3);
        setHoveredNode(d);
        onNodeHover?.(d);
      })
      .on('mouseout', function(event, d) {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', (d: any) => Math.max(8, d.size));
        setHoveredNode(null);
        onNodeHover?.(null);
      })
      .on('click', (event, d) => {
        event.stopPropagation();
        setSelectedNode(d);
        onNodeClick?.(d);
      });

    // Node labels
    node.append('text')
      .attr('dx', 12)
      .attr('dy', '.35em')
      .attr('font-size', '10px')
      .attr('fill', '#fff')
      .text((d) => d.label);

    // Update positions on simulation tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d: any) => d.source.x)
        .attr('y1', (d: any) => d.source.y)
        .attr('x2', (d: any) => d.target.x)
        .attr('y2', (d: any) => d.target.y);

      linkLabels
        .attr('x', (d: any) => (d.source.x + d.target.x) / 2)
        .attr('y', (d: any) => (d.source.y + d.target.y) / 2);

      node.attr('transform', (d: any) => `translate(${d.x},${d.y})`);
    });

    // Initial zoom to fit
    setTimeout(() => {
      const bounds = container.node()?.getBBox();
      if (bounds) {
        const scale = 0.8 * Math.min(width / bounds.width, height / bounds.height);
        const tx = (width - scale * (bounds.x * 2 + bounds.width)) / 2;
        const ty = (height - scale * (bounds.y * 2 + bounds.height)) / 2;
        svg.transition()
          .duration(750)
          .call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
      }
    }, 1000);

  }, [graphData, width, height, onNodeClick, onNodeHover]);

  useEffect(() => {
    renderGraph();
  }, [renderGraph]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="bg-dark-900 rounded-lg"
      />
      
      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-dark-800/90 backdrop-blur-sm rounded-lg p-3 border border-dark-700">
        <h4 className="text-xs font-semibold text-white mb-2">Risk Level</h4>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#ff4d4f]"></div>
            <span className="text-xs text-dark-300">High Risk (&gt;50%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#faad14]"></div>
            <span className="text-xs text-dark-300">Medium Risk (30-50%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#52c41a]"></div>
            <span className="text-xs text-dark-300">Low Risk (&lt;30%)</span>
          </div>
        </div>
      </div>

      {/* Transaction Volume Legend */}
      <div className="absolute bottom-4 right-4 bg-dark-800/90 backdrop-blur-sm rounded-lg p-3 border border-dark-700">
        <h4 className="text-xs font-semibold text-white mb-2">Transaction Volume</h4>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-6 h-1 bg-[#ff4d4f] rounded"></div>
            <span className="text-xs text-dark-300">&gt;$30,000</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-0.5 bg-[#faad14] rounded"></div>
            <span className="text-xs text-dark-300">$10,000-$30,000</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-px bg-[#52c41a] rounded"></div>
            <span className="text-xs text-dark-300">&lt;$10,000</span>
          </div>
        </div>
      </div>

      {/* Node Info Tooltip */}
      {hoveredNode && (
        <div className="absolute top-4 right-4 bg-dark-800/95 backdrop-blur-sm rounded-lg p-4 border border-dark-700 min-w-[200px]">
          <h4 className="text-sm font-semibold text-white mb-2">Wallet Details</h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-dark-400">Address:</span>
              <span className="text-white font-mono">{hoveredNode.label}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-dark-400">Suspicion Score:</span>
              <span className={`font-medium ${
                hoveredNode.suspicion_score > 0.5 ? 'text-risk-high' :
                hoveredNode.suspicion_score > 0.3 ? 'text-risk-medium' : 'text-risk-low'
              }`}>
                {(hoveredNode.suspicion_score * 100).toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-dark-400">Node Size:</span>
              <span className="text-white">{hoveredNode.size.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      {graphData && (
        <div className="absolute top-4 left-4 bg-dark-800/90 backdrop-blur-sm rounded-lg p-3 border border-dark-700">
          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-dark-400">Nodes:</span>
              <span className="text-white ml-1 font-medium">{graphData.nodes.length}</span>
            </div>
            <div>
              <span className="text-dark-400">Edges:</span>
              <span className="text-white ml-1 font-medium">{graphData.edges.length}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default D3ForceGraph;
