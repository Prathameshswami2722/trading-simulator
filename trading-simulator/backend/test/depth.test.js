import test from 'node:test';
import assert from 'node:assert/strict';
import { DepthBook } from '../src/market/depth-book.js';

test('snapshot, overlapping updates, deletions and sequence gaps', () => {
  const book = new DepthBook();
  book.load({ lastUpdateId: 19, bids: [['99', '3'], ['98', '2']], asks: [['101', '4']] });
  assert.equal(book.update({ U: 17, u: 19, b: [['99', '0']], a: [] }), 'OLD');
  assert.equal(book.update({ U: 19, u: 21, b: [['99', '0'], ['100', '6']], a: [['101', '8']] }), 'APPLIED');
  assert.deepEqual(book.view(), { sequence: 21, bids: [['100', '6'], ['98', '2']], asks: [['101', '8']] });
  assert.equal(book.update({ U: 23, u: 23, a: [], b: [] }), 'GAP');
  assert.equal(book.view().sequence, 21);
});
