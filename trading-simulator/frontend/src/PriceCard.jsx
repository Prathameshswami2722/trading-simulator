import { useState, useEffect } from 'react';

/**
 * PriceCard Component
 * Displays the current price with market selector, last updated time, and price change
 * Shows real-time prices from Binance WebSocket
 * Props:
 * - btcPrice: number - Current BTC price in USDT
 * - ethPrice: number - Current ETH price in USDT
 * - selectedPair: string - Currently selected trading pair
 * - onPairChange: function - Callback when pair is changed
 */
function PriceCard({ btcPrice, ethPrice, selectedPair, onPairChange }) {
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [priceChange, setPriceChange] = useState(0);
  const [previousPrice, setPreviousPrice] = useState(btcPrice);

  const currentPrice = selectedPair === 'BTC/USDT' ? btcPrice : ethPrice;

  // Update last updated time when price changes
  useEffect(() => {
    setLastUpdated(new Date());
    
    // Calculate price change percentage
    if (previousPrice !== currentPrice) {
      const change = ((currentPrice - previousPrice) / previousPrice) * 100;
      setPriceChange(change);
      setPreviousPrice(currentPrice);
    }
  }, [currentPrice]);

  // Format time as HH:MM:SS
  const formatTime = (date) => {
    return date.toLocaleTimeString('en-US', { 
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-sm font-medium text-gray-600">Current Price</h3>
        
        {/* Market Selector */}
        <select
          value={selectedPair}
          onChange={(e) => onPairChange(e.target.value)}
          className="text-sm font-semibold bg-gray-100 border border-gray-300 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="BTC/USDT">BTC/USDT</option>
          <option value="ETH/USDT">ETH/USDT</option>
        </select>
      </div>

      <div className="flex items-baseline gap-3 mb-2">
        <p className="text-3xl font-bold text-blue-600">
          {currentPrice.toLocaleString()} <span className="text-xl text-gray-600">USDT</span>
        </p>
        
        {/* Price Change Badge */}
        {priceChange !== 0 && (
          <span
            className={`inline-flex items-center px-2 py-1 text-xs font-semibold rounded ${
              priceChange > 0
                ? 'bg-green-100 text-green-800'
                : 'bg-red-100 text-red-800'
            }`}
          >
            {priceChange > 0 ? '+' : ''}{priceChange.toFixed(2)}%
          </span>
        )}
      </div>

      {/* Last Updated Time */}
      <p className="text-xs text-gray-500">
        Updated: {formatTime(lastUpdated)}
      </p>
      
      {/* Live Data Indicator */}
      <div className="mt-3 flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
        </span>
        <span className="text-xs font-semibold text-green-600">Live from Binance</span>
      </div>
    </div>
  );
}

export default PriceCard;
