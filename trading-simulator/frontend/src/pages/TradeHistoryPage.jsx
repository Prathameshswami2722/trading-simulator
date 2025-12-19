import TradesTable from '../components/TradesTable';

/**
 * Trade History Page
 * Shows trade history table with generate button
 */
function TradeHistoryPage({ trades, onGenerateTrade }) {
  return (
    <div>
      <header className="text-center mb-8">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">Trade History</h1>
        <p className="text-gray-600">View all your simulated trades</p>
      </header>

      <TradesTable trades={trades} onGenerateTrade={onGenerateTrade} />
    </div>
  );
}

export default TradeHistoryPage;
