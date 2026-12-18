import { providerRead } from './provider-http.js';
import { marketHistoryBars, publicHistoryEnabled } from './market-history.js';

const dayMs = 86400000;
export const stockIntervals = { '1m': '1Min', '5m': '5Min', '15m': '15Min', '30m': '30Min', '1h': '1Hour', '1d': '1Day', '1w': '1Week', '1M': '1Month' };
const timeSteps = { '1m': 60000, '5m': 300000, '15m': 900000, '30m': 1800000, '1h': 3600000, '1d': dayMs, '1w': 7 * dayMs, '1M': 31 * dayMs };

export const hasAlpaca = () => Boolean(process.env.ALPACA_API_KEY && process.env.ALPACA_API_SECRET);

async function alpacaHistory(instrument, { interval, before, count, adjustment }) {
  // Basic access uses the IEX feed. A wider listing universe does not imply
  // every listing traded in an IEX bar or that its volume is consolidated.
  const end = (before ? before * 1000 : Date.now()) - 1;
  const window = Math.ceil(count * 2.25) * timeSteps[interval];
  const url = new URL('https://data.alpaca.markets/v2/stocks/' + encodeURIComponent(instrument.symbol) + '/bars');
  url.search = new URLSearchParams({
    timeframe: stockIntervals[interval], feed: 'iex', adjustment, limit: String(count), sort: 'desc',
    start: new Date(Math.max(Date.UTC(2016, 0, 1), end - Math.max(window, 10 * dayMs))).toISOString(),
    end: new Date(end).toISOString(),
  });
  const data = await providerRead('Alpaca IEX', url, {
    headers: { 'APCA-API-KEY-ID': process.env.ALPACA_API_KEY, 'APCA-API-SECRET-KEY': process.env.ALPACA_API_SECRET },
    ttl: 60000, perMinute: 100,
  });
  return {
    provider: 'Alpaca IEX', status: 'HISTORICAL', adjustment,
    candles: (data.bars ?? []).map(bar => ({ time: Date.parse(bar.t) / 1000, open: bar.o, high: bar.h,
      low: bar.l, close: bar.c, volume: bar.v, closed: Date.parse(bar.t) + timeSteps[interval] <= Date.now() })).reverse(),
  };
}

export function equityIntervals() {
  return hasAlpaca() ? Object.keys(stockIntervals) : publicHistoryEnabled() ? ['1d'] : [];
}

export async function equityHistory(instrument, options) {
  if (hasAlpaca()) return alpacaHistory(instrument, options);
  return marketHistoryBars('stocks/us', instrument.symbol, options);
}
