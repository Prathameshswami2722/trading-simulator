import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMarketHistory } from '../src/market/market-history.js';
import { statements } from '../src/market/sec-research.js';
import { providerRead } from '../src/market/provider-http.js';
import { accountView, advanceOrders, candleUnits, replayAccount, replayCancel, replayOrder } from '../src/trading/replay-account.js';

test('daily stock candles preserve OHLCV and FX bid bars omit quoted size', () => {
  const source = [
    { timestamp: '2026-12-04T05:00:00Z', open: 140.05, high: 141.18, low: 136.51, close: 138.81, volume: 345830900 },
    { timestamp: '2026-12-03T05:00:00Z', open: 153.1, high: 153.43, low: 146.1, close: 150.57, volume: 0 },
  ].map(JSON.stringify).join('\n');
  const bars = parseMarketHistory(source, false);
  assert.ok(bars[0].time < bars[1].time);
  assert.equal(bars[1].volume, 345830900);
  assert.equal(parseMarketHistory(source, true)[1].volume, null);
});

test('SEC facts separate fiscal durations and prefer the latest restatement', () => {
  const old = { form: '10-K', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-01', val: 10 };
  const amended = { ...old, form: '10-K/A', filed: '2025-02-20', val: 12 };
  const quarter = { ...old, form: '10-Q', start: '2024-04-01', end: '2024-06-30', filed: '2024-07-20', val: 4 };
  const facts = { Revenues: { units: { USD: [old, amended, quarter] } } };
  assert.deepEqual(statements(facts, '10', 'annual')[0].metrics[0].points.map(p => p.value), [12]);
  assert.deepEqual(statements(facts, '10', 'quarterly')[0].metrics[0].points.map(p => p.value), [4]);
});

test('quota exhaustion retains a fresh cached result and rejects a cache miss', async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; return Response.json({ price: 1 }); };
  try {
    const first = new URL('https://example.test/first');
    const options = { perMinute: 1 };
    assert.deepEqual(await providerRead('fixture', first, options), { price: 1 });
    assert.deepEqual(await providerRead('fixture', first, options), { price: 1 });
    await assert.rejects(providerRead('fixture', new URL('https://example.test/second'), options), { status: 429 });
    assert.equal(requests, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('replay limits reserve funds, fill only against later bars, and charge exact fees', () => {
  const account = replayAccount();
  const current = candleUnits(90);
  replayOrder(account, { type: 'LIMIT', side: 'BUY', quantity: '50', limit: '100' }, current, 0);
  assert.equal(accountView(account, current).available, '4995.00000000');
  assert.equal(account.fills.length, 0);
  assert.throws(() => replayOrder(account, { type: 'LIMIT', side: 'BUY', quantity: '50', limit: '100' }, current, 0), /buying power/);
  advanceOrders(account, { open: 101, low: 101, high: 102 }, 86400000);
  assert.equal(account.orders[0].status, 'OPEN');
  advanceOrders(account, { open: 95, low: 91, high: 102 }, 172800000);
  assert.equal(account.orders[0].status, 'FILLED');
  assert.equal(account.fills[0].price, '95.00000000');
  assert.equal(account.fills[0].fee, '4.75000000');
  assert.equal(accountView(account, current).cash, '5245.25000000');
  replayOrder(account, { type: 'LIMIT', side: 'SELL', quantity: '50', limit: '99' }, current, 172800000);
  assert.equal(accountView(account, current).availableQuantity, '0.00000000');
  replayCancel(account, 2);
  assert.equal(accountView(account, current).availableQuantity, '50.00000000');
});
