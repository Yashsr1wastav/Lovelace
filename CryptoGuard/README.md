# CryptoGuard - Decentralized Blockchain AML Detection Platform

A production-grade Anti-Money Laundering (AML) detection platform for blockchain transactions, featuring Graph Neural Networks (GNN) for transaction classification and advanced pattern detection algorithms.

## 🚀 Features

- **GNN-Based Classification**: Train GCN, GAT, GraphSAGE, or specialized AML models
- **Pattern Detection**: Detect smurfing, layering, peeling chains, and cyclic flows
- **Wallet Risk Scoring**: Multi-factor risk assessment for individual wallets
- **Interactive Visualization**: 2D/3D force-directed graph exploration
- **Compliance Reports**: Generate SAR-ready compliance reports
- **Real-time Monitoring**: Live transaction monitoring dashboard

## 📁 Project Structure

```
CryptoGuard/
├── backend/
│   ├── app.py                 # Flask API server
│   ├── requirements.txt       # Python dependencies
│   ├── models/
│   │   ├── gnn_models.py      # GCN, GAT, GraphSAGE implementations
│   │   └── trainer.py         # Training pipeline
│   ├── detection/
│   │   ├── smurfing.py        # Pattern detection algorithms
│   │   └── risk_scorer.py     # Wallet risk scoring
│   └── utils/
│       ├── data_loader.py     # Data loading and preprocessing
│       └── graph_builder.py   # Graph construction utilities
│
├── frontend/
│   ├── package.json           # Node.js dependencies
│   ├── tailwind.config.js     # Tailwind CSS configuration
│   ├── src/
│   │   ├── App.tsx            # Main React application
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/             # Page components
│   │   └── services/          # API client
│   └── public/
│       └── index.html         # HTML template
│
└── README.md
```

## 🔧 Installation

### Prerequisites

- Python 3.10+
- Node.js 18+
- npm or yarn

### Backend Setup

```bash
# Navigate to backend
cd CryptoGuard/backend

# Create virtual environment
python -m venv venv
venv\Scripts\activate  # Windows
# source venv/bin/activate  # Linux/Mac

# Install dependencies
pip install -r requirements.txt

# Start the Flask server
python app.py
```

The API will be available at `http://localhost:5000`

### Frontend Setup

```bash
# Navigate to frontend
cd CryptoGuard/frontend

# Install dependencies
npm install

# Start development server
npm start
```

The app will be available at `http://localhost:3000`

## 🎮 Usage

### 1. Load Data
Place your CSV files in the parent directory:
- `txs_classes.csv` - Transaction classifications
- `txs_edgelist.csv` - Transaction edges
- `txs_features.csv` - Transaction features (optional)
- `wallets_classes.csv` - Wallet classifications
- `wallets_features.csv` - Wallet features (optional)

### 2. Dashboard
- View real-time statistics and risk overview
- Monitor detected patterns
- Track high-risk wallets

### 3. Pattern Detection
- Configure detection parameters
- Run smurfing/layering detection
- View detected patterns with risk scores

### 4. Model Training
- Select GNN architecture (GCN, GAT, GraphSAGE, AML)
- Configure hyperparameters
- Train and evaluate models

### 5. Wallet Prediction
- Search for specific wallet addresses
- Get GNN predictions and risk scores
- View risk factors and recommendations

### 6. Visualization
- Interactive force-directed graph
- Click nodes for details
- Explore transaction paths

### 7. Reports
- Generate compliance reports
- Download CSV for regulatory submission
- View high-risk wallet list

## 📊 API Endpoints

### Data
- `POST /api/data/load` - Load transaction data
- `GET /api/data/stats` - Get dataset statistics

### Detection
- `POST /api/detect/smurfing` - Run pattern detection
- `GET /api/detect/patterns/{type}` - Get patterns by type

### Model
- `POST /api/model/train` - Train GNN model
- `GET /api/model/evaluate` - Get evaluation metrics

### Prediction
- `POST /api/predict/wallet` - Predict wallet risk
- `POST /api/predict/batch` - Batch prediction

### Graph
- `GET /api/graph/data` - Get graph for visualization
- `POST /api/graph/path` - Find path between wallets

### Reports
- `POST /api/report/generate` - Generate compliance report
- `GET /api/report/download` - Download CSV report
- `GET /api/report/high-risk-wallets` - Get high-risk wallets

## 🛠️ Technologies

### Backend
- **Flask**: REST API framework
- **PyTorch**: Deep learning for GNNs
- **NetworkX**: Graph analysis
- **Pandas/NumPy**: Data processing
- **Scipy**: Sparse matrix operations

### Frontend
- **React 18**: UI framework
- **TypeScript**: Type-safe JavaScript
- **Tailwind CSS**: Utility-first styling
- **Recharts**: Data visualization
- **react-force-graph**: Network visualization
- **Framer Motion**: Animations

## 🔬 Detection Algorithms

### 1. Fan-Out Detection
Identifies wallets sending to many destinations in a short time window.

### 2. Fan-In Detection
Identifies wallets receiving from many sources (aggregation points).

### 3. Peeling Chain Detection
Traces sequential transactions where small amounts are "peeled off".

### 4. Cyclic Flow Detection
Finds circular transaction patterns used to obscure fund origins.

### 5. Full Layering Detection
Detects complete smurfing patterns (fan-out → intermediate hops → fan-in).

## 📈 GNN Architectures

### GCN (Graph Convolutional Network)
Standard spectral graph convolutions.

### GAT (Graph Attention Network)
Self-attention mechanism for neighbor aggregation.

### GraphSAGE
Inductive learning with sampling and aggregation.

### AML Detection GNN
Specialized multi-branch architecture combining GCN and GraphSAGE with skip connections.

## 🔒 Security Considerations

- All data processing is done locally
- No external API calls for sensitive data
- Designed for on-premise deployment

## 📄 License

MIT License

## 👥 Team

Built for the Lovelace Hackathon 2024

---

**CryptoGuard** - Protecting the blockchain, one transaction at a time. 🛡️
