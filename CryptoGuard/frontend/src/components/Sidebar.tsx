import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  Brain,
  Target,
  Network,
  FileText,
  Shield,
  Settings,
  HelpCircle,
  Wallet,
  ChevronLeft,
  ChevronRight,
  Activity
} from 'lucide-react';
import blockchainService from '../services/blockchain';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard', badge: null },
  { path: '/live', icon: Activity, label: 'Live Monitoring', badge: 'LIVE' },
  { path: '/wallet', icon: Wallet, label: 'Wallet', badge: 'NEW' },
  { path: '/detection', icon: Search, label: 'Detection', badge: null },
  { path: '/prediction', icon: Target, label: 'Prediction', badge: null },
  { path: '/visualization', icon: Network, label: 'Visualization', badge: null },
  { path: '/training', icon: Brain, label: 'Training', badge: null },
  { path: '/reports', icon: FileText, label: 'Reports', badge: null },
];

const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [walletConnected, setWalletConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);

  useEffect(() => {
    // Check wallet connection status
    const checkWallet = () => {
      if (blockchainService.isConnected()) {
        setWalletConnected(true);
        setWalletAddress(blockchainService.getAccount());
      }
    };

    checkWallet();

    // Listen for wallet events
    blockchainService.on('connect', (info) => {
      setWalletConnected(true);
      setWalletAddress(info.address);
    });

    blockchainService.on('disconnect', () => {
      setWalletConnected(false);
      setWalletAddress(null);
    });

    blockchainService.on('accountChange', (info) => {
      setWalletAddress(info.address);
    });
  }, []);

  return (
    <aside className={`${isCollapsed ? 'w-20' : 'w-72'} bg-gradient-to-b from-dark-900 via-dark-900 to-dark-950 border-r border-dark-700/50 flex flex-col transition-all duration-300 relative`}>
      {/* Collapse Toggle */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="absolute -right-3 top-20 w-6 h-6 bg-dark-800 border border-dark-600 rounded-full flex items-center justify-center text-dark-400 hover:text-white hover:bg-dark-700 transition-colors z-10"
      >
        {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
      </button>

      {/* Logo */}
      <div className={`p-6 border-b border-dark-700/50 ${isCollapsed ? 'px-4' : ''}`}>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-primary-500 via-primary-600 to-cyan-500 rounded-xl flex items-center justify-center shadow-lg shadow-primary-500/30 flex-shrink-0">
            <Shield className="w-7 h-7 text-white" />
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <h1 className="text-xl font-bold bg-gradient-to-r from-primary-400 via-cyan-400 to-primary-400 bg-clip-text text-transparent">
                CryptoGuard
              </h1>
              <p className="text-xs text-dark-500">AML Detection Platform</p>
            </div>
          )}
        </div>
      </div>

      {/* Wallet Status Card */}
      {!isCollapsed && (
        <div className="mx-4 mt-4">
          <div className={`p-4 rounded-xl border ${walletConnected ? 'bg-gradient-to-r from-primary-600/10 to-cyan-600/10 border-primary-500/30' : 'bg-dark-800/50 border-dark-700'}`}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${walletConnected ? 'bg-primary-500/20' : 'bg-dark-700'}`}>
                <Wallet className={`w-5 h-5 ${walletConnected ? 'text-primary-400' : 'text-dark-500'}`} />
              </div>
              <div className="flex-1 min-w-0">
                <span className={`text-sm font-medium ${walletConnected ? 'text-white' : 'text-dark-400'}`}>
                  {walletConnected ? 'Connected' : 'Not Connected'}
                </span>
                {walletAddress && (
                  <p className="text-xs text-dark-500 font-mono truncate">
                    {blockchainService.formatAddress(walletAddress, 6)}
                  </p>
                )}
              </div>
              <div className={`w-2 h-2 rounded-full ${walletConnected ? 'bg-risk-low animate-pulse' : 'bg-dark-600'}`}></div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 py-6 overflow-y-auto">
        <div className={`${isCollapsed ? 'px-2' : 'px-3'} space-y-1`}>
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `group flex items-center gap-3 ${isCollapsed ? 'justify-center px-3' : 'px-4'} py-3 rounded-xl transition-all duration-200 relative ${
                  isActive
                    ? 'bg-gradient-to-r from-primary-600/20 to-primary-600/5 text-white'
                    : 'text-dark-400 hover:text-white hover:bg-dark-800/50'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-gradient-to-b from-primary-400 to-cyan-400 rounded-r-full"></div>
                  )}
                  <div className={`p-2 rounded-lg transition-colors ${isActive ? 'bg-primary-500/20' : 'group-hover:bg-dark-700'}`}>
                    <item.icon className={`w-5 h-5 ${isActive ? 'text-primary-400' : ''}`} />
                  </div>
                  {!isCollapsed && (
                    <>
                      <span className="font-medium flex-1">{item.label}</span>
                      {item.badge && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-gradient-to-r from-primary-500 to-cyan-500 text-white rounded-full">
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Bottom Section */}
      <div className={`p-4 border-t border-dark-700/50 space-y-1 ${isCollapsed ? 'px-2' : ''}`}>
        <button className={`w-full flex items-center gap-3 ${isCollapsed ? 'justify-center px-3' : 'px-4'} py-2.5 text-dark-400 hover:text-white hover:bg-dark-800/50 rounded-xl transition-colors`}>
          <Settings className="w-5 h-5" />
          {!isCollapsed && <span className="font-medium">Settings</span>}
        </button>
        <button className={`w-full flex items-center gap-3 ${isCollapsed ? 'justify-center px-3' : 'px-4'} py-2.5 text-dark-400 hover:text-white hover:bg-dark-800/50 rounded-xl transition-colors`}>
          <HelpCircle className="w-5 h-5" />
          {!isCollapsed && <span className="font-medium">Help & Support</span>}
        </button>
      </div>

      {/* Status Indicator */}
      <div className={`p-4 border-t border-dark-700/50 ${isCollapsed ? 'px-2' : ''}`}>
        <div className={`flex items-center gap-2 ${isCollapsed ? 'justify-center' : ''}`}>
          <div className="w-2 h-2 bg-risk-low rounded-full animate-pulse shadow-lg shadow-risk-low/50"></div>
          {!isCollapsed && (
            <span className="text-xs text-dark-500">All systems operational</span>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
