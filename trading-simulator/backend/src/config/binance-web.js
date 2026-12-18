import WebSocket from 'ws';
import { publicMarket } from '../market/binance-public.js';

export const instruments = [
  { symbol: 'BTCUSDT', pair: 'BTC/USDT', name: 'Bitcoin', balance: 'btcBalance' },
  { symbol: 'ETHUSDT', pair: 'ETH/USDT', name: 'Ethereum', balance: 'ethBalance' },
];
export const intervals = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'];
const quotes = new Map();
let connected = false;
const freshnessMs = 15_000;
export const feedMetrics = { messages: 0, duplicateQuotes: 0, lastLagMs: null };
const provider = 'Binance Spot';

export function normalizeQuote(tick, now = Date.now()) {
  if (!instruments.some(({ symbol }) => symbol === tick?.s)) return null;
  if (!Number.isSafeInteger(tick.E) || tick.E < now - freshnessMs || tick.E > now + 2000) return null;
  if (![tick.c, tick.b, tick.a].every(value => typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) && Number(value) > 0 && Number.isFinite(Number(value)))) return null;
  if (Number(tick.b) > Number(tick.a) || !Number.isFinite(Number(tick.P))) return null;
  return {
    symbol: tick.s, price: Number(tick.c), bid: tick.b, ask: tick.a,
    change: Number(tick.P), timestamp: new Date(tick.E).toISOString(), eventTime: tick.E, provider,
  };
}

export function marketSnapshot(now = Date.now()) {
  return {
    connected, provider, instruments,
    quotes: instruments.map(({ symbol }) => {
      const quote = quotes.get(symbol);
      const status = !quote ? 'UNAVAILABLE' : connected && now - quote.eventTime <= freshnessMs ? 'LIVE' : 'STALE';
      return { symbol, ...quote, status };
    }),
  };
}

export function initializeMarketSimulator(io) {
  let socket;
  let retry;
  let stopped = false;
  let attempts = 0;
  let lastActivity = 0;
  const pending = new Map();
  const streams = instruments.flatMap(({ symbol }) => [
    symbol.toLowerCase() + '@ticker',
    ...intervals.map(interval => symbol.toLowerCase() + '@kline_' + interval),
  ]).join('/');

  function connect() {
    const endpoint = process.env.BINANCE_TICKER_URL || 'wss://data-stream.binance.vision/stream';
    socket = new WebSocket(endpoint + '?streams=' + streams, {
      handshakeTimeout: 8000, maxPayload: 64 * 1024,
    });
    socket.on('open', () => {
      connected = true;
      quotes.clear();
      io.emit('market:connection', { connected });
      lastActivity = Date.now();
    });
    socket.on('ping', () => { lastActivity = Date.now(); });
    socket.on('message', payload => {
      let tick;
      try { tick = JSON.parse(payload).data; } catch { return; }
      lastActivity = Date.now();
      feedMetrics.messages++;
      if (tick?.e === 'kline' && instruments.some(item => item.symbol === tick.s) && intervals.includes(tick.k?.i)) {
        const k = tick.k;
        const candle = toCandle([k.t, k.o, k.h, k.l, k.c, k.v]);
        if (candle && Number.isSafeInteger(tick.E)) {
          io.to(tick.s + ':' + k.i).volatile.emit('market.candle', { ...candle, symbol: tick.s, interval: k.i, eventTime: tick.E, closed: k.x === true });
        }
        return;
      }
      const quote = normalizeQuote(tick);
      if (!quote) return;
      if (quotes.get(quote.symbol)?.eventTime >= quote.eventTime) {
        feedMetrics.duplicateQuotes++;
        return;
      }
      feedMetrics.lastLagMs = Math.max(0, Date.now() - quote.eventTime);
      attempts = 0;
      quotes.set(quote.symbol, quote);
      pending.set(quote.symbol, quote);
    });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      connected = false;
      pending.clear();
      io.emit('market:connection', { connected });
      if (!stopped) {
        const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempts++, 5));
        retry = setTimeout(connect, delay + Math.random() * 500);
      }
    });
  }

  connect();
  const publish = setInterval(() => {
    if (connected && Date.now() - lastActivity > 45_000) socket.terminate();
    for (const quote of pending.values()) io.volatile.emit('market:update', { ...quote, status: 'LIVE' });
    pending.clear();
  }, 250);
  return () => {
    stopped = true;
    connected = false;
    clearTimeout(retry);
    clearInterval(publish);
    socket.terminate();
  };
}

function toCandle(row) {
  if (!Array.isArray(row)) return null;
  const [milliseconds, open, high, low, close, volume] = row.slice(0, 6).map(Number);
  if (!Number.isSafeInteger(milliseconds) || milliseconds <= 0 || ![open, high, low, close].every(x => Number.isFinite(x) && x > 0) ||
    !Number.isFinite(volume) || volume < 0 || low > Math.min(open, close) || high < Math.max(open, close)) return null;
  return { time: milliseconds / 1000, open, high, low, close, volume };
}

export async function getCandles(symbol, interval, { endTime, count = 200 } = {}) {
  const params = { symbol, interval, limit: String(count) };
  if (endTime != null) params.endTime = String(endTime);
  const rows = await publicMarket('klines', params, 10_000);
  const candles = rows.map(row => {
    const candle = toCandle(row);
    return candle && { ...candle, closed: Number(row[6]) < Date.now() };
  }).filter(Boolean);
  return { provider, status: 'HISTORICAL', candles };
}
