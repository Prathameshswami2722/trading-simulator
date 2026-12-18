import { providerRead } from './provider-http.js';
import { discoverFxBars, marketHistoryBars, publicHistoryEnabled } from './market-history.js';

const dayMs = 86400000;
const twelveIntervals = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '1d': '1day', '1w': '1week', '1M': '1month' };
const utcDay = milliseconds => new Date(milliseconds).toISOString().slice(0, 10);
export const fxIntervals = () => process.env.TWELVE_DATA_API_KEY ? Object.keys(twelveIntervals) : ['1d'];

export async function discoverCurrencies() {
  const [list, bidBars] = await Promise.all([
    providerRead('Frankfurter', new URL('https://api.frankfurter.dev/v1/currencies'), { ttl: dayMs }),
    publicHistoryEnabled() ? discoverFxBars().catch(() => new Set()) : new Set(),
  ]);
  const currencies = Object.entries(list).filter(([code, name]) => /^[A-Z]{3}$/.test(code) && typeof name === 'string');
  return currencies.flatMap(([base, baseName]) => currencies.filter(([quote]) => base !== quote).map(([quote, quoteName]) => ({
    id: 'forex:reference:' + base + quote, symbol: base + quote, base, pair: base + '/' + quote,
    name: baseName + ' / ' + quoteName, assetClass: 'Forex', exchange: 'Reference rates', currency: quote,
    timezone: 'UTC', session: bidBars.has(base + quote) ? 'SWFX quote session' : 'Business-day reference fix',
    source: 'Frankfurter', barDataset: bidBars.has(base + quote) ? 'fx/global' : null,
  })));
}

export async function fxHistory(item, { interval, before, count }) {
  const end = (before ? before * 1000 : Date.now()) - 1;
  if (process.env.TWELVE_DATA_API_KEY) {
    const url = new URL('https://api.twelvedata.com/time_series');
    url.search = new URLSearchParams({ symbol: item.pair, interval: twelveIntervals[interval], timezone: 'UTC',
      end_date: new Date(end).toISOString().slice(0, 19).replace('T', ' '), outputsize: String(count) });
    const data = await providerRead('Twelve Data', url, {
      headers: { Authorization: 'apikey ' + process.env.TWELVE_DATA_API_KEY }, ttl: 120000, perMinute: 6, perDay: 750,
    });
    if (data.status === 'error') {
      // Twelve Data can encode credit errors in a successful HTTP response.
      const error = new Error('Twelve Data history unavailable');
      error.status = data.code === 429 ? 429 : 503;
      throw error;
    }
    const candles = (data.values ?? []).map(row => ({
      time: Date.parse(row.datetime.replace(' ', 'T') + (row.datetime.includes(' ') ? 'Z' : 'T00:00:00Z')) / 1000,
      open: Number(row.open), high: Number(row.high), low: Number(row.low), close: Number(row.close),
      volume: row.volume == null ? null : Number(row.volume),
      // An explicit end time protects replay and research consumers from a forming live bar.
      closed: before != null && Date.parse(row.datetime.replace(' ', 'T') + (row.datetime.includes(' ') ? 'Z' : 'T00:00:00Z')) < Date.now() - 86400000,
    })).filter(row => Number.isFinite(row.time) && row.close > 0).reverse();
    return { provider: 'Twelve Data', status: 'HISTORICAL', candles };
  }

  if (item.barDataset && publicHistoryEnabled()) return marketHistoryBars(item.barDataset, item.symbol, { before, count });
  const start = end - Math.ceil(count * 1.6 + 5) * dayMs;
  const url = new URL('https://api.frankfurter.dev/v1/' + utcDay(start) + '..' + utcDay(end));
  url.search = new URLSearchParams({ base: item.base, symbols: item.currency });
  const data = await providerRead('Frankfurter', url, { ttl: 3600000 });
  const candles = Object.entries(data.rates ?? {}).flatMap(([date, rates]) => {
    const time = Date.parse(date + 'T00:00:00Z') / 1000;
    const close = rates[item.currency];
    return Number.isFinite(time) && close > 0 ? [{ time, close }] : [];
  }).sort((a, b) => a.time - b.time).slice(-count);
  return { provider: 'Frankfurter / ECB', status: 'HISTORICAL', kind: 'reference', candles };
}
