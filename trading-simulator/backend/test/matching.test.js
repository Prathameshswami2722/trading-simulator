import assert from 'node:assert/strict';
import test from 'node:test';
import { MatchingBook } from '../src/trading/matching-book.js';

function setup() {
  const book = new MatchingBook();
  for (const [id, price, quantity] of [['higher', 102n, 9n], ['first', 101n, 2n], ['second', 101n, 3n]]) {
    book.submit({ id, price, quantity, side: 'SELL' });
  }
  return book;
}

test('price-time priority, maker price, and partial liquidity stay deterministic', () => {
  const order = { id: 'taker', side: 'BUY', quantity: 4n, price: 103n };
  const book = setup();
  const result = book.submit(order);
  assert.deepEqual(result, setup().submit(order));
  assert.deepEqual(result.fills.map(fill => [fill.maker, fill.price, fill.quantity]),
    [['first', 101n, 2n], ['second', 101n, 2n]]);
  assert.deepEqual(book.cancel('second'), { id: 'second', status: 'CANCELLED', remaining: 1n });
  assert.throws(() => book.submit(order), /duplicate/);
});

test('FOK is atomic and IOC does not leave a resting remainder', () => {
  const book = setup();
  const before = book.snapshot();
  const order = { side: 'BUY', price: 101n, quantity: 6n };
  assert.equal(book.submit({ ...order, id: 'fok', tif: 'FOK' }).status, 'CANCELLED');
  assert.deepEqual(book.snapshot(), before);
  const result = book.submit({ ...order, id: 'ioc', tif: 'IOC' });
  assert.equal(result.remaining, 1n);
  assert.equal(result.fills.reduce((sum, fill) => sum + fill.quantity, 0n), 5n);
  assert.deepEqual(book.snapshot().bids, []);
});

test('GTC rests the unfilled remainder at the limit', () => {
  const book = setup();
  const result = book.submit({ side: 'BUY', price: 101n, quantity: 6n, id: 'gtc' });
  assert.equal(result.status, 'PARTIALLY_FILLED');
  assert.deepEqual(book.snapshot().bids, [{ price: 101n, quantity: 1n }]);
});
