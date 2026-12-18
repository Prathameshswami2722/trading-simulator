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
  const currentPrice = selectedPair === 'BTC/USDT' ? btcPrice : ethPrice;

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
        
      </div>
    </div>
  );
}

export default PriceCard;
