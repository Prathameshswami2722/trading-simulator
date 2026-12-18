import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { simulate } from '../src/quant/backtest.js';

const origin = process.env.PAPER_LOAD_URL || 'http://localhost:5102';
const base = new URL(origin);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Use an isolated local preview');
let token;
async function request(path, { payload, expected = 200, key } = {}) {
  const response = await fetch(new URL('/api' + path, base), {
    method: payload ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }),
      ...(key && { 'Idempotency-Key': key }) },
    body: payload && JSON.stringify(payload), redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  assert.equal(response.status, expected, path + ' · ' + errorMessage(data));
  return data;
}
function errorMessage(data) { return data.message ?? ''; }

async function instrument(symbol, family, exact) {
  const data = await request('/registry?' + new URLSearchParams({ q: symbol, family }));
  const item = data.instruments.find(item => item.symbol === exact || item.pair === exact);
  assert.ok(item, symbol + ' missing from registry');
  return item;
}

const [nvda, apple, eur, btc] = await Promise.all([
  instrument('NVDA', 'stock', 'NVDA'), instrument('AAPL', 'stock', 'AAPL'),
  instrument('EUR/USD', 'forex', 'EUR/USD'), instrument('BTC', 'crypto', 'BTCUSDT'),
]);
const bars = item => request('/registry/' + encodeURIComponent(item.id) + '/bars?interval=1d&count=120');
const [nvidia, aapl, forex, bitcoin, research] = await Promise.all([
  bars(nvda), bars(apple), bars(eur), bars(btc), request('/research/NVDA'),
]);
assert.ok(nvidia.candles.length > 50 && aapl.candles.length > 50);
assert.ok(bitcoin.candles.length > 50 && forex.candles.length > 50);
assert.ok(research.statements[0].metrics[0].points.some(point => point.filing && point.value > 0));
const settings = { fast: 7, slow: 18, capital: 10000, feeBps: 10, slippageBps: 5, allocation: 90 };
const result = simulate(nvidia.candles, settings);
assert.ok(result.trades.length);
assert.deepEqual(simulate(nvidia.candles, settings), result);

token = (await request('/auth/register', { payload: {
  email: 'apex-smoke-' + randomUUID() + '@example.test', password: randomUUID(),
}, expected: 201 })).token;
const replay = await request('/replay', { payload: {
  symbol: 'NVDA', instrumentId: nvda.id, date: new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10),
}, expected: 201 });
assert.equal(replay.candle.close > 0 && replay.cursor === 0 && !Object.hasOwn(replay, 'candles'), true);
const payload = { side: 'BUY', type: 'LIMIT', quantity: '1', limit: '1000', cursor: 0 };
const key = randomUUID();
const pending = await request('/replay/' + replay.id + '/orders', { payload, key, expected: 201 });
assert.equal(pending.account.available, '8999.00000000');
assert.equal(pending.account.orders[0].status, 'OPEN');
assert.equal(pending.account.fills.length, 0);
assert.deepEqual(await request('/replay/' + replay.id + '/orders', { payload, key }), pending);
const next = await request('/replay/' + replay.id + '/step', { payload: { cursor: 0 } });
assert.equal(next.cursor, 1);
assert.equal(next.account.quantity, '1.00000000');
assert.ok(Number(next.account.fills[0].fee) > 0);
assert.equal(next.account.orders[0].status, 'FILLED');
assert.deepEqual(await request('/replay/' + replay.id + '/step', { payload: { cursor: 0 } }), next);
assert.equal((await request('/wallet')).usdtBalance, 10000);
console.log(JSON.stringify({
  historicalBars: [nvidia, aapl, forex, bitcoin].map(item => ({
    symbol: item.instrument.symbol, provider: item.provider, count: item.candles.length, status: item.status,
  })),
  research: research.cik, backtestFills: result.trades.length, replayFill: next.account.fills[0],
}, null, 2));
