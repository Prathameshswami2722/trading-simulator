import { useState } from 'react';

/**
 * OrderForm Component
 * Form for submitting orders to backend API
 */
function OrderForm({ onSubmitOrder, currentPrice, selectedPair, usdtBalance, btcBalance, ethBalance }) {
  const [amount, setAmount] = useState('');
  const [price, setPrice] = useState('');
  const [orderType, setOrderType] = useState('BUY');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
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
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setIsSubmitting(true);
    
    // Submit order to parent (which calls API)
    await onSubmitOrder({
      type: orderType,
      amount: amountNum,
      price: priceNum,
      pair: selectedPair
    });
    
    // Clear form
    setAmount('');
    setPrice('');
    setErrors({});
    setIsSubmitting(false);
  };

  const isFormValid = () => {
    const amountNum = parseFloat(amount);
    const priceNum = parseFloat(price);
    return amount && amountNum > 0 && price && priceNum > 0 && !isSubmitting;
  };

  // Calculate available balance for the order
  const availableBalance = orderType === 'BUY' 
    ? usdtBalance 
    : (selectedPair === 'BTC/USDT' ? btcBalance : ethBalance);

  // Calculate total cost
  const totalCost = (parseFloat(amount) || 0) * (parseFloat(price) || 0);

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold text-gray-900">Place Order</h2>
        <span className="text-sm text-gray-600">
          Market: <span className="font-semibold">{selectedPair}</span>
        </span>
      </div>

      {/* Available Balance */}
      <div className="mb-4 p-3 bg-gray-50 rounded-md">
        <p className="text-xs text-gray-500 mb-1">Available Balance</p>
        <p className="text-sm font-semibold text-gray-900">
          {orderType === 'BUY' 
            ? `${availableBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT`
            : `${availableBalance.toFixed(6)} ${selectedPair.split('/')[0]}`
          }
        </p>
      </div>
      
      <form onSubmit={handleSubmit} className="space-y-4">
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

        {/* Total Cost Display */}
        {amount && price && (
          <div className="p-3 bg-blue-50 rounded-md border border-blue-200">
            <p className="text-xs text-blue-600 mb-1">Total {orderType === 'BUY' ? 'Cost' : 'Receive'}</p>
            <p className="text-lg font-bold text-blue-900">
              {totalCost.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={!isFormValid()}
          className={`w-full px-4 py-3 rounded-md font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors ${
            isFormValid()
              ? orderType === 'BUY'
                ? 'bg-green-600 text-white hover:bg-green-700'
                : 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
        >
          {isSubmitting ? 'Processing...' : `${orderType === 'BUY' ? 'Buy' : 'Sell'} ${selectedPair.split('/')[0]}`}
        </button>
      </form>
    </div>
  );
}

export default OrderForm;
