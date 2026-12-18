import assert from 'node:assert/strict';
import test from 'node:test';
import { simulate, replayTrade } from './backtest.js';

test('signals at close execute only at the next candle open', () => {
  const candles = [5, 4, 3, 8, 9, 2, 1].map((close, i) => ({ close, open: i === 4 ? 11 : close, time: i }));
  const settings = { fast: 2, slow: 3, capital: 110, feeBps: 0, slippageBps: 0, allocation: 100 };
  const result = simulate(candles, settings);
  assert.deepEqual(simulate(candles, settings), result);
  assert.equal(result.trades[0].side, 'BUY');
  assert.equal(result.trades[0].time, 4);
  assert.equal(result.trades[0].price, 11);
  assert.equal(simulate(candles.slice(0, 4), settings).trades.length, 0);
});

test('replay fees reduce marked equity without changing live account state', () => {
  const opening = { cash: 100, quantity: 0 };
  const filled = replayTrade(opening, 'BUY', 10);
  assert.ok(filled.quantity < 10);
  assert.equal(opening.cash, 100);
  assert.ok(replayTrade(filled, 'SELL', 10).cash < 100);
});
