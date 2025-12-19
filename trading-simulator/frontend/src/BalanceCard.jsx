/**
 * BalanceCard Component
 * Displays the simulated wallet balance for multiple currencies
 * Props:
 * - usdtBalance: number - USDT balance
 * - btcBalance: number - BTC holdings
 * - ethBalance: number - ETH holdings
 */
function BalanceCard({ usdtBalance, btcBalance, ethBalance }) {
  return (
    <div className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
      <h3 className="text-sm font-medium text-gray-600 mb-3">Wallet Balance</h3>
      
      <div className="space-y-3">
        <div>
          <p className="text-3xl font-bold text-gray-900">
            {usdtBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 
            <span className="text-xl text-gray-600 ml-2">USDT</span>
          </p>
        </div>
        
        <div className="pt-3 border-t border-gray-200 grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-gray-500 mb-1">BTC Holdings</p>
            <p className="text-lg font-semibold text-gray-900">
              {btcBalance.toFixed(6)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">ETH Holdings</p>
            <p className="text-lg font-semibold text-gray-900">
              {ethBalance.toFixed(6)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BalanceCard;
