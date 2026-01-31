import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Bell, 
  Search, 
  ChevronDown, 
  Wallet,
  ExternalLink,
  LogOut,
  Settings,
  Activity
} from 'lucide-react';
import blockchainService, { WalletInfo } from '../services/blockchain';

const Header: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [walletInfo, setWalletInfo] = useState<WalletInfo | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Get page title based on route
  const getPageTitle = () => {
    const routes: Record<string, string> = {
      '/': 'Dashboard',
      '/wallet': 'Wallet',
      '/detection': 'Pattern Detection',
      '/prediction': 'Risk Prediction',
      '/visualization': 'Network Visualization',
      '/training': 'Model Training',
      '/reports': 'Reports'
    };
    return routes[location.pathname] || 'Dashboard';
  };

  useEffect(() => {
    // Check if wallet is already connected
    if (blockchainService.isConnected()) {
      const account = blockchainService.getAccount();
      if (account) {
        blockchainService.getWalletInfo(account).then(setWalletInfo);
      }
    }

    // Listen for wallet events
    blockchainService.on('connect', (info: WalletInfo) => setWalletInfo(info));
    blockchainService.on('disconnect', () => setWalletInfo(null));
    blockchainService.on('accountChange', (info: WalletInfo) => setWalletInfo(info));
  }, []);

  const connectWallet = async () => {
    setIsConnecting(true);
    try {
      const info = await blockchainService.connect();
      setWalletInfo(info);
    } catch (error) {
      console.error('Failed to connect:', error);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnectWallet = () => {
    blockchainService.disconnect();
    setWalletInfo(null);
    setShowUserMenu(false);
  };

  const notifications = [
    { id: 1, type: 'alert', message: 'High-risk pattern detected in 0x7a2F...', time: '5m ago', read: false },
    { id: 2, type: 'info', message: 'Model training completed successfully', time: '1h ago', read: false },
    { id: 3, type: 'warning', message: '3 new suspicious transactions flagged', time: '2h ago', read: true },
  ];

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <header className="h-16 bg-dark-900/80 backdrop-blur-xl border-b border-dark-700/50 flex items-center justify-between px-6 sticky top-0 z-40">
      {/* Left Section - Page Title */}
      <div className="flex items-center gap-4">
        <div>
          <h2 className="text-xl font-semibold text-white">{getPageTitle()}</h2>
          <div className="flex items-center gap-2 text-xs text-dark-500">
            <Activity className="w-3 h-3" />
            <span>Real-time monitoring active</span>
          </div>
        </div>
      </div>

      {/* Center - Search Bar */}
      <div className="flex-1 max-w-xl mx-8">
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-500 group-focus-within:text-primary-400 transition-colors" />
          <input
            type="text"
            placeholder="Search wallets, transactions, patterns..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-dark-800/50 border border-dark-700 rounded-xl pl-12 pr-4 py-2.5 text-sm text-white placeholder-dark-500 focus:outline-none focus:border-primary-500 focus:bg-dark-800 transition-all"
          />
          <kbd className="absolute right-4 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[10px] text-dark-500 bg-dark-700 rounded border border-dark-600">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-3">
        {/* Network Status */}
        <div className="hidden lg:flex items-center gap-2 px-4 py-2 bg-dark-800/50 rounded-xl border border-dark-700">
          <div className="w-2 h-2 bg-risk-low rounded-full animate-pulse shadow-lg shadow-risk-low/50"></div>
          <span className="text-xs text-dark-300 font-medium">Live</span>
          <div className="w-px h-4 bg-dark-600"></div>
          <span className="text-xs text-dark-500">
            {walletInfo ? blockchainService.getNetworkInfo()?.name || 'Unknown' : 'Not Connected'}
          </span>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button 
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative p-2.5 text-dark-400 hover:text-white hover:bg-dark-800 rounded-xl transition-all"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-risk-high text-[10px] font-bold text-white rounded-full flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-dark-800 rounded-xl border border-dark-700 shadow-2xl overflow-hidden z-50">
              <div className="p-4 border-b border-dark-700 flex items-center justify-between">
                <h3 className="font-semibold text-white">Notifications</h3>
                <span className="text-xs text-primary-400 cursor-pointer hover:underline">Mark all read</span>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifications.map((notification) => (
                  <div 
                    key={notification.id}
                    className={`p-4 border-b border-dark-700/50 hover:bg-dark-700/50 cursor-pointer transition-colors ${!notification.read ? 'bg-dark-700/30' : ''}`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-2 h-2 mt-2 rounded-full flex-shrink-0 ${
                        notification.type === 'alert' ? 'bg-risk-high' :
                        notification.type === 'warning' ? 'bg-risk-medium' : 'bg-primary-400'
                      }`}></div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-white truncate">{notification.message}</p>
                        <span className="text-xs text-dark-500">{notification.time}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-3 border-t border-dark-700 text-center">
                <button className="text-sm text-primary-400 hover:underline">View all notifications</button>
              </div>
            </div>
          )}
        </div>

        {/* Wallet Connection / User Menu */}
        {walletInfo ? (
          <div className="relative">
            <button 
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-3 px-3 py-2 bg-gradient-to-r from-primary-600/20 to-cyan-600/20 rounded-xl border border-primary-500/30 hover:border-primary-500/50 transition-all"
            >
              <div className="w-8 h-8 bg-gradient-to-br from-primary-500 to-cyan-500 rounded-lg flex items-center justify-center">
                <Wallet className="w-4 h-4 text-white" />
              </div>
              <div className="text-left hidden sm:block">
                <span className="text-sm text-white font-medium font-mono">
                  {blockchainService.formatAddress(walletInfo.address, 4)}
                </span>
                <p className="text-[10px] text-dark-400">
                  {parseFloat(walletInfo.balance).toFixed(4)} ETH
                </p>
              </div>
              <ChevronDown className="w-4 h-4 text-dark-400" />
            </button>

            {/* User Menu Dropdown */}
            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-dark-800 rounded-xl border border-dark-700 shadow-2xl overflow-hidden z-50">
                <div className="p-4 border-b border-dark-700">
                  <p className="text-sm text-white font-medium">Connected Wallet</p>
                  <p className="text-xs text-dark-400 font-mono mt-1">
                    {blockchainService.formatAddress(walletInfo.address, 8)}
                  </p>
                </div>
                <div className="p-2">
                  <button 
                    onClick={() => { navigate('/wallet'); setShowUserMenu(false); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-dark-300 hover:text-white hover:bg-dark-700 rounded-lg transition-colors"
                  >
                    <Wallet className="w-4 h-4" />
                    <span className="text-sm">Wallet</span>
                  </button>
                  <a 
                    href={blockchainService.getExplorerUrl(walletInfo.address, 'address')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-dark-300 hover:text-white hover:bg-dark-700 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span className="text-sm">View on Explorer</span>
                  </a>
                  <button 
                    onClick={() => { 
                      // Open settings modal or navigate
                      alert('Settings panel coming soon! Configure network, notifications, and preferences.');
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-dark-300 hover:text-white hover:bg-dark-700 rounded-lg transition-colors"
                  >
                    <Settings className="w-4 h-4" />
                    <span className="text-sm">Settings</span>
                  </button>
                </div>
                <div className="p-2 border-t border-dark-700">
                  <button 
                    onClick={disconnectWallet}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-risk-high hover:bg-risk-high/10 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="text-sm">Disconnect</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={connectWallet}
            disabled={isConnecting}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-medium rounded-xl transition-all shadow-lg shadow-orange-500/20"
          >
            {isConnecting ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 318.6 318.6">
                  <path fill="white" d="M274.1 35.5l-99.5 73.9L193 65.8z"/>
                  <path fill="#E2761B" d="M44.4 35.5l98.7 74.6-17.5-44.3zm193.9 171.3l-26.5 40.6 56.7 15.6 16.3-55.3z"/>
                </svg>
                <span className="hidden sm:inline">Connect</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Click outside to close dropdowns */}
      {(showNotifications || showUserMenu) && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => { setShowNotifications(false); setShowUserMenu(false); }}
        />
      )}
    </header>
  );
};

export default Header;
