import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Trade from '../models/Trade.js';
import User from '../models/User.js';
import LedgerEntry from '../models/LedgerEntry.js';
import JournalEvent from '../models/JournalEvent.js';
import { accountUnits, openingEvent, postings, reconcile } from '../trading/journal.js';
import { instruments, marketSnapshot } from '../config/binance-web.js';
import { decimal, settle, units } from '../trading/money.js';

function walletView(user) {
  const balances = user.wallet.toObject();
  for (const field of Object.keys(balances)) {
    if (user.settlement?.[field] != null) balances[field] = Number(user.settlement[field].toString());
  }
  return balances;
}

function requestError(status, message) {
  return Object.assign(new Error(message), { status });
}

const endpoint = handler => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.code === 20) return res.status(503).json({ message: 'Paper settlement requires transaction-capable MongoDB' });
    console.error('Trading operation failed:', error.name);
    res.status(500).json({ message: 'Trading operation failed' });
  }
};

export const getWallet = endpoint(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw requestError(404, 'Account not found');
  res.json(walletView(user));
});

function list(model, time) {
  return endpoint(async (req, res) => {
    const before = req.query.before;
    if (before && (typeof before !== 'string' || Number.isNaN(Date.parse(before)))) {
      throw requestError(400, 'Invalid history timestamp');
    }
    const filter = { userId: req.userId };
    if (before) filter[time] = { $lt: new Date(before) };
    res.json(await model.find(filter).sort({ [time]: -1, _id: -1 }).limit(200).lean());
  });
}

export const getOrders = list(Order, 'createdAt');
export const getTrades = list(Trade, 'time');

export const createOrderHandler = (getMarket = marketSnapshot) => endpoint(async (req, res) => {
  const { type, amount, pair = 'BTC/USDT' } = req.body ?? {};
  const instrument = instruments.find(item => item.pair === pair);
  const idempotencyKey = req.get('Idempotency-Key');
  if (!instrument || !['BUY', 'SELL'].includes(type) || !['number', 'string'].includes(typeof amount)) {
    throw requestError(400, 'Specify a supported pair, side and quantity');
  }
  if (idempotencyKey !== undefined && !/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
    throw requestError(400, 'Invalid idempotency key');
  }
  let quantity;
  try { quantity = units(amount); } catch (error) { throw requestError(400, error.message); }
  if (quantity === 0n) throw requestError(400, 'Quantity must be positive');
  const quantityExact = decimal(quantity);
  const replayFilter = { userId: req.userId, idempotencyKey };
  const session = await mongoose.startSession();
  let result;

  function replay(order, user) {
    if (order.type !== type || order.pair !== pair || order.quantityExact !== quantityExact) {
      throw requestError(409, 'Idempotency key already used for a different order');
    }
    return { order, wallet: walletView(user), replayed: true };
  }

  try {
    result = await session.withTransaction(async () => {
      const user = await User.findById(req.userId).session(session);
      if (!user) throw requestError(404, 'Account not found');
      if (idempotencyKey) {
        const existing = await Order.findOne(replayFilter).session(session);
        if (existing) return replay(existing, user);
      }

      const quote = getMarket().quotes.find(item => item.symbol === instrument.symbol);
      if (quote?.status !== 'LIVE') throw requestError(503, 'A fresh market quote is required');

      const priceExact = type === 'BUY' ? quote.ask : quote.bid;
      let settlement;
      try {
        settlement = settle(accountUnits(user, 'usdtBalance'), accountUnits(user, instrument.balance),
          quantity, units(priceExact), type);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        throw requestError(422, error.message);
      }

      const opening = await JournalEvent.exists({ userId: user.id, key: 'opening' }).session(session)
        ? null : openingEvent(user);

      const { cashAfter, assetAfter, cashDelta, assetDelta } = settlement;
      user.set('settlement.usdtBalance', decimal(cashAfter));
      user.set('settlement.' + instrument.balance, decimal(assetAfter));
      // Legacy consumers retain the original numeric wallet representation.
      user.wallet.usdtBalance = Number(decimal(cashAfter));
      user.wallet[instrument.balance] = Number(decimal(assetAfter));
      await user.save({ session });
      if (opening) await JournalEvent.create([opening], { session });

      const fields = { userId: user.id, pair, type, price: Number(priceExact), amount: Number(quantityExact) };
      const [order] = await Order.create([{ ...fields, idempotencyKey, quantityExact, priceExact, status: 'FILLED' }], { session });
      await Trade.create([{ ...fields, volume: fields.amount, orderId: order.id, quantityExact, priceExact }], { session });
      await LedgerEntry.create([{
        userId: user.id, orderId: order.id, pair, cashDelta: decimal(cashDelta), assetDelta: decimal(assetDelta),
        cashAfter: decimal(cashAfter), assetAfter: decimal(assetAfter),
      }], { session });
      await JournalEvent.create([{
        userId: user.id, key: order.id, type: 'PAPER_FILL', postings: postings({ USDT: cashDelta, [pair.split('/')[0]]: assetDelta }),
      }], { session });
      return { order, wallet: walletView(user), replayed: false };
    });
  } catch (error) {
    if (error.code !== 11000 || !idempotencyKey) throw error;
    const [order, user] = await Promise.all([Order.findOne(replayFilter), User.findById(req.userId)]);
    if (!order || !user) throw error;
    result = replay(order, user);
  } finally {
    await session.endSession();
  }
  res.status(result.replayed ? 200 : 201).json(result);
});

export const createOrder = createOrderHandler();

export const cancelOrder = endpoint(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw requestError(404, 'Order not found');
  const filter = { _id: req.params.id, userId: req.userId };
  const order = await Order.findOneAndUpdate({ ...filter, status: 'OPEN' }, { $set: { status: 'CANCELLED' } }, { new: true });
  if (!order) {
    if (!await Order.exists(filter)) throw requestError(404, 'Order not found');
    throw requestError(409, 'Only open orders can be cancelled');
  }
  res.json({ order });
});

export const getReconciliation = endpoint(async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const report = await session.withTransaction(async () => {
      const user = await User.findById(req.userId).session(session);
      if (!user) throw requestError(404, 'Account not found');
      const sums = await JournalEvent.aggregate([
        { $match: { userId: user._id } },
        { $unwind: '$postings' },
        { $group: { _id: { asset: '$postings.asset', account: '$postings.account' }, total: { $sum: '$postings.quantity' } } },
      ]).session(session);
      return reconcile(sums, user);
    }, { readConcern: { level: 'snapshot' } });
    res.json(report);
  } finally {
    await session.endSession();
  }
});
