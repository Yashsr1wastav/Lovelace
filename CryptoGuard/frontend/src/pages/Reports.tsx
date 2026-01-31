import React, { useState, useEffect } from 'react';
import { FileText, Download, Loader2, AlertTriangle, CheckCircle, Calendar, Filter, Printer, Share2, Clock, Shield, Wallet } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

interface Node {
  id: string;
  label: string;
  color: string;
  size: number;
  suspicion_score: number;
}

interface Edge {
  from: string;
  to: string;
  value: number;
  label: string;
  transactions: number;
}

interface ComplianceReport {
  generated_at: string;
  period: string;
  summary: {
    total_transactions: number;
    total_volume: number;
    high_risk_count: number;
    medium_risk_count: number;
    low_risk_count: number;
    flagged_wallets: number;
    patterns_detected: number;
  };
  top_risks: Array<{
    wallet: string;
    risk_score: number;
    reason: string;
  }>;
}

const Reports: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ComplianceReport | null>(null);
  const [graphData, setGraphData] = useState<{ nodes: Node[]; edges: Edge[] } | null>(null);
  const [highRiskWallets, setHighRiskWallets] = useState<Node[]>([]);
  const [riskThreshold, setRiskThreshold] = useState(0.3);
  const [reportType, setReportType] = useState<'full' | 'summary' | 'suspicious'>('full');

  // Load graph data on mount
  useEffect(() => {
    fetch('/data.json')
      .then(response => response.json())
      .then(data => setGraphData(data))
      .catch(err => console.error('Error loading graph data:', err));
  }, []);

  const generateLocalReport = () => {
    if (!graphData) return null;

    const { nodes, edges } = graphData;
    const highRisk = nodes.filter(n => n.suspicion_score > 0.5);
    const mediumRisk = nodes.filter(n => n.suspicion_score > 0.3 && n.suspicion_score <= 0.5);
    const lowRisk = nodes.filter(n => n.suspicion_score <= 0.3);
    const totalVolume = edges.reduce((sum, e) => sum + e.value, 0);

    // Count patterns
    const outgoing = new Map<string, number>();
    const incoming = new Map<string, number>();
    edges.forEach(e => {
      outgoing.set(e.from, (outgoing.get(e.from) || 0) + 1);
      incoming.set(e.to, (incoming.get(e.to) || 0) + 1);
    });
    
    let patterns = 0;
    outgoing.forEach(count => { if (count >= 5) patterns++; });
    incoming.forEach(count => { if (count >= 5) patterns++; });

    const topRisks = [...highRisk]
      .sort((a, b) => b.suspicion_score - a.suspicion_score)
      .slice(0, 10)
      .map(n => ({
        wallet: n.id,
        risk_score: n.suspicion_score * 100,
        reason: n.suspicion_score > 0.7 ? 'Multiple high-value transactions with flagged addresses' :
                n.suspicion_score > 0.5 ? 'Connected to known smurfing patterns' :
                'Unusual transaction timing and amounts'
      }));

    return {
      generated_at: new Date().toISOString(),
      period: `${new Date().toLocaleDateString()} - Analysis Report`,
      summary: {
        total_transactions: edges.length,
        total_volume: totalVolume,
        high_risk_count: highRisk.length,
        medium_risk_count: mediumRisk.length,
        low_risk_count: lowRisk.length,
        flagged_wallets: highRisk.length,
        patterns_detected: patterns
      },
      top_risks: topRisks
    };
  };

  const loadReport = async () => {
    setLoading(true);

    // Simulate processing
    await new Promise(resolve => setTimeout(resolve, 1000));

    const localReport = generateLocalReport();
    if (localReport) {
      setReport(localReport);
      
      // Set high risk wallets
      const filtered = graphData?.nodes.filter(n => n.suspicion_score >= riskThreshold) || [];
      setHighRiskWallets(filtered.sort((a, b) => b.suspicion_score - a.suspicion_score));
    }

    setLoading(false);
  };

  const handleDownload = () => {
    if (!report) return;

    const reportContent = {
      ...report,
      high_risk_wallets: highRiskWallets.map(w => ({
        address: w.id,
        risk_score: (w.suspicion_score * 100).toFixed(1) + '%'
      }))
    };

    const blob = new Blob([JSON.stringify(reportContent, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aml-report-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const getRiskColor = (score: number) => {
    if (score > 50) return '#ef4444';
    if (score > 30) return '#f59e0b';
    return '#22c55e';
  };

  // Chart data
  const riskDistribution = report ? [
    { name: 'High Risk', value: report.summary.high_risk_count, color: '#ef4444' },
    { name: 'Medium Risk', value: report.summary.medium_risk_count, color: '#f59e0b' },
    { name: 'Low Risk', value: report.summary.low_risk_count, color: '#22c55e' },
  ] : [];

  const topWalletsData = highRiskWallets.slice(0, 10).map(w => ({
    name: w.label,
    risk: w.suspicion_score * 100
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-primary-500" />
            Compliance Reports
          </h1>
          <p className="text-dark-400 mt-1">Generate AML compliance reports and export high-risk wallet data</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handlePrint}
            disabled={!report}
            className="bg-dark-700 hover:bg-dark-600 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            onClick={handleDownload}
            disabled={!report}
            className="bg-primary-600 hover:bg-primary-500 disabled:bg-dark-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Report Controls */}
      <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Filter className="w-5 h-5" />
          Report Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm text-dark-400 mb-2">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as any)}
              className="w-full bg-dark-900 border border-dark-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary-500"
            >
              <option value="full">Full Compliance Report</option>
              <option value="summary">Executive Summary</option>
              <option value="suspicious">Suspicious Activity Report (SAR)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-dark-400 mb-2">Risk Threshold</label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={riskThreshold}
              onChange={(e) => setRiskThreshold(parseFloat(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-dark-500 mt-1">
              <span>0%</span>
              <span className="text-primary-400">{(riskThreshold * 100).toFixed(0)}%</span>
              <span>100%</span>
            </div>
          </div>
          <div className="flex items-end">
            <button
              onClick={loadReport}
              disabled={loading || !graphData}
              className="w-full bg-primary-600 hover:bg-primary-500 disabled:bg-dark-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium flex items-center justify-center gap-2 transition-colors"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              {loading ? 'Generating...' : 'Generate Report'}
            </button>
          </div>
        </div>
      </div>

      {/* Report Content */}
      {report && (
        <>
          {/* Report Header */}
          <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
            <div className="flex items-start justify-between flex-wrap gap-4">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {reportType === 'full' ? 'Full Compliance Report' :
                   reportType === 'summary' ? 'Executive Summary' :
                   'Suspicious Activity Report (SAR)'}
                </h2>
                <div className="flex items-center gap-4 mt-2 text-dark-400 text-sm">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    {new Date(report.generated_at).toLocaleDateString()}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    {new Date(report.generated_at).toLocaleTimeString()}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-risk-low" />
                <span className="text-risk-low font-medium">Report Generated</span>
              </div>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">Total Transactions</span>
              <p className="text-2xl font-bold text-white mt-1">{report.summary.total_transactions.toLocaleString()}</p>
            </div>
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">Total Volume</span>
              <p className="text-2xl font-bold text-white mt-1">${(report.summary.total_volume / 1000000).toFixed(2)}M</p>
            </div>
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">High Risk</span>
              <p className="text-2xl font-bold text-risk-high mt-1">{report.summary.high_risk_count}</p>
            </div>
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">Medium Risk</span>
              <p className="text-2xl font-bold text-risk-medium mt-1">{report.summary.medium_risk_count}</p>
            </div>
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">Low Risk</span>
              <p className="text-2xl font-bold text-risk-low mt-1">{report.summary.low_risk_count}</p>
            </div>
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">Flagged Wallets</span>
              <p className="text-2xl font-bold text-white mt-1">{report.summary.flagged_wallets}</p>
            </div>
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-4">
              <span className="text-dark-400 text-xs">Patterns Found</span>
              <p className="text-2xl font-bold text-white mt-1">{report.summary.patterns_detected}</p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Risk Distribution Pie Chart */}
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary-500" />
                Risk Distribution
              </h3>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={riskDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    labelLine={{ stroke: '#6b7280' }}
                  >
                    {riskDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Top High Risk Wallets Bar Chart */}
            <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-primary-500" />
                Top High-Risk Wallets
              </h3>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={topWalletsData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis type="number" domain={[0, 100]} stroke="#6b7280" />
                  <YAxis dataKey="name" type="category" width={100} tick={{ fill: '#9ca3af', fontSize: 10 }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }}
                    formatter={(value: number) => [`${value.toFixed(1)}%`, 'Risk Score']}
                  />
                  <Bar 
                    dataKey="risk" 
                    fill="#ef4444" 
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Risks Table */}
          <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-risk-high" />
              Highest Risk Wallets - Detailed
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-dark-700">
                    <th className="text-left py-3 px-4 text-dark-400 font-medium">#</th>
                    <th className="text-left py-3 px-4 text-dark-400 font-medium">Wallet Address</th>
                    <th className="text-left py-3 px-4 text-dark-400 font-medium">Risk Score</th>
                    <th className="text-left py-3 px-4 text-dark-400 font-medium">Status</th>
                    <th className="text-left py-3 px-4 text-dark-400 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {report.top_risks.map((risk, index) => (
                    <tr key={risk.wallet} className="border-b border-dark-700/50 hover:bg-dark-700/30">
                      <td className="py-3 px-4 text-dark-400">{index + 1}</td>
                      <td className="py-3 px-4">
                        <span className="text-white font-mono text-sm">{risk.wallet.slice(0, 20)}...</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-dark-900 rounded-full h-2">
                            <div 
                              className="h-2 rounded-full"
                              style={{ 
                                width: `${risk.risk_score}%`,
                                backgroundColor: getRiskColor(risk.risk_score)
                              }}
                            />
                          </div>
                          <span className="text-white font-medium" style={{ color: getRiskColor(risk.risk_score) }}>
                            {risk.risk_score.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          risk.risk_score > 50 ? 'bg-risk-high/20 text-risk-high' :
                          risk.risk_score > 30 ? 'bg-risk-medium/20 text-risk-medium' :
                          'bg-risk-low/20 text-risk-low'
                        }`}>
                          {risk.risk_score > 50 ? 'HIGH' : risk.risk_score > 30 ? 'MEDIUM' : 'LOW'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-dark-400 text-sm max-w-xs truncate">{risk.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Actions */}
            <div className="mt-6 pt-6 border-t border-dark-700 flex gap-4">
              <button className="bg-risk-high/20 hover:bg-risk-high/30 text-risk-high px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
                <AlertTriangle className="w-4 h-4" />
                Flag All for Review
              </button>
              <button className="bg-primary-600/20 hover:bg-primary-600/30 text-primary-400 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
                <Share2 className="w-4 h-4" />
                Share Report
              </button>
            </div>
          </div>
        </>
      )}

      {/* Empty State */}
      {!report && !loading && (
        <div className="bg-dark-800 rounded-xl border border-dark-700 p-12 text-center">
          <FileText className="w-16 h-16 text-dark-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">Generate Compliance Report</h3>
          <p className="text-dark-400 max-w-md mx-auto">
            Configure report settings above and click "Generate Report" to create an AML compliance report based on the loaded transaction data.
          </p>
          {graphData && (
            <p className="text-dark-500 text-sm mt-4">
              Data loaded: {graphData.nodes.length} wallets, {graphData.edges.length} transactions
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default Reports;
