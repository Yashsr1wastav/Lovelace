import React, { useCallback, useMemo, useRef } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { GraphNode, GraphEdge } from '../services/api';

interface NetworkGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onNodeClick?: (node: GraphNode) => void;
  height?: number;
  width?: number;
}

const NetworkGraph: React.FC<NetworkGraphProps> = ({
  nodes,
  edges,
  onNodeClick,
  height = 600,
  width = 800
}) => {
  const graphRef = useRef<any>();

  // Convert to force-graph format
  const graphData = useMemo(() => ({
    nodes: nodes.map(node => ({
      ...node,
      val: Math.max(5, node.degree / 2)
    })),
    links: edges.map(edge => ({
      source: edge.source,
      target: edge.target,
      value: edge.amount
    }))
  }), [nodes, edges]);

  // Node color based on risk level
  const getNodeColor = useCallback((node: any) => {
    switch (node.risk_level) {
      case 'high': return '#ff4d4f';
      case 'medium': return '#faad14';
      case 'low': return '#52c41a';
      default: return '#1890ff';
    }
  }, []);

  // Node paint function
  const paintNode = useCallback((node: any, ctx: CanvasRenderingContext2D) => {
    const size = node.val || 5;
    const color = getNodeColor(node);
    
    // Glow effect for high-risk nodes
    if (node.risk_level === 'high') {
      ctx.shadowColor = color;
      ctx.shadowBlur = 15;
    }
    
    // Draw node circle
    ctx.beginPath();
    ctx.arc(node.x, node.y, size, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    
    // Reset shadow
    ctx.shadowBlur = 0;
    
    // Draw border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Draw label for larger nodes
    if (size > 8) {
      ctx.font = '4px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.textAlign = 'center';
      ctx.fillText(node.label || node.id.slice(0, 6), node.x, node.y + size + 6);
    }
  }, [getNodeColor]);

  // Link color
  const getLinkColor = useCallback((link: any) => {
    return 'rgba(255, 255, 255, 0.15)';
  }, []);

  // Handle node click
  const handleNodeClick = useCallback((node: any) => {
    if (onNodeClick) {
      onNodeClick(node as GraphNode);
    }
    
    // Zoom to node
    if (graphRef.current) {
      graphRef.current.centerAt(node.x, node.y, 500);
      graphRef.current.zoom(2, 500);
    }
  }, [onNodeClick]);

  return (
    <div className="rounded-xl overflow-hidden border border-dark-700 bg-dark-900">
      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        width={width}
        height={height}
        backgroundColor="#0a0a0a"
        nodeCanvasObject={paintNode}
        linkColor={getLinkColor}
        linkWidth={1}
        linkDirectionalParticles={2}
        linkDirectionalParticleWidth={2}
        linkDirectionalParticleColor={() => '#1890ff'}
        onNodeClick={handleNodeClick}
        cooldownTicks={100}
        d3VelocityDecay={0.3}
        enableNodeDrag={true}
        enableZoomInteraction={true}
        enablePanInteraction={true}
      />
    </div>
  );
};

export default NetworkGraph;
