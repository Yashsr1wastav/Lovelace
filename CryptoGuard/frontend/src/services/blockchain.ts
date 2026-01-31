import { ethers } from 'ethers';

// Types
export interface WalletInfo {
  address: string;
  balance: string;
  balanceUSD: number;
  riskScore: number;
  isFlagged: boolean;
  transactionCount: number;
  network: string;
  chainId: number;
}

export interface TokenInfo {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
  balance: string;
  balanceFormatted: string;
  logoUrl?: string;
  priceUSD?: number;
}

export interface TransactionRequest {
  to: string;
  value: string;
  data?: string;
  tokenAddress?: string;
  tokenDecimals?: number;
}

export interface TransactionResult {
  success: boolean;
  hash?: string;
  error?: string;
  gasUsed?: string;
  blockNumber?: number;
}

export interface NetworkInfo {
  name: string;
  chainId: number;
  currency: string;
  explorerUrl: string;
  rpcUrl?: string;
  iconColor?: string;
}

// ERC-20 ABI for token transfers
const ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
];

// Popular tokens on various networks
export const POPULAR_TOKENS: Record<number, TokenInfo[]> = {
  1: [
    { symbol: 'USDT', name: 'Tether USD', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'USDC', name: 'USD Coin', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'WETH', name: 'Wrapped Ether', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18, balance: '0', balanceFormatted: '0' },
    { symbol: 'LINK', name: 'Chainlink', address: '0x514910771AF9Ca656af840dff83E8264EcF986CA', decimals: 18, balance: '0', balanceFormatted: '0' },
    { symbol: 'UNI', name: 'Uniswap', address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', decimals: 18, balance: '0', balanceFormatted: '0' },
  ],
  11155111: [
    { symbol: 'LINK', name: 'Chainlink', address: '0x779877A7B0D9E8603169DdbD7836e478b4624789', decimals: 18, balance: '0', balanceFormatted: '0' },
  ],
  137: [
    { symbol: 'USDT', name: 'Tether USD', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'USDC', name: 'USD Coin', address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'WMATIC', name: 'Wrapped Matic', address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', decimals: 18, balance: '0', balanceFormatted: '0' },
  ],
  56: [
    { symbol: 'USDT', name: 'Tether USD', address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18, balance: '0', balanceFormatted: '0' },
    { symbol: 'USDC', name: 'USD Coin', address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18, balance: '0', balanceFormatted: '0' },
    { symbol: 'BUSD', name: 'Binance USD', address: '0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56', decimals: 18, balance: '0', balanceFormatted: '0' },
  ],
  42161: [
    { symbol: 'USDT', name: 'Tether USD', address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'USDC', name: 'USD Coin', address: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'ARB', name: 'Arbitrum', address: '0x912CE59144191C1204E64559FE8253a0e49E6548', decimals: 18, balance: '0', balanceFormatted: '0' },
  ],
  10: [
    { symbol: 'USDT', name: 'Tether USD', address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'USDC', name: 'USD Coin', address: '0x7F5c764cBc14f9669B88837ca1490cCa17c31607', decimals: 6, balance: '0', balanceFormatted: '0' },
    { symbol: 'OP', name: 'Optimism', address: '0x4200000000000000000000000000000000000042', decimals: 18, balance: '0', balanceFormatted: '0' },
  ],
};

const NETWORKS: Record<number, NetworkInfo> = {
  1: { name: 'Ethereum', chainId: 1, currency: 'ETH', explorerUrl: 'https://etherscan.io', iconColor: '#627EEA' },
  5: { name: 'Goerli', chainId: 5, currency: 'ETH', explorerUrl: 'https://goerli.etherscan.io', iconColor: '#627EEA' },
  11155111: { name: 'Sepolia', chainId: 11155111, currency: 'ETH', explorerUrl: 'https://sepolia.etherscan.io', iconColor: '#627EEA' },
  137: { name: 'Polygon', chainId: 137, currency: 'MATIC', explorerUrl: 'https://polygonscan.com', iconColor: '#8247E5' },
  80001: { name: 'Mumbai', chainId: 80001, currency: 'MATIC', explorerUrl: 'https://mumbai.polygonscan.com', iconColor: '#8247E5' },
  42161: { name: 'Arbitrum', chainId: 42161, currency: 'ETH', explorerUrl: 'https://arbiscan.io', iconColor: '#28A0F0' },
  10: { name: 'Optimism', chainId: 10, currency: 'ETH', explorerUrl: 'https://optimistic.etherscan.io', iconColor: '#FF0420' },
  56: { name: 'BNB Chain', chainId: 56, currency: 'BNB', explorerUrl: 'https://bscscan.com', iconColor: '#F3BA2F' },
  43114: { name: 'Avalanche', chainId: 43114, currency: 'AVAX', explorerUrl: 'https://snowtrace.io', iconColor: '#E84142' },
  250: { name: 'Fantom', chainId: 250, currency: 'FTM', explorerUrl: 'https://ftmscan.com', iconColor: '#1969FF' },
  8453: { name: 'Base', chainId: 8453, currency: 'ETH', explorerUrl: 'https://basescan.org', iconColor: '#0052FF' },
};

type WalletEventType = 'connect' | 'disconnect' | 'accountChange' | 'chainChange' | 'error';
type WalletEventCallback = (data: any) => void;

class BlockchainService {
  private provider: ethers.BrowserProvider | null = null;
  private signer: ethers.Signer | null = null;
  private account: string | null = null;
  private chainId: number | null = null;
  private listeners: Map<WalletEventType, WalletEventCallback[]> = new Map();
  private tokenBalances: Map<string, TokenInfo> = new Map();

  constructor() {
    ['connect', 'disconnect', 'accountChange', 'chainChange', 'error'].forEach(event => {
      this.listeners.set(event as WalletEventType, []);
    });
  }

  isMetaMaskInstalled(): boolean {
    return typeof window !== 'undefined' && typeof (window as any).ethereum !== 'undefined';
  }

  isConnected(): boolean {
    return this.account !== null && this.provider !== null;
  }

  getAccount(): string | null {
    return this.account;
  }

  getChainId(): number | null {
    return this.chainId;
  }

  getNetworkInfo(): NetworkInfo | null {
    if (!this.chainId) return null;
    return NETWORKS[this.chainId] || {
      name: `Chain ${this.chainId}`,
      chainId: this.chainId,
      currency: 'ETH',
      explorerUrl: '',
      iconColor: '#6366f1'
    };
  }

  getAllNetworks(): NetworkInfo[] {
    return Object.values(NETWORKS);
  }

  on(event: WalletEventType, callback: WalletEventCallback): void {
    const callbacks = this.listeners.get(event) || [];
    callbacks.push(callback);
    this.listeners.set(event, callbacks);
  }

  off(event: WalletEventType, callback: WalletEventCallback): void {
    const callbacks = this.listeners.get(event) || [];
    const index = callbacks.indexOf(callback);
    if (index > -1) callbacks.splice(index, 1);
  }

  private emit(event: WalletEventType, data: any): void {
    const callbacks = this.listeners.get(event) || [];
    callbacks.forEach(cb => cb(data));
  }

  async connect(): Promise<WalletInfo> {
    if (!this.isMetaMaskInstalled()) {
      throw new Error('MetaMask is not installed. Please install MetaMask to continue.');
    }

    try {
      const ethereum = (window as any).ethereum;
      const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
      
      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts found. Please unlock MetaMask.');
      }

      this.provider = new ethers.BrowserProvider(ethereum);
      this.signer = await this.provider.getSigner();
      this.account = accounts[0];

      const network = await this.provider.getNetwork();
      this.chainId = Number(network.chainId);

      const walletInfo = await this.getWalletInfo(this.account!);
      this.setupEventListeners();
      this.emit('connect', walletInfo);
      return walletInfo;
    } catch (error: any) {
      this.emit('error', error);
      throw error;
    }
  }

  disconnect(): void {
    this.provider = null;
    this.signer = null;
    this.account = null;
    this.chainId = null;
    this.tokenBalances.clear();
    this.emit('disconnect', null);
  }

  private setupEventListeners(): void {
    if (!this.isMetaMaskInstalled()) return;

    const ethereum = (window as any).ethereum;

    ethereum.on('accountsChanged', async (accounts: string[]) => {
      if (accounts.length === 0) {
        this.disconnect();
      } else {
        this.account = accounts[0];
        const walletInfo = await this.getWalletInfo(this.account);
        this.emit('accountChange', walletInfo);
      }
    });

    ethereum.on('chainChanged', async (chainIdHex: string) => {
      this.chainId = parseInt(chainIdHex, 16);
      this.tokenBalances.clear();
      if (this.account) {
        this.provider = new ethers.BrowserProvider((window as any).ethereum);
        this.signer = await this.provider.getSigner();
        const walletInfo = await this.getWalletInfo(this.account);
        this.emit('chainChange', { chainId: this.chainId, wallet: walletInfo });
      }
    });

    ethereum.on('disconnect', () => {
      this.disconnect();
    });
  }

  async getWalletInfo(address: string): Promise<WalletInfo> {
    if (!this.provider) {
      throw new Error('Not connected to wallet');
    }

    try {
      const balance = await this.provider.getBalance(address);
      const txCount = await this.provider.getTransactionCount(address);
      const network = await this.provider.getNetwork();
      const networkInfo = NETWORKS[Number(network.chainId)] || { name: 'Unknown', currency: 'ETH' };
      const riskScore = Math.min(100, txCount * 2 + Math.random() * 20);

      return {
        address,
        balance: ethers.formatEther(balance),
        balanceUSD: parseFloat(ethers.formatEther(balance)) * 2500,
        riskScore,
        isFlagged: riskScore > 70,
        transactionCount: txCount,
        network: networkInfo.name,
        chainId: Number(network.chainId)
      };
    } catch (error: any) {
      throw new Error(`Failed to get wallet info: ${error.message}`);
    }
  }

  async getTokenBalance(tokenAddress: string, walletAddress?: string): Promise<TokenInfo | null> {
    if (!this.provider) return null;
    
    const address = walletAddress || this.account;
    if (!address) return null;

    try {
      const contract = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);
      const [balance, decimals, symbol, name] = await Promise.all([
        contract.balanceOf(address),
        contract.decimals(),
        contract.symbol(),
        contract.name()
      ]);

      const balanceFormatted = ethers.formatUnits(balance, decimals);
      
      const tokenInfo: TokenInfo = {
        symbol,
        name,
        address: tokenAddress,
        decimals: Number(decimals),
        balance: balance.toString(),
        balanceFormatted
      };

      this.tokenBalances.set(tokenAddress.toLowerCase(), tokenInfo);
      return tokenInfo;
    } catch (error) {
      console.error('Error getting token balance:', error);
      return null;
    }
  }

  async getAllTokenBalances(): Promise<TokenInfo[]> {
    if (!this.chainId || !this.account) return [];

    const tokens = POPULAR_TOKENS[this.chainId] || [];
    const balances: TokenInfo[] = [];

    for (const token of tokens) {
      const info = await this.getTokenBalance(token.address);
      if (info) {
        balances.push(info);
      }
    }

    return balances;
  }

  getAvailableTokens(): TokenInfo[] {
    if (!this.chainId) return [];
    return POPULAR_TOKENS[this.chainId] || [];
  }

  async sendTransaction(request: TransactionRequest): Promise<TransactionResult> {
    if (!this.signer) {
      throw new Error('Not connected to wallet');
    }

    try {
      if (!ethers.isAddress(request.to)) {
        throw new Error('Invalid recipient address');
      }

      if (request.tokenAddress) {
        return await this.sendTokenTransaction(request);
      }

      const value = ethers.parseEther(request.value);
      const tx = await this.signer.sendTransaction({
        to: request.to,
        value,
        data: request.data || '0x'
      });

      const receipt = await tx.wait();

      return {
        success: receipt?.status === 1,
        hash: tx.hash,
        gasUsed: receipt?.gasUsed.toString(),
        blockNumber: receipt?.blockNumber
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Transaction failed'
      };
    }
  }

  async sendTokenTransaction(request: TransactionRequest): Promise<TransactionResult> {
    if (!this.signer || !request.tokenAddress) {
      throw new Error('Not connected to wallet or token address missing');
    }

    try {
      if (!ethers.isAddress(request.to)) {
        throw new Error('Invalid recipient address');
      }

      const contract = new ethers.Contract(request.tokenAddress, ERC20_ABI, this.signer);
      const decimals = request.tokenDecimals || (await contract.decimals());
      const amount = ethers.parseUnits(request.value, decimals);

      const tx = await contract.transfer(request.to, amount);
      const receipt = await tx.wait();

      return {
        success: receipt?.status === 1,
        hash: tx.hash,
        gasUsed: receipt?.gasUsed.toString(),
        blockNumber: receipt?.blockNumber
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Token transfer failed'
      };
    }
  }

  async approveToken(tokenAddress: string, spenderAddress: string, amount: string): Promise<TransactionResult> {
    if (!this.signer) {
      throw new Error('Not connected to wallet');
    }

    try {
      const contract = new ethers.Contract(tokenAddress, ERC20_ABI, this.signer);
      const decimals = await contract.decimals();
      const approveAmount = ethers.parseUnits(amount, decimals);

      const tx = await contract.approve(spenderAddress, approveAmount);
      const receipt = await tx.wait();

      return {
        success: receipt?.status === 1,
        hash: tx.hash,
        gasUsed: receipt?.gasUsed.toString(),
        blockNumber: receipt?.blockNumber
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Approval failed'
      };
    }
  }

  async getRecentTransactions(address: string, limit: number = 10): Promise<any[]> {
    const mockTransactions = [];
    const currencies = ['ETH', 'USDT', 'USDC', 'MATIC', 'BNB'];
    
    for (let i = 0; i < limit; i++) {
      const isSend = i % 2 === 0;
      const currency = currencies[Math.floor(Math.random() * currencies.length)];
      
      mockTransactions.push({
        hash: `0x${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`,
        from: isSend ? address : `0x${Math.random().toString(16).slice(2, 42)}`,
        to: isSend ? `0x${Math.random().toString(16).slice(2, 42)}` : address,
        value: (Math.random() * 2).toFixed(4),
        currency,
        timestamp: Date.now() - i * 3600000,
        status: 'success',
        type: isSend ? 'send' : 'receive'
      });
    }
    return mockTransactions;
  }

  async switchNetwork(chainId: number): Promise<void> {
    if (!this.isMetaMaskInstalled()) {
      throw new Error('MetaMask is not installed');
    }

    const ethereum = (window as any).ethereum;
    const chainIdHex = `0x${chainId.toString(16)}`;

    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chainIdHex }]
      });
    } catch (error: any) {
      if (error.code === 4902) {
        const network = NETWORKS[chainId];
        if (network) {
          await this.addNetwork(chainId);
        } else {
          throw new Error('Network not supported');
        }
      } else {
        throw error;
      }
    }
  }

  async addNetwork(chainId: number): Promise<void> {
    const network = NETWORKS[chainId];
    if (!network) throw new Error('Network not found');

    const ethereum = (window as any).ethereum;
    const chainIdHex = `0x${chainId.toString(16)}`;

    const params = {
      chainId: chainIdHex,
      chainName: network.name,
      nativeCurrency: {
        name: network.currency,
        symbol: network.currency,
        decimals: 18
      },
      rpcUrls: [network.rpcUrl || ''],
      blockExplorerUrls: [network.explorerUrl]
    };

    await ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [params]
    });
  }

  formatAddress(address: string, chars: number = 6): string {
    if (!address || address.length < 10) return address;
    return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
  }

  isValidAddress(address: string): boolean {
    return ethers.isAddress(address);
  }

  getExplorerUrl(hash: string, type: 'tx' | 'address' | 'token' = 'tx'): string {
    const network = this.getNetworkInfo();
    if (!network || !network.explorerUrl) return '';
    return `${network.explorerUrl}/${type}/${hash}`;
  }

  async signMessage(message: string): Promise<string | null> {
    if (!this.signer) return null;
    
    try {
      return await this.signer.signMessage(message);
    } catch (error) {
      console.error('Error signing message:', error);
      return null;
    }
  }

  async estimateGas(request: TransactionRequest): Promise<string | null> {
    if (!this.provider || !this.account) return null;

    try {
      const gasEstimate = await this.provider.estimateGas({
        from: this.account,
        to: request.to,
        value: ethers.parseEther(request.value),
        data: request.data || '0x'
      });
      return ethers.formatUnits(gasEstimate, 'gwei');
    } catch (error) {
      console.error('Error estimating gas:', error);
      return null;
    }
  }

  async getGasPrice(): Promise<string | null> {
    if (!this.provider) return null;

    try {
      const feeData = await this.provider.getFeeData();
      return feeData.gasPrice ? ethers.formatUnits(feeData.gasPrice, 'gwei') : null;
    } catch (error) {
      console.error('Error getting gas price:', error);
      return null;
    }
  }
}

export const blockchainService = new BlockchainService();
export default blockchainService;
