import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Types
export interface DataStats {
  data_type: string;
  num_nodes: number;
  num_edges: number;
  has_features: boolean;
  feature_dim: number;
  class_distribution: {
    illicit: number;
    licit: number;
    unknown: number;
  };
  graph?: {
    nodes: number;
    edges: number;
    density: number;
    avg_in_degree: number;
    avg_out_degree: number;
    max_in_degree: number;
    max_out_degree: number;
    num_components: number;
    largest_component: number;
  };
}

export interface Pattern {
  type: string;
  risk_score: number;
  total_amount: number;
  layer_count: number;
  source_count: number;
  dest_count: number;
  intermediate_count: number;
  description: string;
}

export interface PatternSummary {
  total_patterns: number;
  by_type: Record<string, {
    count: number;
    total_amount: number;
    avg_risk_score: number;
  }>;
  high_risk_count: number;
  medium_risk_count: number;
  low_risk_count: number;
  total_amount_at_risk: number;
}

export interface DetectionResult {
  success: boolean;
  summary: PatternSummary;
  patterns: Pattern[];
  high_risk_wallets: number;
}

export interface TrainingHistory {
  train_losses: number[];
  val_losses: number[];
  train_accs: number[];
  val_accs: number[];
  best_val_acc: number;
  epochs_trained: number;
}

export interface EvaluationMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  auc_roc: number;
  confusion_matrix: number[][];
  roc_curve: {
    fpr: number[];
    tpr: number[];
  };
  test_samples: number;
}

export interface WalletPrediction {
  wallet: string;
  risk_score: number;
  risk_level: string;
  factors: string[];
  fan_out_score?: number;
  fan_in_score?: number;
  velocity_score?: number;
  gnn_prediction?: {
    illicit_probability: number;
    licit_probability: number;
  };
}

export interface GraphNode {
  id: string;
  label: string;
  risk_score: number;
  risk_level: string;
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  amount: number;
  tx_count: number;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  total_nodes: number;
  total_edges: number;
}

export interface HighRiskWallet {
  address: string;
  overall_score: number;
  fan_out_score: number;
  fan_in_score: number;
  velocity_score: number;
  risk_factors: string[];
}

export interface ComplianceReport {
  report: Record<string, any>[];
  summary: {
    total_sars: number;
    high_risk: number;
    medium_risk: number;
    low_risk: number;
    total_amount: number;
    generated_at: string;
  };
}

// API Functions

// Health Check
export const checkHealth = () => api.get('/health');

// Data Endpoints
export const loadData = (params: {
  data_dir?: string;
  sample_size?: number;
  data_type?: 'transaction' | 'wallet';
}) => api.post<{ success: boolean; message: string; statistics: DataStats }>('/data/load', params);

export const getStats = () => api.get<DataStats>('/data/stats');

export const getSampleData = (limit: number = 100) => 
  api.get<{ transactions: any[] }>('/data/sample', { params: { limit } });

// Detection Endpoints
export const detectSmurfing = (params: {
  fan_out_threshold?: number;
  fan_in_threshold?: number;
  time_window?: number;
  amount_similarity?: number;
  min_layers?: number;
  max_layers?: number;
}) => api.post<DetectionResult>('/detect/smurfing', params);

export const getPatternsByType = (patternType: string) => 
  api.get<{ patterns: Pattern[]; total: number }>(`/detect/patterns/${patternType}`);

// Model Endpoints
export const trainModel = (params: {
  model_type?: 'GCN' | 'GAT' | 'GraphSAGE' | 'AML';
  hidden_dim?: number;
  num_layers?: number;
  dropout?: number;
  learning_rate?: number;
  epochs?: number;
}) => api.post<{ success: boolean; history: TrainingHistory }>('/model/train', params);

export const evaluateModel = () => api.get<EvaluationMetrics>('/model/evaluate');

// Prediction Endpoints
export const predictWallet = (walletAddress: string) => 
  api.post<WalletPrediction>('/predict/wallet', { wallet_address: walletAddress });

export const predictBatch = (wallets: string[]) => 
  api.post<{ predictions: WalletPrediction[] }>('/predict/batch', { wallets });

// Graph Endpoints
export const getGraphData = (maxNodes: number = 500) => 
  api.get<GraphData>('/graph/data', { params: { max_nodes: maxNodes } });

export const getPath = (source: string, target: string) => 
  api.post<{ path: string[]; length: number }>('/graph/path', { source, target });

// Report Endpoints
export const generateReport = (type: string = 'full') => 
  api.post<ComplianceReport>('/report/generate', { type });

export const getHighRiskWallets = (threshold: number = 60, limit: number = 100) => 
  api.get<{ wallets: HighRiskWallet[]; total: number }>('/report/high-risk-wallets', {
    params: { threshold, limit }
  });

export const downloadReport = () => {
  window.open(`${API_BASE_URL}/report/download`, '_blank');
};

// Simulation Endpoints
export interface SimulationStats {
  total_transactions: number;
  normal_transactions: number;
  suspicious_transactions: number;
  active_chains: number;
  completed_chains: number;
  total_laundered: number;
}

export interface LiveTransaction {
  tx_id: string;
  from: string;
  to: string;
  amount: number;
  timestamp: string;
  tx_type: 'normal' | 'fan_out' | 'layering' | 'fan_in';
  hop_number: number;
  chain_id: string;
  is_suspicious: boolean;
}

export interface SimulationWalletScore {
  address: string;
  overall_score: number;
  fan_out_score: number;
  fan_in_score: number;
  suspicious_ratio: number;
  risk_level: 'HIGH' | 'MEDIUM' | 'LOW';
  risk_factors: string[];
  tx_count: number;
  in_active_chain: boolean;
}

export interface LaunderingPattern {
  type: string;
  chain_id: string;
  stage: string;
  source: string;
  destination: string;
  amount: number;
  mule_count: number;
  tx_count: number;
  risk_score: number;
  status: string;
}

export interface SimulationAlert {
  type: string;
  title: string;
  message: string;
  chain_id: string;
  timestamp: string;
}

export const startSimulation = (params?: {
  reset?: boolean;
  min_interval?: number;
  max_interval?: number;
  laundering_probability?: number;
  max_fan_out?: number;
  max_layers?: number;
}) => api.post<{ success: boolean; message: string; status: string }>('/simulation/start', params || {});

export const stopSimulation = () => 
  api.post<{ success: boolean; message: string; status: string; stats: SimulationStats }>('/simulation/stop');

export const getSimulationStatus = () =>
  api.get<{ running: boolean; stats: SimulationStats }>('/simulation/status');

export const getLiveTransactions = (limit: number = 50, since?: string) =>
  api.get<{ transactions: LiveTransaction[]; total: number }>('/simulation/transactions', {
    params: { limit, since }
  });

export const getSimulationGraph = () =>
  api.get<{ nodes: any[]; edges: any[]; total_nodes: number; total_edges: number }>('/simulation/graph');

export const getSimulationWalletScores = (limit: number = 100, minScore: number = 0) =>
  api.get<{ wallets: SimulationWalletScore[]; total: number }>('/simulation/wallet-scores', {
    params: { limit, min_score: minScore }
  });

export const getSimulationPatterns = () =>
  api.get<{ patterns: LaunderingPattern[]; active: number; completed: number }>('/simulation/patterns');

export const getSimulationAlerts = () =>
  api.get<{ alerts: SimulationAlert[] }>('/simulation/alerts');

export const resetSimulation = () =>
  api.post<{ success: boolean; message: string }>('/simulation/reset');

export default api;
