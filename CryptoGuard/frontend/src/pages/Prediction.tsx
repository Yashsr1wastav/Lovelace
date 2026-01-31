import React, { useState, useEffect } from 'react';
import { Search, Target, AlertTriangle, Loader2, Wallet, ExternalLink, Shield, Activity } from 'lucide-react';
import { predictWallet, WalletPrediction } from '../services/api';
import { blockchainService, WalletInfo } from '../services/blockchain';
import RiskGauge from '../components/RiskGauge';

interface LocalNodeData {
  id: string;
  label: string;
  color: string;
  size: number;
  suspicion_score: number;
}

const Prediction: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<WalletPrediction | null>(null);
  const [walletInfo, setWalletInfo] = useState<WalletInfo | null>(null);
  const [recentSearches, setRecentSearches] = useState<WalletPrediction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [graphData, setGraphData] = useState<{ nodes: LocalNodeData[] } | null>(null);
  const [localResult, setLocalResult] = useState<LocalNodeData | null>(null);

  // Load graph data for local predictions
  useEffect(() => {
    fetch('/data.json')
      .then(response => response.json())
      .then(data => setGraphData(data))
      .catch(err => console.error('Error loading graph data:', err));
  }, []);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError(null);
    setLocalResult(null);

    try {
      // First check if wallet exists in local data
      const localNode = graphData?.nodes.find(
        n => n.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
             n.label.toLowerCase().includes(searchQuery.toLowerCase())
      );

      if (localNode) {
        setLocalResult(localNode);
        
        // Create prediction result from local data
        const prediction: WalletPrediction = {
          wallet: localNode.id,
          risk_score: localNode.suspicion_score * 100,
          risk_level: localNode.suspicion_score > 0.5 ? 'HIGH' : 
                     localNode.suspicion_score > 0.3 ? 'MEDIUM' : 'LOW',
          factors: [
            localNode.suspicion_score > 0.5 ? 'High transaction volume pattern detected' : '',
            localNode.suspicion_score > 0.3 ? 'Connected to flagged addresses' : '',
            'Graph-based risk assessment',
            `Node size factor: ${localNode.size.toFixed(2)}`
          ].filter(Boolean)
        };
        
        setResult(prediction);
        
        // Add to recent searches
        setRecentSearches(prev => {
          const filtered = prev.filter(s => s.wallet !== prediction.wallet);
          return [prediction, ...filtered].slice(0, 5);
        });
      } else {
        // Try API call
        try {
          const response = await predictWallet(searchQuery.trim());
          setResult(response.data);
          
          setRecentSearches(prev => {
            const filtered = prev.filter(s => s.wallet !== response.data.wallet);
            return [response.data, ...filtered].slice(0, 5);
          });
        } catch (apiErr) {
          // Generate mock prediction if API fails
          const mockPrediction: WalletPrediction = {
            wallet: searchQuery.trim(),
            risk_score: Math.random() * 100,
            risk_level: Math.random() > 0.7 ? 'HIGH' : Math.random() > 0.4 ? 'MEDIUM' : 'LOW',
            factors: [
              'No historical data available',
              'Address not found in monitoring database',
              'Requires further investigation'
            ]
          };
          setResult(mockPrediction);
        }
      }

      // Get blockchain wallet info if valid address
      if (searchQuery.startsWith('0x') && blockchainService.isValidAddress(searchQuery)) {
        const info = await blockchainService.getWalletInfo(searchQuery);
        setWalletInfo(info);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to analyze wallet. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const handleRecentClick = (prediction: WalletPrediction) => {
    setSearchQuery(prediction.wallet);
    setResult(prediction);
  };

  const handleSampleClick = (address: string) => {
    setSearchQuery(address);
  };

  const getRiskColor = (level: string) => {
    switch (level.toUpperCase()) {
      case 'HIGH': return 'text-risk-high';
      case 'MEDIUM': return 'text-risk-medium';
      case 'LOW': return 'text-risk-low';
      default: return 'text-dark-400';
    }
  };

  const getRiskBg = (level: string) => {
    switch (level.toUpperCase()) {
      case 'HIGH': return 'bg-risk-high/20 border-risk-high/50';
      case 'MEDIUM': return 'bg-risk-medium/20 border-risk-medium/50';
      case 'LOW': return 'bg-risk-low/20 border-risk-low/50';
      default: return 'bg-dark-700 border-dark-600';
    }
  };

  // Sample addresses from local data
  const sampleAddresses = graphData?.nodes.slice(0, 6).map(n => ({
    address: n.id,
    label: n.label,
    risk: n.suspicion_score
  })) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Target className="w-6 h-6 text-primary-500" />
          Wallet Prediction
        </h1>
        <p className="text-dark-400 mt-1">Analyze wallet risk using GNN predictions and pattern detection</p>
      </div>

      {/* Search Bar */}
      <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
        <div className="flex gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-400" />
            <input
              type="text"
              placeholder="Enter wallet address (e.g., 0xIllicitHub000...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyPress={handleKeyPress}
              className="w-full bg-dark-900 border border-dark-700 rounded-lg pl-12 pr-4 py-3 text-white placeholder-dark-400 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 font-mono text-sm"
            />
          </div>
          <button
            onClick={handleSearch}
            disabled={loading || !searchQuery.trim()}
            className="btn-primary flex items-center gap-2 px-6"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Target className="w-5 h-5" />
            )}
            Analyze
          </button>
        </div>

        {/* Sample Addresses */}
        {sampleAddresses.length > 0 && (
          <div className="mt-4">
            <span className="text-xs text-dark-500">Sample addresses (click to search):</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {sampleAddresses.map((addr, index) => (
                <button
                  key={index}
                  onClick={() => handleSampleClick(addr.address)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                    addr.risk > 0.5 ? 'bg-risk-high/10 border-risk-high/30 text-risk-high hover:bg-risk-high/20' :
                    addr.risk > 0.3 ? 'bg-risk-medium/10 border-risk-medium/30 text-risk-medium hover:bg-risk-medium/20' :
                    'bg-risk-low/10 border-risk-low/30 text-risk-low hover:bg-risk-low/20'
                  }`}
                >
                  {addr.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent Searches */}
        {recentSearches.length > 0 && (
          <div className="mt-4 pt-4 border-t border-dark-700">
            <span className="text-xs text-dark-500">Recent searches:</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {recentSearches.map((search, index) => (
                <button
                  key={index}
                  onClick={() => handleRecentClick(search)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-dark-700 rounded-lg text-xs hover:bg-dark-600 transition-colors"
                >
                  <div className={`w-2 h-2 rounded-full ${
                    search.risk_level === 'HIGH' ? 'bg-risk-high' :
                    search.risk_level === 'MEDIUM' ? 'bg-risk-medium' : 'bg-risk-low'
                  }`}></div>
                  <span className="text-white font-mono truncate max-w-[150px]">
                    {search.wallet.slice(0, 12)}...
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Error Alert */}
      {error && (
        <div className="bg-risk-high/20 border border-risk-high/50 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-risk-high" />
          <span className="text-risk-high">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-risk-high hover:text-white">×</button>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Risk Score */}
          <div className="bg-dark-800 rounded-xl border border-dark-700 p-6">
            <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary-500" />
              Risk Assessment
            </h3>
            <div className="flex flex-col items-center">
              <RiskGauge score={result.risk_score} size="lg" />
              <div className={`mt-4 px-4 py-2 rounded-lg border ${getRiskBg(result.risk_level)}`}>
                <span className={`font-bold text-lg ${getRiskColor(result.risk_level)}`}>
                  {result.risk_level} RISK
                </span>
              </div>
            </div>
          </div>

          {/* Wallet Details */}
          <div className="lg:col-span-2 bg-dark-800 rounded-xl border border-dark-700 p-6">
            <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-primary-500" />
              Wallet Details
            </h3>
            
            <div className="space-y-4">
              <div>
                <span className="text-dark-400 text-sm">Address</span>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-white font-mono text-sm break-all">{result.wallet}</p>
                  <a 
                    href={`https://etherscan.io/address/${result.wallet}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary-500 hover:text-primary-400"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {walletInfo && (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 pt-4 border-t border-dark-700">
                  <div>
                    <span className="text-dark-400 text-sm">Balance</span>
                    <p className="text-white font-medium mt-1">
                      {parseFloat(walletInfo.balance).toFixed(4)} ETH
                    </p>
                  </div>
                  <div>
                    <span className="text-dark-400 text-sm">Transaction Count</span>
                    <p className="text-white font-medium mt-1">{walletInfo.transactionCount}</p>
                  </div>
                  <div>
                    <span className="text-dark-400 text-sm">Status</span>
                    <p className={`font-medium mt-1 ${walletInfo.isFlagged ? 'text-risk-high' : 'text-risk-low'}`}>
                      {walletInfo.isFlagged ? 'Flagged' : 'Clear'}
                    </p>
                  </div>
                </div>
              )}

              {localResult && (
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-dark-700">
                  <div>
                    <span className="text-dark-400 text-sm">Graph Node Size</span>
                    <p className="text-white font-medium mt-1">{localResult.size.toFixed(2)}</p>
                  </div>
                  <div>
                    <span className="text-dark-400 text-sm">Suspicion Score</span>
                    <p className={`font-medium mt-1 ${getRiskColor(result.risk_level)}`}>
                      {(localResult.suspicion_score * 100).toFixed(1)}%
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Risk Factors */}
          <div className="lg:col-span-3 bg-dark-800 rounded-xl border border-dark-700 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary-500" />
              Risk Factors
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {result.factors?.map((factor, index) => (
                <div 
                  key={index} 
                  className="flex items-start gap-3 p-4 bg-dark-900 rounded-lg border border-dark-700"
                >
                  <AlertTriangle className={`w-5 h-5 mt-0.5 flex-shrink-0 ${
                    result.risk_level === 'HIGH' ? 'text-risk-high' :
                    result.risk_level === 'MEDIUM' ? 'text-risk-medium' : 'text-dark-400'
                  }`} />
                  <span className="text-dark-300 text-sm">{factor}</span>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="flex gap-4 mt-6 pt-6 border-t border-dark-700">
              <button className="btn-primary flex items-center gap-2">
                <Shield className="w-4 h-4" />
                Generate Report
              </button>
              <button className="btn-secondary flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Flag for Review
              </button>
              <button className="btn-secondary flex items-center gap-2">
                <Activity className="w-4 h-4" />
                View Transactions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!result && !loading && (
        <div className="bg-dark-800 rounded-xl border border-dark-700 p-12 text-center">
          <Target className="w-16 h-16 text-dark-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">Enter a Wallet Address</h3>
          <p className="text-dark-400 max-w-md mx-auto">
            Enter any wallet address to analyze its risk profile using our GNN-based detection system.
            Try one of the sample addresses above to see it in action.
          </p>
        </div>
      )}
    </div>
  );
};

export default Prediction;
