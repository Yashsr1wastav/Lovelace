import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Dashboard from './pages/Dashboard';
import Detection from './pages/Detection';
import Training from './pages/Training';
import Prediction from './pages/Prediction';
import Visualization from './pages/Visualization';
import Reports from './pages/Reports';
import Wallet from './pages/Wallet';
import LiveSimulation from './pages/LiveSimulation';

function App() {
  return (
    <Router>
      <div className="flex h-screen bg-dark-950 text-white">
        {/* Sidebar */}
        <Sidebar />
        
        {/* Main Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <Header />
          
          {/* Page Content */}
          <main className="flex-1 overflow-y-auto bg-dark-950 p-6">
            <div className="max-w-7xl mx-auto">
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/detection" element={<Detection />} />
                <Route path="/training" element={<Training />} />
                <Route path="/prediction" element={<Prediction />} />
                <Route path="/visualization" element={<Visualization />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/wallet" element={<Wallet />} />
                <Route path="/live" element={<LiveSimulation />} />
              </Routes>
            </div>
          </main>
        </div>
      </div>
    </Router>
  );
}

export default App;
