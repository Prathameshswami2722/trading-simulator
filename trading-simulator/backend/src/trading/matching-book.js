/**
 * Deterministic single-instrument matching core. Price and quantity are integer
 * ticks and lots. Account reservation and durable storage belong to the caller.
 */
export class MatchingBook {
  #bids = new Map();
  #asks = new Map();
  #seen = new Set();
  #sequence = 0;

  snapshot() {
    return {
      bids: this.#levels(this.#bids, 'BUY'),
      asks: this.#levels(this.#asks, 'SELL'),
    };
  }

  #prices(book, side) {
    return [...book.keys()].sort((a, b) => a === b ? 0 : (a < b) === (side === 'SELL') ? -1 : 1);
  }

  #levels(book, side) {
    return this.#prices(book, side).map(price => ({
      price, quantity: book.get(price).reduce((sum, item) => sum + item.remaining, 0n),
    }));
  }

  submit({ id, side, quantity, price = null, tif = price === null ? 'IOC' : 'GTC' }) {
    if (typeof id !== 'string' || !id || this.#seen.has(id) ||
      !['BUY', 'SELL'].includes(side) || !['GTC', 'IOC', 'FOK'].includes(tif) ||
      typeof quantity !== 'bigint' || quantity <= 0n ||
      (price === null ? tif === 'GTC' : typeof price !== 'bigint' || price <= 0n)) throw new RangeError('Invalid or duplicate order');
    this.#seen.add(id);
    const buy = side === 'BUY';
    const opposing = buy ? this.#asks : this.#bids;
    const own = buy ? this.#bids : this.#asks;
    const prices = this.#prices(opposing, buy ? 'SELL' : 'BUY')
      .filter(level => price === null || (buy ? level <= price : level >= price));
    if (tif === 'FOK' && prices.reduce((sum, level) =>
      opposing.get(level).reduce((size, item) => size + item.remaining, sum), 0n) < quantity) {
      return { id, status: 'CANCELLED', remaining: quantity, fills: [] };
    }

    let remaining = quantity;
    const fills = [];
    for (const level of prices) {
      const queue = opposing.get(level);
      while (remaining > 0n && queue.length) {
        const maker = queue[0];
        const filled = maker.remaining < remaining ? maker.remaining : remaining;
        maker.remaining -= filled;
        remaining -= filled;
        fills.push({ sequence: ++this.#sequence, maker: maker.id, taker: id, price: level, quantity: filled });
        if (!maker.remaining) queue.shift();
      }
      if (!queue.length) opposing.delete(level);
      if (!remaining) break;
    }
    if (remaining && tif === 'GTC') {
      if (!own.has(price)) own.set(price, []);
      own.get(price).push({ id, remaining });
    }
    const status = !remaining ? 'FILLED' : tif === 'GTC' ? (fills.length ? 'PARTIALLY_FILLED' : 'OPEN') : 'CANCELLED';
    return { id, status, remaining, fills };
  }

  cancel(id) {
    for (const book of [this.#bids, this.#asks]) {
      for (const [price, queue] of book) {
        const index = queue.findIndex(item => item.id === id);
        if (index < 0) continue;
        const [order] = queue.splice(index, 1);
        if (!queue.length) book.delete(price);
        return { id, status: 'CANCELLED', remaining: order.remaining };
      }
    }
    return null;
  }
}
