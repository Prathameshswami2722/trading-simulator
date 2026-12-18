const origin = 'https://data-api.binance.vision/api/v3/';
const caches = new Map();
let backoffUntil = 0;
let inFlight = 0;
export const marketMetrics = { cacheHits: 0, cacheMisses: 0, providerFailures: 0 };

export async function publicMarket(path, params, ttl) {
  const url = origin + path + '?' + new URLSearchParams(params);
  const existing = caches.get(url);
  if (existing?.expires > Date.now()) {
    marketMetrics.cacheHits++;
    return existing.promise;
  }
  if (Date.now() < backoffUntil || inFlight >= 12) throw new Error('Provider request capacity reached');
  marketMetrics.cacheMisses++;
  inFlight++;
  const entry = { expires: Infinity };
  entry.promise = (async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if ([418, 429].includes(response.status)) {
        const seconds = Number(response.headers.get('retry-after'));
        backoffUntil = Date.now() + 1000 * (seconds > 0 ? seconds : 60);
      }
      if (!response.ok) throw new Error('Market provider unavailable');
      const body = await response.json();
      entry.expires = Date.now() + ttl;
      return body;
    } catch (error) {
      marketMetrics.providerFailures++;
      caches.delete(url);
      throw error;
    } finally {
      inFlight--;
    }
  })();
  if (caches.size >= 500) caches.delete(caches.keys().next().value);
  caches.set(url, entry);
  return entry.promise;
}

export async function directory() {
  const data = await publicMarket('exchangeInfo', { symbolStatus: 'TRADING', showPermissionSets: 'false' }, 300_000);
  return data.symbols.filter(item => item.isSpotTradingAllowed && /^[A-Z0-9]{2,32}$/.test(item.symbol))
    .map(item => ({
      symbol: item.symbol,
      base: item.baseAsset,
      pair: item.baseAsset + '/' + item.quoteAsset,
      currency: item.quoteAsset,
      assetClass: 'Crypto',
      exchange: 'Binance Spot',
      session: '24/7',
      tickSize: item.filters.find(filter => filter.filterType === 'PRICE_FILTER')?.tickSize,
      quantityStep: item.filters.find(filter => filter.filterType === 'LOT_SIZE')?.stepSize,
      quantityPrecision: item.baseAssetPrecision,
    }));
}

export async function orderFlow(symbol) {
  const [depth, trades] = await Promise.all([
    publicMarket('depth', { symbol, limit: 20 }, 4000),
    publicMarket('trades', { symbol, limit: 50 }, 4000),
  ]);
  return {
    provider: 'Binance Spot', mode: 'POLLING_SNAPSHOT', sequence: depth.lastUpdateId,
    bids: depth.bids, asks: depth.asks,
    trades: trades.map(({ id, price, qty, time, isBuyerMaker }) => ({
      id, price, quantity: qty, time, aggressor: isBuyerMaker ? 'SELL' : 'BUY',
    })),
  };
}
