import BalanceCard from '../BalanceCard';
import PriceCard from '../PriceCard';
import OrderForm from '../components/OrderForm';
import OrdersTable from '../OrdersTable';
import ResetButton from '../components/ResetButton';

/**
 * Dashboard Page
 * Shows wallet balance, current price, order form, and orders table
 */
function Dashboard({ 
  usdtBalance,
  btcBalance,
  ethBalance,
  btcPrice, 
  ethPrice, 
  selectedPair, 
  orders, 
  trades,
  notification,
  onSubmitOrder, 
  onClearOrders,
  onCancelOrder, 
  onRandomPrice,
  onPairChange,
  onResetData
}) {
  const currentPrice = selectedPair === 'BTC/USDT' ? btcPrice : ethPrice;
  
  // Calculate stats
  const openOrdersCount = orders.filter(o => o.status === 'OPEN').length;
  const totalVolume = orders.reduce((sum, o) => sum + (o.amount * o.price), 0);
  const portfolioValue = usdtBalance + (btcBalance * btcPrice) + (ethBalance * ethPrice);

  return (
    <div>
      <header className="text-center mb-6">
        <div className="flex justify-between items-start mb-4">
          <div className="flex-1"></div>
          <div className="flex-1 text-center">
            <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-2">
              Trading Simulator
            </h1>
            <p className="text-lg text-gray-600">Real-time Crypto Trading Demo</p>
          </div>
          <div className="flex-1 flex justify-end">
            <ResetButton onReset={onResetData} />
          </div>
        </div>
      </header>

      {/* Notification Toast */}
      {notification && (
        <div className={`mb-6 p-4 rounded-lg ${
          notification.type === 'success' 
            ? 'bg-green-50 text-green-800 border border-green-200' 
            : 'bg-red-50 text-red-800 border border-red-200'
        }`}>
          <p className="font-medium">{notification.message}</p>
        </div>
      )}

      {/* Wallet and Price Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <BalanceCard 
          usdtBalance={usdtBalance}
          btcBalance={btcBalance}
          ethBalance={ethBalance}
        />
        <PriceCard 
          btcPrice={btcPrice} 
          ethPrice={ethPrice}
          selectedPair={selectedPair}
          onPairChange={onPairChange}
          onRandomPrice={onRandomPrice} 
        />
      </div>

      {/* Dashboard Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white rounded-lg shadow-md p-4">
          <p className="text-xs text-gray-500 mb-1">Open Orders</p>
          <p className="text-2xl font-bold text-gray-900">{openOrdersCount}</p>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4">
          <p className="text-xs text-gray-500 mb-1">Total Orders</p>
          <p className="text-2xl font-bold text-gray-900">{orders.length}</p>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4">
          <p className="text-xs text-gray-500 mb-1">Total Volume</p>
          <p className="text-2xl font-bold text-gray-900">${(totalVolume / 1000).toFixed(1)}K</p>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4">
          <p className="text-xs text-gray-500 mb-1">Portfolio Value</p>
          <p className="text-2xl font-bold text-blue-600">${portfolioValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}</p>
        </div>
      </div>

      {/* Trading Interface - Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Left: Order Form */}
        <div className="lg:col-span-1">
          <OrderForm 
            onSubmitOrder={onSubmitOrder} 
            currentPrice={currentPrice}
            selectedPair={selectedPair}
            usdtBalance={usdtBalance}
            btcBalance={btcBalance}
            ethBalance={ethBalance}
          />
        </div>

        {/* Right: Orders Table */}
        <div className="lg:col-span-2">
          <OrdersTable 
            orders={orders} 
            onClearOrders={onClearOrders}
            onCancelOrder={onCancelOrder}
          />
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
