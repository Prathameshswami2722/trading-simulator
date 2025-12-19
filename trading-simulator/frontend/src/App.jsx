import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import axios from 'axios';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import TradeHistoryPage from './pages/TradeHistoryPage';
import AboutPage from './pages/AboutPage';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

const API_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

/**
 * Main App Component
 * Manages all application state and routing
 * 
 * State is centralized here and passed down to pages as props
 * This follows the "lift state up" pattern for better state management
 */
function AppContent() {
  // All main state lives here - fetched from MongoDB
  const [usdtBalance, setUsdtBalance] = useState(10000);
  const [btcBalance, setBtcBalance] = useState(0);
  const [ethBalance, setEthBalance] = useState(0);
  const [btcPrice, setBtcPrice] = useState(42000);
  const [ethPrice, setEthPrice] = useState(2200);
  const [selectedPair, setSelectedPair] = useState('BTC/USDT');
  const [orders, setOrders] = useState([]);
  const [trades, setTrades] = useState([]);
  const [notification, setNotification] = useState(null);

  // Fetch initial data from backend
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      fetchWallet();
      fetchOrders();
      fetchTrades();
    }
  }, []);

  // Socket.IO connection for real-time price updates
  useEffect(() => {
    try {
      const newSocket = io(SOCKET_URL, {
        reconnection: false,
        timeout: 5000
      });

      // Listen for market updates
      newSocket.on('market:update', (data) => {
        if (data.symbol === 'BTCUSDT') {
          setBtcPrice(data.price);
        } else if (data.symbol === 'ETHUSDT') {
          setEthPrice(data.price);
        }
      });

      newSocket.on('connect_error', (error) => {
        console.log('Socket connection error (using demo mode):', error.message);
      });

      // Cleanup on unmount
      return () => {
        if (newSocket) newSocket.close();
      };
    } catch (error) {
      console.log('Socket initialization error (continuing in demo mode):', error);
    }
  }, []);

  // API calls
  const fetchWallet = async () => {
    try {
      const response = await axios.get(`${API_URL}/wallet`);
      setUsdtBalance(response.data.usdtBalance);
      setBtcBalance(response.data.btcBalance);
      setEthBalance(response.data.ethBalance);
    } catch (error) {
      console.error('Error fetching wallet:', error);
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API_URL}/orders`);
      setOrders(response.data);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const fetchTrades = async () => {
    try {
      const response = await axios.get(`${API_URL}/trades`);
      setTrades(response.data);
    } catch (error) {
      console.error('Error fetching trades:', error);
    }
  };

  // Event handlers passed down to components
  const handleSubmitOrder = async (orderData) => {
    try {
      const response = await axios.post(`${API_URL}/orders`, orderData);
      
      // Update wallet from response
      setUsdtBalance(response.data.wallet.usdtBalance);
      setBtcBalance(response.data.wallet.btcBalance);
      setEthBalance(response.data.wallet.ethBalance);
      
      // Refresh orders and trades
      await fetchOrders();
      await fetchTrades();
      
      setNotification({ 
        type: 'success', 
        message: `${orderData.type} order placed: ${orderData.amount} ${orderData.pair.split('/')[0]}` 
      });
      
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      console.error('Error submitting order:', error);
      setNotification({ 
        type: 'error', 
        message: error.response?.data?.message || 'Error submitting order' 
      });
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleClearOrders = () => {
    setOrders([]);
  };

  const handleCancelOrder = async (orderId) => {
    try {
      await axios.patch(`${API_URL}/orders/${orderId}/cancel`);
      await fetchOrders();
      setNotification({ type: 'success', message: 'Order cancelled' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      console.error('Error cancelling order:', error);
      setNotification({ 
        type: 'error', 
        message: error.response?.data?.message || 'Error cancelling order' 
      });
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleGenerateTrade = async () => {
    try {
      await axios.post(`${API_URL}/trades/fake`);
      await fetchTrades();
      setNotification({ type: 'success', message: 'Fake trade generated' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      setNotification({ 
        type: 'error', 
        message: error.response?.data?.message || 'Error generating trade' 
      });
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleRandomPrice = () => {
    if (selectedPair === 'BTC/USDT') {
      const min = 30000;
      const max = 70000;
      const randomPrice = Math.floor(Math.random() * (max - min + 1)) + min;
      setBtcPrice(randomPrice);
    } else {
      const min = 1500;
      const max = 4000;
      const randomPrice = Math.floor(Math.random() * (max - min + 1)) + min;
      setEthPrice(randomPrice);
    }
  };

  const handlePairChange = (pair) => {
    setSelectedPair(pair);
  };

  const handleResetData = async () => {
    try {
      // In production, you'd call a backend API to reset user wallet
      // For now, just refresh data
      await fetchWallet();
      await fetchOrders();
      await fetchTrades();
      setSelectedPair('BTC/USDT');
      setNotification({ type: 'success', message: 'Data refreshed from database' });
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      setNotification({ type: 'error', message: 'Error refreshing data' });
      setTimeout(() => setNotification(null), 3000);
    }
  };

  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Protected routes with shared layout */}
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route
            path="/dashboard"
            element={
              <Dashboard
                usdtBalance={usdtBalance}
                btcBalance={btcBalance}
                ethBalance={ethBalance}
                btcPrice={btcPrice}
                ethPrice={ethPrice}
                selectedPair={selectedPair}
                orders={orders}
                trades={trades}
                notification={notification}
                onSubmitOrder={handleSubmitOrder}
                onClearOrders={handleClearOrders}
                onCancelOrder={handleCancelOrder}
                onRandomPrice={handleRandomPrice}
                onPairChange={handlePairChange}
                onResetData={handleResetData}
              />
            }
          />
          <Route
            path="/trade-history"
            element={
              <TradeHistoryPage
                trades={trades}
                onGenerateTrade={handleGenerateTrade}
              />
            }
          />
          <Route path="/about" element={<AboutPage />} />
        </Route>

        {/* Default redirect to dashboard */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

/**
 * App wrapper with AuthProvider
 */
function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
