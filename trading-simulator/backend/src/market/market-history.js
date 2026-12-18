import { providerRead } from './provider-http.js';

const origin = 'https://getmarkethistory.com/api/v1/';
const dayMs = 86400000;
const isoDay = millis => new Date(millis).toISOString().slice(0, 10);

export const publicHistoryEnabled = () => process.env.APEX_PUBLIC_HISTORY === 'true' ||
  (process.env.NODE_ENV !== 'production' && process.env.APEX_PUBLIC_HISTORY !== 'false');

export async function discoverFxBars() {
  const url = new URL('symbols', origin);
  url.search = new URLSearchParams({ dataset: 'fx/global', timeframe: '1m' });
  const data = await providerRead('Market History catalogue', url, { ttl: dayMs, perMinute: 30 });
  return new Set((data.symbols ?? []).map(item => item.symbol).filter(item => /^[A-Z]{6}$/.test(item)));
}

export async function queryMarketCatalog(query) {
  const url = new URL('search', origin);
  url.search = new URLSearchParams({ q: query, dataset: 'stocks/us', status: 'active', limit: '20' });
  const data = await providerRead('Market History catalogue', url, { ttl: dayMs, perMinute: 30 });
  const results = (data.results ?? data.matches ?? []).filter(item => item.dataset === 'stocks/us' &&
    /^[A-Z0-9.^-]{1,14}$/.test(item.ticker ?? item.symbol ?? ''));
  return Promise.all(results.slice(0, 8).map(async result => {
    const symbol = result.ticker ?? result.symbol;
    const detail = await providerRead('Market History catalogue', new URL('stocks/us/' + encodeURIComponent(symbol), origin),
      { ttl: dayMs, perMinute: 30 }).catch(() => null);
    const contract = detail?.contract;
    const name = contract?.name ?? result.name ?? symbol;
    const exchange = contract?.exchange ?? null;
    const venue = exchange?.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '') || 'us';
    const assetClass = /\b(ETF|ETN)\b/i.test(name) || contract?.asset_class === 'etf' ? 'ETF' : 'Equity';
    return {
      id: assetClass.toLowerCase() + ':' + venue + ':' + symbol,
      symbol, pair: symbol, name, exchange, country: 'US', currency: 'USD', assetClass,
      timezone: 'America/New_York', session: 'US regular session', source: 'Market History catalogue',
    };
  }));
}

export function parseMarketHistory(body, fx) {
  return body.trim().split('\n').filter(Boolean).flatMap(line => {
    const row = JSON.parse(line);
    if (row.is_gap || ![row.open, row.high, row.low, row.close].every(value => Number.isFinite(value) && value > 0) ||
      row.low > Math.min(row.open, row.close) || row.high < Math.max(row.open, row.close)) return [];
    const time = Date.parse(row.timestamp) / 1000;
    if (!Number.isFinite(time)) return [];
    return [{ time, open: row.open, high: row.high, low: row.low, close: row.close,
      volume: !fx && Number.isFinite(row.volume) ? row.volume : null, closed: true }];
  }).sort((a, b) => a.time - b.time);
}

export async function marketHistoryBars(dataset, symbol, { before, count }) {
  const url = new URL('bars/' + dataset + '/' + encodeURIComponent(symbol) + '/1d', origin);
  const fx = dataset.startsWith('fx/');
  const latest = await providerRead('Market History', url, { text: true, ttl: 30 * 60000, perMinute: 18 });
  let candles = parseMarketHistory(latest, fx);
  if (before != null) {
    const prior = candles.filter(candle => candle.time < before);
    const earliest = candles[0]?.time;
    if (!fx && earliest != null && before <= earliest) {
      const end = before * 1000 - 1;
      const now = Date.now();
      const start = Math.max(now - 729 * dayMs, end - Math.ceil(count * 1.7 + 7) * dayMs);
      if (end >= start) {
        url.search = new URLSearchParams({ start: isoDay(start), end: isoDay(end) });
        const dated = await providerRead('Market History dated', url, { text: true, ttl: dayMs, perMinute: 1 });
        candles = parseMarketHistory(dated, fx).filter(candle => candle.time < before);
      } else candles = [];
    } else candles = prior;
  }
  return {
    provider: fx ? 'Market History · SWFX bid' : 'Market History · US consolidated tape',
    status: 'HISTORICAL', adjustment: fx ? 'Daily bid-quote OHLC · no traded volume' : 'Raw regular-session OHLCV · unadjusted',
    candles: candles.slice(-count),
  };
}
