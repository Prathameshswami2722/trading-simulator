import { decimal, settle, units } from './money.js';

export function replayAccount() {
  return { cash: units('10000'), quantity: 0n, orders: [], fills: [], nextId: 1 };
}

const notional = (price, quantity) => price * quantity / 100000000n;
const fee = value => (value + 999n) / 1000n;
const reserveCash = (price, quantity) => {
  const cost = notional(price, quantity);
  return cost + fee(cost);
};

function reserves(account) {
  let cash = 0n;
  let quantity = 0n;
  for (const order of account.orders) {
    if (order.status !== 'OPEN') continue;
    if (order.side === 'BUY') cash += reserveCash(order.limit, order.quantity);
    else quantity += order.quantity;
  }
  return { cash, quantity };
}

export function accountView(account, close) {
  const pending = reserves(account);
  const orderView = ({ quantity, limit, ...order }) => ({ ...order, quantity: decimal(quantity), limit: limit === null ? null : decimal(limit) });
  return {
    cash: decimal(account.cash), quantity: decimal(account.quantity), equity: decimal(account.cash + notional(close, account.quantity)),
    available: decimal(account.cash - pending.cash), availableQuantity: decimal(account.quantity - pending.quantity),
    orders: account.orders.map(orderView), fills: account.fills,
  };
}

function execute(account, order, price, clock) {
  const value = notional(price, order.quantity);
  const commission = fee(value);
  const result = settle(account.cash, account.quantity, order.quantity, price, order.side);
  const cash = result.cashAfter - commission;
  if (cash < 0n) throw new RangeError('Insufficient available cash after fees');
  account.cash = cash;
  account.quantity = result.assetAfter;
  order.status = 'FILLED';
  account.fills.push({
    orderId: order.id, side: order.side, price: decimal(price), quantity: decimal(order.quantity), fee: decimal(commission), time: clock / 1000,
  });
}

export function replayOrder(account, body, close, clock) {
  const { side, type, quantity: raw, limit: rawLimit } = body ?? {};
  if (!['BUY', 'SELL'].includes(side) || !['MARKET', 'LIMIT'].includes(type) ||
    typeof raw !== 'string' || (type === 'LIMIT' && typeof rawLimit !== 'string')) throw new RangeError('Invalid replay order');
  if (account.orders.length >= 100) throw new RangeError('Replay order capacity reached');
  const quantity = units(raw);
  const limit = type === 'LIMIT' ? units(rawLimit) : null;
  const price = limit ?? close;
  if (quantity <= 0n || price <= 0n || notional(price, quantity) <= 0n) throw new RangeError('Quantity or price is below replay precision');
  const pending = reserves(account);
  if (side === 'BUY' && reserveCash(price, quantity) > account.cash - pending.cash) throw new RangeError('Insufficient replay buying power');
  if (side === 'SELL' && quantity > account.quantity - pending.quantity) throw new RangeError('Insufficient available replay position');
  const order = { id: account.nextId++, type, side, quantity, limit, status: 'OPEN' };
  if (type === 'MARKET') execute(account, order, close, clock);
  account.orders.push(order);
}

export function replayCancel(account, id) {
  const order = account.orders.find(item => item.id === id && item.status === 'OPEN');
  if (!order) throw new RangeError('No open replay order with this ID');
  order.status = 'CANCELLED';
}

export function advanceOrders(account, candle, clock) {
  const open = candleUnits(candle.open);
  const low = candleUnits(candle.low);
  const high = candleUnits(candle.high);
  for (const order of account.orders.filter(item => item.status === 'OPEN')) {
    const buy = order.side === 'BUY';
    if (buy ? low > order.limit : high < order.limit) continue;
    const price = (buy ? open < order.limit : open > order.limit) ? open : order.limit;
    try {
      execute(account, order, price, clock);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      order.status = 'REJECTED';
    }
  }
}

export function candleUnits(number) {
  return units(number.toFixed(8));
}
