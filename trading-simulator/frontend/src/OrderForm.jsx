import { useState } from 'react';

/**
 * OrderForm Component
 * Form for submitting simulated buy/sell orders
 * Props:
 * - onSubmitOrder: function - Callback when order is submitted
 */
function OrderForm({ onSubmitOrder }) {
  // Controlled component state
  const [amount, setAmount] = useState('');
  const [price, setPrice] = useState('');
  const [orderType, setOrderType] = useState('BUY');
  
  // Error state for validation
  const [errors, setErrors] = useState({});

  const handleSubmit = (e) => {
    e.preventDefault();
    
    // Validation
    const newErrors = {};
    const amountNum = parseFloat(amount);
    const priceNum = parseFloat(price);
    
    if (!amount || amountNum <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    
    if (!price || priceNum <= 0) {
      newErrors.price = 'Price must be greater than 0';
    }
    
    // If there are errors, don't submit
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    // Create order object
    // Using crypto.randomUUID() - a modern browser API for generating unique IDs
    // Fallback: if not available, use Math.random() + Date.now()
    const order = {
      id: crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
      type: orderType,
      amount: amountNum,
      price: priceNum,
      createdAt: new Date()
    };
    
    // Submit order
    onSubmitOrder(order);
    
    // Show success message
    alert('Order Submitted (simulated)');
    
    // Clear form
    setAmount('');
    setPrice('');
    setErrors({});
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h2 className="text-xl font-bold text-gray-900 mb-4">Place Order</h2>
      
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Amount Input */}
        <div>
          <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-1">
            Amount (BTC)
          </label>
          <input
            id="amount"
            type="number"
            step="0.0001"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              // Clear error when user types
              if (errors.amount) {
                setErrors({ ...errors, amount: '' });
              }
            }}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow"
            placeholder="0.001"
          />
          {errors.amount && (
            <p className="mt-1 text-sm text-red-600">{errors.amount}</p>
          )}
        </div>

        {/* Price Input */}
        <div>
          <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-1">
            Price (USDT)
          </label>
          <input
            id="price"
            type="number"
            step="0.01"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              // Clear error when user types
              if (errors.price) {
                setErrors({ ...errors, price: '' });
              }
            }}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow"
            placeholder="42000"
          />
          {errors.price && (
            <p className="mt-1 text-sm text-red-600">{errors.price}</p>
          )}
        </div>

        {/* Buy/Sell Toggle */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Order Type
          </label>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setOrderType('BUY')}
              className={`flex-1 px-4 py-2 rounded-md font-medium transition-colors ${
                orderType === 'BUY'
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => setOrderType('SELL')}
              className={`flex-1 px-4 py-2 rounded-md font-medium transition-colors ${
                orderType === 'SELL'
                  ? 'bg-red-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              Sell
            </button>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          className="w-full bg-blue-600 text-white px-4 py-3 rounded-md font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
        >
          Submit Order
        </button>
      </form>
    </div>
  );
}

export default OrderForm;
