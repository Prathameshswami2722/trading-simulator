import assert from 'node:assert/strict';
import test from 'node:test';
import { decimal, settle, units } from '../src/trading/money.js';
import { normalizeQuote } from '../src/config/binance-web.js';

test('settlement conserves virtual cash and units at fixed precision', () => {
  const quantity = units('0.00003456');
  const price = units('73391.41');
  const fill = settle(units('10000'), 0n, quantity, price, 'BUY');
  assert.equal(decimal(fill.cashDelta), '-2.53640712');
  assert.equal(fill.cashAfter + -fill.cashDelta, units('10000'));
  assert.equal(fill.assetAfter, quantity);
  const exit = settle(fill.cashAfter, fill.assetAfter, quantity, price, 'SELL');
  assert.equal(exit.cashAfter, units('10000'));
  assert.equal(exit.assetAfter, 0n);
});

test('invalid and unaffordable trades fail', () => {
  for (const value of ['0.000000001', '-1', '1e6', 'abc', Infinity]) {
    assert.throws(() => units(value), RangeError);
  }
  assert.throws(() => settle(units('1'), 0n, units('1'), units('2'), 'BUY'), /Insufficient/);
  assert.throws(() => settle(units('1'), 0n, units('1'), units('2'), 'SELL'), /Insufficient/);
});

test('rejects stale, future, crossed and unsupported market quotes', () => {
  const now = 1_800_000_000_000;
  const tick = { s: 'BTCUSDT', E: now, c: '100', b: '99', a: '101', P: '0.65' };
  assert.equal(normalizeQuote(tick, now).ask, '101');
  assert.equal(normalizeQuote({ ...tick, E: now - 15_001 }, now), null);
  assert.equal(normalizeQuote({ ...tick, E: now + 2001 }, now), null);
  assert.equal(normalizeQuote({ ...tick, a: '98' }, now), null);
  assert.equal(normalizeQuote({ ...tick, s: 'OTHER' }, now), null);
});
