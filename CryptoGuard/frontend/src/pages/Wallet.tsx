import React, { useState, useEffect } from 'react';
import { 
  Wallet, 
  Send, 
  ArrowDownLeft, 
  ArrowUpRight, 
  Copy, 
  ExternalLink, 
  RefreshCw,
  CheckCircle,
  XCircle,
  Loader2,
  Shield,
  AlertTriangle,
  Coins,
  Globe,
  ChevronDown,
  X,
  Zap,
  TrendingUp,
  QrCode
} from 'lucide-react';
import blockchainService, { WalletInfo, TransactionResult, TokenInfo } from '../services/blockchain';

const WalletPage: React.FC = () => {
  const [walletInfo, setWalletInfo] = useState<WalletInfo | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [tokenBalances, setTokenBalances] = useState<TokenInfo[]>([]);
  const [isLoadingTokens, setIsLoadingTokens] = useState(false);
  
  // Send transaction state
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendTo, setSendTo] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [txResult, setTxResult] = useState<TransactionResult | null>(null);
  const [selectedToken, setSelectedToken] = useState<TokenInfo | null>(null);
  const [showTokenSelector, setShowTokenSelector] = useState(false);

  // Network selector
  const [showNetworkSelector, setShowNetworkSelector] = useState(false);
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);

  useEffect(() => {
    blockchainService.on('accountChange', (info: WalletInfo) => {
      setWalletInfo(info);
      loadTransactions(info.address);
      loadTokenBalances();
    });

    blockchainService.on('chainChange', ({ wallet }: { wallet: WalletInfo }) => {
      setWalletInfo(wallet);
      setTokenBalances([]);
      setSelectedToken(null);
      loadTokenBalances();
    });

    blockchainService.on('disconnect', () => {
      setWalletInfo(null);
      setTransactions([]);
      setTokenBalances([]);
    });

    if (blockchainService.isConnected()) {
      const account = blockchainService.getAccount();
      if (account) {
        blockchainService.getWalletInfo(account).then(info => {
          setWalletInfo(info);
          loadTransactions(account);
          loadTokenBalances();
        });
      }
    }
  }, []);

  const loadTransactions = async (address: string) => {
    const txs = await blockchainService.getRecentTransactions(address, 10);
    setTransactions(txs);
  };

  const loadTokenBalances = async () => {
    setIsLoadingTokens(true);
    const balances = await blockchainService.getAllTokenBalances();
    setTokenBalances(balances);
    setIsLoadingTokens(false);
  };

  const connectWallet = async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const info = await blockchainService.connect();
      setWalletInfo(info);
      loadTransactions(info.address);
      loadTokenBalances();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnectWallet = () => {
    blockchainService.disconnect();
    setWalletInfo(null);
    setTransactions([]);
    setTokenBalances([]);
  };

  const copyAddress = () => {
    if (walletInfo) {
      navigator.clipboard.writeText(walletInfo.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const refreshWallet = async () => {
    if (walletInfo) {
      const info = await blockchainService.getWalletInfo(walletInfo.address);
      setWalletInfo(info);
      loadTransactions(info.address);
      loadTokenBalances();
    }
  };

  const handleSendTransaction = async () => {
    if (!sendTo || !sendAmount) return;

    setIsSending(true);
    setTxResult(null);

    const result = await blockchainService.sendTransaction({
      to: sendTo,
      value: sendAmount,
      tokenAddress: selectedToken?.address,
      tokenDecimals: selectedToken?.decimals
    });

    setTxResult(result);
    setIsSending(false);

    if (result.success) {
      setSendTo('');
      setSendAmount('');
      refreshWallet();
    }
  };

  const handleSwitchNetwork = async (chainId: number) => {
    setIsSwitchingNetwork(true);
    try {
      await blockchainService.switchNetwork(chainId);
      setShowNetworkSelector(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSwitchingNetwork(false);
    }
  };

  const network = blockchainService.getNetworkInfo();
  const networks = blockchainService.getAllNetworks();
  const availableTokens = blockchainService.getAvailableTokens();

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-primary-500 to-cyan-500 rounded-2xl shadow-lg shadow-primary-500/30 animate-float">
              <Wallet className="w-7 h-7 text-white" />
            </div>
            Wallet
          </h1>
          <p className="text-dark-400 mt-1">Manage your crypto assets and transactions</p>
        </div>
        {walletInfo && (
          <button 
            onClick={refreshWallet}
            className="p-3 text-dark-400 hover:text-white hover:bg-dark-800 rounded-xl transition-all duration-300 hover:rotate-180"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Not Connected State */}
      {!walletInfo && (
        <div className="bg-gradient-to-br from-dark-800 via-dark-900 to-dark-800 rounded-3xl border border-dark-700/50 p-12 text-center relative overflow-hidden">
          {/* Animated background */}
          <div className="absolute inset-0 bg-grid-pattern opacity-5"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-gradient-radial from-primary-500/10 to-transparent rounded-full blur-3xl animate-pulse-slow"></div>
          
          <div className="relative">
            <div className="w-28 h-28 mx-auto mb-8 bg-gradient-to-br from-orange-500 via-amber-500 to-orange-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-orange-500/30 animate-float">
              <svg className="w-16 h-16" viewBox="0 0 318.6 318.6">
                <path fill="white" d="M274.1 35.5l-99.5 73.9L193 65.8z"/>
                <path fill="#E4761B" d="M44.4 35.5l98.7 74.6-17.5-44.3zm193.9 171.3l-26.5 40.6 56.7 15.6 16.3-55.3zm-204.4.9l16.2 55.3 56.7-15.6-26.5-40.6z"/>
                <path fill="#D7C1B3" d="M103.6 138.2l-15.8 23.9 56.3 2.5-2-60.5zm111.3 0l-39-34.8-1.3 61.2 56.2-2.5zm-90.5 109l33.9-16.6-29.3-22.9zm59.3-16.6l33.9 16.6-4.6-39.5z"/>
              </svg>
            </div>
            <h2 className="text-3xl font-bold text-white mb-3">Connect Your Wallet</h2>
            <p className="text-dark-400 mb-8 max-w-lg mx-auto text-lg">
              Connect your MetaMask wallet to view balances, send crypto, and monitor your transactions across multiple networks.
            </p>
            
            {error && (
              <div className="mb-6 p-4 bg-risk-high/10 border border-risk-high/30 rounded-2xl flex items-center gap-3 justify-center max-w-md mx-auto backdrop-blur-sm animate-shake">
                <AlertTriangle className="w-5 h-5 text-risk-high" />
                <span className="text-risk-high text-sm">{error}</span>
                <button onClick={() => setError(null)} className="text-risk-high/60 hover:text-risk-high">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              onClick={connectWallet}
              disabled={isConnecting}
              className="group px-10 py-5 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 hover:from-orange-600 hover:via-amber-600 hover:to-orange-600 text-white font-bold rounded-2xl transition-all duration-300 transform hover:scale-105 shadow-xl shadow-orange-500/30 flex items-center gap-4 mx-auto text-lg"
            >
              {isConnecting ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <Wallet className="w-6 h-6 group-hover:animate-bounce" />
              )}
              {isConnecting ? 'Connecting...' : 'Connect MetaMask'}
            </button>

            {!blockchainService.isMetaMaskInstalled() && (
              <p className="mt-6 text-dark-500 text-sm">
                MetaMask not detected.{' '}
                <a href="https://metamask.io" target="_blank" rel="noopener noreferrer" className="text-primary-400 hover:text-primary-300 underline underline-offset-2">
                  Install MetaMask
                </a>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Connected State */}
      {walletInfo && (
        <div className="space-y-6">
          {/* Main Wallet Card */}
          <div className="bg-gradient-to-br from-primary-600/20 via-dark-800 to-cyan-600/20 rounded-3xl border border-primary-500/30 p-8 relative overflow-hidden">
            {/* Background decoration */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-primary-500/10 to-transparent rounded-full blur-3xl animate-pulse-slow"></div>
            <div className="absolute bottom-0 left-0 w-60 h-60 bg-gradient-to-tr from-cyan-500/10 to-transparent rounded-full blur-3xl"></div>
            
            <div className="relative">
              {/* Network Badge & Actions */}
              <div className="flex items-center justify-between mb-6">
                <div className="relative">
                  <button
                    onClick={() => setShowNetworkSelector(!showNetworkSelector)}
                    className="flex items-center gap-2 px-4 py-2.5 bg-dark-900/70 rounded-xl border border-dark-600 hover:border-primary-500/50 transition-all duration-300 backdrop-blur-sm group"
                  >
                    <div 
                      className="w-3 h-3 rounded-full animate-pulse" 
                      style={{ backgroundColor: network?.iconColor || '#6366f1' }}
                    ></div>
                    <span className="text-sm text-white font-medium">{walletInfo.network}</span>
                    <ChevronDown className={`w-4 h-4 text-dark-400 transition-transform duration-300 ${showNetworkSelector ? 'rotate-180' : ''}`} />
                  </button>
                  
                  {/* Network Dropdown */}
                  {showNetworkSelector && (
                    <div className="absolute top-full left-0 mt-2 w-56 bg-dark-800 rounded-xl border border-dark-700 shadow-2xl z-50 overflow-hidden animate-slideDown">
                      <div className="p-2 border-b border-dark-700">
                        <span className="text-xs text-dark-500 px-2">Switch Network</span>
                      </div>
                      <div className="max-h-64 overflow-y-auto p-2 space-y-1">
                        {networks.map((net) => (
                          <button
                            key={net.chainId}
                            onClick={() => handleSwitchNetwork(net.chainId)}
                            disabled={isSwitchingNetwork}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 ${
                              net.chainId === walletInfo.chainId 
                                ? 'bg-primary-500/20 text-white' 
                                : 'text-dark-300 hover:text-white hover:bg-dark-700'
                            }`}
                          >
                            <div 
                              className="w-2.5 h-2.5 rounded-full" 
                              style={{ backgroundColor: net.iconColor }}
                            ></div>
                            <span className="text-sm font-medium">{net.name}</span>
                            {net.chainId === walletInfo.chainId && (
                              <CheckCircle className="w-4 h-4 text-primary-400 ml-auto" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  onClick={disconnectWallet}
                  className="px-4 py-2 text-dark-400 hover:text-risk-high hover:bg-risk-high/10 rounded-xl text-sm transition-all duration-300"
                >
                  Disconnect
                </button>
              </div>

              {/* Address */}
              <div className="flex items-center gap-4 mb-8">
                <div className="w-14 h-14 bg-gradient-to-br from-primary-500 to-cyan-500 rounded-2xl flex items-center justify-center shadow-lg shadow-primary-500/30">
                  <Wallet className="w-7 h-7 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-white font-mono text-xl font-semibold">
                      {blockchainService.formatAddress(walletInfo.address, 8)}
                    </span>
                    <button 
                      onClick={copyAddress} 
                      className="p-2 text-dark-400 hover:text-white hover:bg-dark-700 rounded-lg transition-all duration-200"
                    >
                      {copied ? <CheckCircle className="w-4 h-4 text-risk-low" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <a 
                      href={blockchainService.getExplorerUrl(walletInfo.address, 'address')} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-2 text-dark-400 hover:text-primary-400 hover:bg-primary-500/10 rounded-lg transition-all duration-200"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                  <span className="text-dark-500 text-sm">{walletInfo.transactionCount} transactions</span>
                </div>
              </div>

              {/* Balance */}
              <div className="mb-8">
                <span className="text-dark-400 text-sm font-medium">Total Balance</span>
                <div className="flex items-end gap-3 mt-1">
                  <span className="text-5xl font-bold text-white tracking-tight">
                    {parseFloat(walletInfo.balance).toFixed(4)}
                  </span>
                  <span className="text-2xl text-dark-400 mb-1.5 font-medium">
                    {network?.currency || 'ETH'}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-dark-500 text-lg">
                    ≈ ${walletInfo.balanceUSD.toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                  </span>
                  <span className="flex items-center gap-1 text-risk-low text-sm">
                    <TrendingUp className="w-4 h-4" />
                    +2.4%
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-4">
                <button
                  onClick={() => setShowSendModal(true)}
                  className="flex-1 py-4 bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold rounded-2xl transition-all duration-300 flex items-center justify-center gap-3 shadow-lg shadow-primary-500/30 hover:shadow-primary-500/40 transform hover:-translate-y-0.5"
                >
                  <Send className="w-5 h-5" />
                  Send
                </button>
                <button className="flex-1 py-4 bg-dark-700 hover:bg-dark-600 text-white font-semibold rounded-2xl transition-all duration-300 flex items-center justify-center gap-3 border border-dark-600 hover:border-dark-500 transform hover:-translate-y-0.5">
                  <ArrowDownLeft className="w-5 h-5" />
                  Receive
                </button>
                <button className="p-4 bg-dark-700 hover:bg-dark-600 text-dark-400 hover:text-white rounded-2xl transition-all duration-300 border border-dark-600 hover:border-dark-500">
                  <QrCode className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Token Balances */}
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Coins className="w-5 h-5 text-primary-400" />
                Token Balances
              </h3>
              <button 
                onClick={loadTokenBalances}
                className="text-sm text-dark-400 hover:text-white transition-colors flex items-center gap-1"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingTokens ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            
            {isLoadingTokens ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-primary-400" />
              </div>
            ) : tokenBalances.length > 0 ? (
              <div className="space-y-2">
                {tokenBalances.map((token, index) => (
                  <div key={index} className="flex items-center justify-between p-4 bg-dark-900/50 rounded-xl hover:bg-dark-700/50 transition-all duration-200">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-primary-500/20 to-cyan-500/20 rounded-xl flex items-center justify-center">
                        <span className="text-sm font-bold text-primary-400">{token.symbol.slice(0, 2)}</span>
                      </div>
                      <div>
                        <span className="text-white font-medium">{token.symbol}</span>
                        <p className="text-dark-500 text-xs">{token.name}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-white font-medium">{parseFloat(token.balanceFormatted).toFixed(4)}</span>
                      <p className="text-dark-500 text-xs">≈ $0.00</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Coins className="w-12 h-12 mx-auto text-dark-600 mb-3" />
                <p className="text-dark-500">No tokens found on this network</p>
                <p className="text-dark-600 text-sm mt-1">Tokens will appear here once detected</p>
              </div>
            )}
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Risk Score */}
            <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6 hover:border-dark-600 transition-all duration-300">
              <div className="flex items-center gap-3 mb-4">
                <div className={`p-2.5 rounded-xl ${walletInfo.riskScore > 50 ? 'bg-risk-high/20' : 'bg-risk-low/20'}`}>
                  <Shield className={`w-5 h-5 ${walletInfo.riskScore > 50 ? 'text-risk-high' : 'text-risk-low'}`} />
                </div>
                <span className="text-dark-400 font-medium">Risk Score</span>
              </div>
              <div className="flex items-end gap-2">
                <span className={`text-3xl font-bold ${walletInfo.riskScore > 50 ? 'text-risk-high' : 'text-risk-low'}`}>
                  {walletInfo.riskScore.toFixed(0)}
                </span>
                <span className="text-dark-500 mb-1">/ 100</span>
              </div>
              <div className="mt-4 h-2 bg-dark-700 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${
                    walletInfo.riskScore > 70 ? 'bg-gradient-to-r from-risk-high to-risk-critical' :
                    walletInfo.riskScore > 40 ? 'bg-gradient-to-r from-risk-medium to-risk-high' : 
                    'bg-gradient-to-r from-risk-low to-accent-cyan'
                  }`}
                  style={{ width: `${walletInfo.riskScore}%` }}
                />
              </div>
            </div>

            {/* Transaction Count */}
            <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6 hover:border-dark-600 transition-all duration-300">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 bg-primary-500/20 rounded-xl">
                  <Zap className="w-5 h-5 text-primary-400" />
                </div>
                <span className="text-dark-400 font-medium">Transactions</span>
              </div>
              <span className="text-3xl font-bold text-white">{walletInfo.transactionCount}</span>
              <p className="text-dark-500 text-sm mt-2">Total on-chain transactions</p>
            </div>

            {/* Network Info */}
            <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6 hover:border-dark-600 transition-all duration-300">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 bg-cyan-500/20 rounded-xl">
                  <Globe className="w-5 h-5 text-cyan-400" />
                </div>
                <span className="text-dark-400 font-medium">Network</span>
              </div>
              <span className="text-3xl font-bold text-white">{walletInfo.network}</span>
              <p className="text-dark-500 text-sm mt-2">Chain ID: {walletInfo.chainId}</p>
            </div>
          </div>

          {/* Recent Transactions */}
          <div className="bg-dark-800/80 backdrop-blur-sm rounded-2xl border border-dark-700/50 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5 text-cyan-400" />
              Recent Transactions
            </h3>
            <div className="space-y-3">
              {transactions.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-4 bg-dark-700 rounded-2xl flex items-center justify-center">
                    <ArrowUpRight className="w-8 h-8 text-dark-500" />
                  </div>
                  <p className="text-dark-500">No transactions found</p>
                </div>
              ) : (
                transactions.map((tx, index) => (
                  <div 
                    key={index} 
                    className="flex items-center justify-between p-4 bg-dark-900/50 rounded-xl hover:bg-dark-700/50 transition-all duration-200 group cursor-pointer"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`p-2.5 rounded-xl ${tx.type === 'send' ? 'bg-risk-high/20' : 'bg-risk-low/20'}`}>
                        {tx.type === 'send' ? (
                          <ArrowUpRight className="w-5 h-5 text-risk-high" />
                        ) : (
                          <ArrowDownLeft className="w-5 h-5 text-risk-low" />
                        )}
                      </div>
                      <div>
                        <span className="text-white font-medium">
                          {tx.type === 'send' ? 'Sent' : 'Received'}
                        </span>
                        <p className="text-dark-500 text-sm font-mono">
                          {tx.type === 'send' 
                            ? `To: ${blockchainService.formatAddress(tx.to, 6)}`
                            : `From: ${blockchainService.formatAddress(tx.from, 6)}`
                          }
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`font-semibold ${tx.type === 'send' ? 'text-risk-high' : 'text-risk-low'}`}>
                        {tx.type === 'send' ? '-' : '+'}{tx.value} {tx.currency}
                      </span>
                      <p className="text-dark-500 text-sm">
                        {new Date(tx.timestamp).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Send Modal */}
      {showSendModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-dark-800 rounded-3xl border border-dark-700 w-full max-w-md p-8 shadow-2xl animate-slideUp">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                <div className="p-2 bg-primary-500/20 rounded-xl">
                  <Send className="w-5 h-5 text-primary-400" />
                </div>
                Send Transaction
              </h3>
              <button 
                onClick={() => { setShowSendModal(false); setTxResult(null); setSelectedToken(null); }}
                className="p-2 text-dark-400 hover:text-white hover:bg-dark-700 rounded-xl transition-all duration-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {txResult ? (
              <div className="text-center py-6">
                {txResult.success ? (
                  <>
                    <div className="w-20 h-20 mx-auto mb-6 bg-risk-low/20 rounded-full flex items-center justify-center animate-bounce">
                      <CheckCircle className="w-10 h-10 text-risk-low" />
                    </div>
                    <h4 className="text-2xl font-bold text-white mb-2">Transaction Sent!</h4>
                    <p className="text-dark-400 mb-6">Your transaction has been submitted to the network</p>
                    <a 
                      href={blockchainService.getExplorerUrl(txResult.hash || '', 'tx')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-primary-400 hover:text-primary-300 text-sm"
                    >
                      View on Explorer <ExternalLink className="w-4 h-4" />
                    </a>
                  </>
                ) : (
                  <>
                    <div className="w-20 h-20 mx-auto mb-6 bg-risk-high/20 rounded-full flex items-center justify-center">
                      <XCircle className="w-10 h-10 text-risk-high" />
                    </div>
                    <h4 className="text-2xl font-bold text-white mb-2">Transaction Failed</h4>
                    <p className="text-risk-high text-sm">{txResult.error}</p>
                  </>
                )}
                <button
                  onClick={() => { setShowSendModal(false); setTxResult(null); }}
                  className="mt-8 px-8 py-3 bg-dark-700 hover:bg-dark-600 text-white rounded-xl transition-all duration-200"
                >
                  Close
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Token Selector */}
                <div>
                  <label className="block text-sm text-dark-400 mb-2 font-medium">Asset</label>
                  <div className="relative">
                    <button
                      onClick={() => setShowTokenSelector(!showTokenSelector)}
                      className="w-full flex items-center justify-between bg-dark-900 border border-dark-700 rounded-xl px-4 py-3.5 text-white hover:border-dark-600 transition-all duration-200"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-primary-500/20 rounded-lg flex items-center justify-center">
                          <span className="text-xs font-bold text-primary-400">
                            {selectedToken?.symbol.slice(0, 2) || network?.currency.slice(0, 2) || 'ET'}
                          </span>
                        </div>
                        <span className="font-medium">{selectedToken?.symbol || network?.currency || 'ETH'}</span>
                      </div>
                      <ChevronDown className={`w-5 h-5 text-dark-400 transition-transform duration-200 ${showTokenSelector ? 'rotate-180' : ''}`} />
                    </button>
                    
                    {showTokenSelector && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-dark-900 border border-dark-700 rounded-xl overflow-hidden z-10 animate-slideDown">
                        <button
                          onClick={() => { setSelectedToken(null); setShowTokenSelector(false); }}
                          className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-dark-700 transition-colors ${!selectedToken ? 'bg-primary-500/10' : ''}`}
                        >
                          <div className="w-8 h-8 bg-primary-500/20 rounded-lg flex items-center justify-center">
                            <span className="text-xs font-bold text-primary-400">{network?.currency.slice(0, 2)}</span>
                          </div>
                          <span className="text-white">{network?.currency} (Native)</span>
                        </button>
                        {availableTokens.map((token, index) => (
                          <button
                            key={index}
                            onClick={() => { setSelectedToken(token); setShowTokenSelector(false); }}
                            className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-dark-700 transition-colors ${selectedToken?.address === token.address ? 'bg-primary-500/10' : ''}`}
                          >
                            <div className="w-8 h-8 bg-dark-700 rounded-lg flex items-center justify-center">
                              <span className="text-xs font-bold text-dark-300">{token.symbol.slice(0, 2)}</span>
                            </div>
                            <div className="text-left">
                              <span className="text-white">{token.symbol}</span>
                              <p className="text-dark-500 text-xs">{token.name}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Recipient */}
                <div>
                  <label className="block text-sm text-dark-400 mb-2 font-medium">Recipient Address</label>
                  <input
                    type="text"
                    value={sendTo}
                    onChange={(e) => setSendTo(e.target.value)}
                    placeholder="0x..."
                    className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3.5 text-white font-mono text-sm focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
                  />
                </div>

                {/* Amount */}
                <div>
                  <label className="block text-sm text-dark-400 mb-2 font-medium">
                    Amount ({selectedToken?.symbol || network?.currency || 'ETH'})
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      value={sendAmount}
                      onChange={(e) => setSendAmount(e.target.value)}
                      placeholder="0.0"
                      step="0.0001"
                      className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3.5 text-white text-lg focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
                    />
                    <button 
                      onClick={() => setSendAmount(walletInfo?.balance || '0')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs text-primary-400 hover:text-primary-300 bg-primary-500/10 hover:bg-primary-500/20 rounded-lg transition-all duration-200"
                    >
                      MAX
                    </button>
                  </div>
                  {!selectedToken && walletInfo && (
                    <p className="text-dark-500 text-xs mt-2">
                      Available: {parseFloat(walletInfo.balance).toFixed(4)} {network?.currency || 'ETH'}
                    </p>
                  )}
                </div>

                <button
                  onClick={handleSendTransaction}
                  disabled={isSending || !sendTo || !sendAmount}
                  className="w-full py-4 bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 disabled:from-dark-700 disabled:to-dark-700 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-300 flex items-center justify-center gap-3 shadow-lg shadow-primary-500/30 disabled:shadow-none"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5" />
                      Send Transaction
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Click outside to close dropdowns */}
      {(showNetworkSelector || showTokenSelector) && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => { setShowNetworkSelector(false); setShowTokenSelector(false); }}
        />
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }
        .animate-slideUp { animation: slideUp 0.3s ease-out; }
        .animate-slideDown { animation: slideDown 0.2s ease-out; }
        .animate-shake { animation: shake 0.5s ease-out; }
      `}</style>
    </div>
  );
};

export default WalletPage;
