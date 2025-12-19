/**
 * TradesTable Component
 * Displays simulated trade history
 * Props:
 * - trades: array - List of trade objects
 * - onGenerateTrade: function - Callback to generate a new fake trade
 */
function TradesTable({ trades, onGenerateTrade }) {
  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold text-gray-900">Trade History</h2>
        <button
          onClick={onGenerateTrade}
          className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
        >
          Generate Fake Trade
        </button>
      </div>

      {trades.length === 0 ? (
        <p className="text-gray-500 text-center py-8">No trades yet. Generate a fake trade to see it here!</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Time
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Price
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Volume
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {trades.map((trade) => (
                <tr key={trade.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                    {/* Using toLocaleTimeString() to format the time in a readable format (e.g., 12:34:56 PM) */}
                    {trade.time.toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                    {trade.price.toLocaleString()} USDT
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                    {trade.volume} BTC
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default TradesTable;
