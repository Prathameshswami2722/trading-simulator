export class DepthBook {
  #bids = new Map();
  #asks = new Map();
  sequence = null;

  #apply(book, updates) {
    for (const [price, quantity] of updates) {
      if (Number(quantity) === 0) book.delete(price);
      else book.set(price, quantity);
    }
  }

  load(snapshot) {
    this.#bids.clear();
    this.#asks.clear();
    this.#apply(this.#bids, snapshot.bids);
    this.#apply(this.#asks, snapshot.asks);
    this.sequence = snapshot.lastUpdateId;
  }

  update(event) {
    if (!Number.isSafeInteger(event.U) || !Number.isSafeInteger(event.u) || event.U > event.u || this.sequence === null) return 'GAP';
    if (event.u <= this.sequence) return 'OLD';
    if (event.U > this.sequence + 1) return 'GAP';
    this.#apply(this.#bids, event.b);
    this.#apply(this.#asks, event.a);
    this.sequence = event.u;
    return 'APPLIED';
  }

  view(limit = 20) {
    const sorted = (map, direction) => [...map].sort((a, b) => direction * (Number(a[0]) - Number(b[0]))).slice(0, limit);
    return { sequence: this.sequence, bids: sorted(this.#bids, -1), asks: sorted(this.#asks, 1) };
  }
}
