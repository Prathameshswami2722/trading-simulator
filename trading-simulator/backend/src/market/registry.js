import Instrument from '../models/Instrument.js';
import { directory } from './binance-public.js';
import { getCandles, instruments, intervals } from '../config/binance-web.js';
import { equityHistory, equityIntervals, hasAlpaca } from './equity-provider.js';
import { publicHistoryEnabled, queryMarketCatalog } from './market-history.js';
import { discoverCurrencies, fxHistory, fxIntervals } from './fx-provider.js';
import { offlineMode, recordedInstruments, recordedSeries } from './recording.js';
import { providerUsage } from './provider-http.js';

const families = {
  stock: { getHistoricalBars: equityHistory, intervals: equityIntervals },
  forex: { discoverInstruments: discoverCurrencies, getHistoricalBars: fxHistory, intervals: fxIntervals },
  crypto: {
    async discoverInstruments() {
      return (await directory()).map(item => ({
        ...item, id: 'crypto:binance:' + item.symbol, name: item.base, timezone: 'UTC', source: 'Binance Spot',
      }));
    },
    getHistoricalBars: (item, options) => getCandles(item.symbol, options.interval, {
      count: options.count, endTime: options.before == null ? undefined : options.before * 1000 - 1,
    }),
    intervals: () => intervals,
  },
};

const refreshes = new Map();
const last = new Map();
const registryStatus = new Map();

async function storeItems(items, family) {
  const refreshedAt = new Date();
  for (let start = 0; start < items.length; start += 500) {
    await Instrument.bulkWrite(items.slice(start, start + 500).map(({ id, ...item }) => ({
      updateOne: { filter: { _id: id }, update: { $set: {
        ...item, family, refreshedAt, searchName: item.name.toUpperCase(),
      } }, upsert: true },
    })), { ordered: false });
  }
}

export async function refreshFamily(family) {
  if (offlineMode() || !families[family]?.discoverInstruments || Date.now() - (last.get(family) ?? 0) < 30 * 60000) return;
  if (refreshes.has(family)) return refreshes.get(family);
  const job = (async () => {
    try {
      const items = await families[family].discoverInstruments();
      if (!items.length) throw new Error('Provider returned no listings');
      await storeItems(items, family);
      registryStatus.set(family, 'READY');
    } catch {
      registryStatus.set(family, 'UNAVAILABLE');
    } finally {
      last.set(family, Date.now());
      refreshes.delete(family);
    }
  })();
  refreshes.set(family, job);
  return job;
}

async function searchStocks(term) {
  try {
    // Initial examples are genuine catalogue queries. Any symbol or company name
    // can be searched without a predeclared universe.
    const terms = term ? [term] : ['AAPL', 'NVDA', 'SPY'];
    const items = (await Promise.all(terms.map(queryMarketCatalog))).flat();
    if (items.length) await storeItems(items, 'stock');
    registryStatus.set('stock', 'READY');
    return items.map(item => ({ ...item, _id: item.id, family: 'stock' }));
  } catch {
    registryStatus.set('stock', 'UNAVAILABLE');
    return [];
  }
}

export function instrumentView({ _id, searchName: _searchName, ...item }) {
  if (offlineMode() && item.capabilities) return { ...item, id: _id ?? item.id };
  const live = item.family === 'crypto' && instruments.some(entry => entry.symbol === item.symbol);
  const intervals = families[item.family].intervals();
  return {
    ...item, id: _id, intervals,
    capabilities: {
      historical: intervals.length > 0,
      liveQuotes: live,
      orderBook: item.family === 'crypto',
      research: item.assetClass === 'Equity',
      paperTrading: live,
      orderTypes: live ? ['MARKET'] : [],
      referenceOnly: item.family === 'forex' && !process.env.TWELVE_DATA_API_KEY && !(item.barDataset && publicHistoryEnabled()),
    },
  };
}

export async function searchInstruments(query, family) {
  const term = query.trim().toUpperCase();
  if (offlineMode()) {
    const instruments = (await recordedInstruments()).filter(item => (!family || item.family === family) &&
      [item.symbol, item.pair, item.name].some(value => value?.toUpperCase().includes(term)));
    return { instruments, total: instruments.length, providers: { recording: 'READY' } };
  }
  const selected = family ? [family] : Object.keys(families);
  const lookup = { ...(family ? { family } : {}), source: { $ne: 'Nasdaq Trader' } };
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exact = { ...lookup, $or: [{ symbol: term }, { pair: term }, { base: term }] };
  const prefix = term ? { ...lookup, $or: [
    { symbol: { $regex: '^' + escaped } }, { searchName: { $regex: '^' + escaped } },
  ] } : lookup;
  async function read() {
    const [exactRows, prefixRows] = await Promise.all([
      term ? Instrument.find(exact).limit(24).lean() : [],
      Instrument.find(prefix).sort({ symbol: 1 }).limit(48).lean(),
    ]);
    const rank = item => (item.pair === term ? 0 : item.base === term && item.currency === 'USDT' ? 1 : item.symbol === term ? 2 : 3);
    exactRows.sort((a, b) => rank(a) - rank(b));
    return [...new Map([...exactRows, ...prefixRows].map(row => [row._id, row])).values()].slice(0, 40);
  }
  let rows = await read();
  const waiting = selected.filter(key => !last.has(key)).map(refreshFamily);
  const hasStock = rows.some(row => row.family === 'stock' && (!term || row.symbol === term));
  const discovered = selected.includes('stock') && !hasStock && (term.length >= 2 || !term)
    ? searchStocks(term) : Promise.resolve([]);
  const [matches] = await Promise.all([discovered, ...waiting]);
  if (waiting.length || matches.length) rows = await read();
  rows = [...new Map([...rows, ...matches].map(row => [row._id, row])).values()].slice(0, 40);
  return { instruments: rows.map(instrumentView), total: rows.length, providers: Object.fromEntries(registryStatus) };
}

export async function findInstrument(id) {
  if (offlineMode()) return (await recordedInstruments()).find(item => item.id === id);
  return Instrument.findOne({ _id: id, source: { $ne: 'Nasdaq Trader' } }).lean();
}

export async function historicalBars(item, options) {
  if (offlineMode()) return recordedSeries(item.id, options);
  const adapter = families[item.family];
  if (!adapter?.intervals().includes(options.interval)) {
    throw Object.assign(new Error('Interval unavailable for this instrument'), { status: 400 });
  }
  const data = await adapter.getHistoricalBars(item, options);
  return {
    ...data, instrument: instrumentView(item), lastBarTime: data.candles.at(-1)?.time ?? null,
    marketState: item.family === 'crypto' ? '24/7' : 'SESSION_NOT_VERIFIED',
  };
}

export function providerCapabilities() {
  if (offlineMode()) return [{ name: 'Local historical recording', status: 'OFFLINE', coverage: 'Recorded provider bars',
    capabilities: ['Directory', 'History', 'Replay'], usage: providerUsage('Local historical recording') }];
  return [
    { name: 'Market History catalogue', status: registryStatus.get('stock') ?? 'ON_DEMAND', coverage: 'US stock and ETF listings', capabilities: ['Directory'] },
    { name: 'Market History', status: publicHistoryEnabled() ? 'ENABLED' : 'DISABLED', coverage: 'US consolidated OHLCV and selected FX bid OHLC · local research', capabilities: ['Daily history'] },
    { name: 'Alpaca IEX', status: hasAlpaca() ? 'CONFIGURED' : 'MISSING_CREDENTIALS', requires: 'ALPACA_API_KEY and ALPACA_API_SECRET', coverage: 'US equities and ETFs · IEX venue', capabilities: ['Historical bars'] },
    { name: 'Frankfurter', status: registryStatus.get('forex') ?? 'INITIALIZING', coverage: 'Daily ECB reference rates', capabilities: ['Directory', 'Reference history'] },
    { name: 'Twelve Data', status: process.env.TWELVE_DATA_API_KEY ? 'CONFIGURED' : 'MISSING_CREDENTIALS', requires: 'TWELVE_DATA_API_KEY and display entitlement', coverage: 'Forex OHLC · plan-dependent', capabilities: ['Historical bars'] },
    { name: 'SEC EDGAR', status: 'ENABLED', coverage: 'US issuer filings and XBRL financial facts', capabilities: ['Company research'] },
    { name: 'Binance Spot', status: registryStatus.get('crypto') ?? 'INITIALIZING', coverage: 'Crypto spot', capabilities: ['Directory', 'History', 'Selected live quotes', 'Depth', 'Recent trades'] },
    { name: 'FRED', status: 'NOT_INTEGRATED', requires: 'FRED_API_KEY and applicable terms', coverage: 'Macroeconomic time series', capabilities: [] },
  ].map(provider => ({ ...provider, usage: providerUsage(provider.name) }));
}
