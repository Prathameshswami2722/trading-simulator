import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { getCandles } from '../config/binance-web.js';
import { offlineMode } from '../market/recording.js';
import { findInstrument, historicalBars, instrumentView } from '../market/registry.js';
import { accountView, advanceOrders, candleUnits, replayAccount, replayCancel, replayOrder } from '../trading/replay-account.js';

const router = Router();
const sessions = new Map();
const ttl = 30 * 60 * 1000;
const dayMs = 86400000;
const clock = session => (session.candles[session.cursor].time + (session.interval === '1d' ? 86400 : 900)) * 1000;

function view(session) {
  const candle = session.candles[session.cursor];
  return {
    id: session.id, cursor: session.cursor, finished: session.cursor === session.candles.length - 1,
    candle, clock: clock(session), interval: session.interval, currency: session.currency, provider: session.provider,
    account: accountView(session.account, candleUnits(candle.close)),
  };
}

router.post('/replay', authMiddleware, async (req, res) => {
  const { symbol, instrumentId, date } = req.body ?? {};
  if (typeof symbol !== 'string' || !/^[A-Z0-9.^-]{1,32}$/.test(symbol) ||
    typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    (instrumentId !== undefined && (typeof instrumentId !== 'string' || instrumentId.length > 90))) {
    return res.status(400).json({ message: 'Invalid replay session' });
  }
  const start = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(start) || start > Date.now() || start < 0) return res.status(400).json({ message: 'Invalid replay date' });
  try {
    const item = instrumentId ? await findInstrument(instrumentId) : null;
    if ((instrumentId || offlineMode()) && (!item || item.symbol !== symbol)) return res.status(404).json({ message: 'Unknown replay instrument' });
    const daily = item && (offlineMode() || item.family !== 'crypto');
    const interval = daily ? '1d' : '15m';
    if (item && instrumentView(item).capabilities.referenceOnly) return res.status(400).json({ message: 'Reference FX fixes lack executable OHLC data' });
    const endTime = Math.min(start + (daily ? 32 : 1) * dayMs - 1, Date.now());
    const data = item ? await historicalBars(item, { interval, before: Math.floor(endTime / 1000), count: 96, adjustment: 'raw' })
      : await getCandles(symbol, interval, { endTime, count: 96 });
    const candles = data.candles.filter(candle => candle.closed && candle.time * 1000 >= start && candle.time * 1000 <= endTime &&
      [candle.open, candle.high, candle.low, candle.close].every(price => Number.isFinite(price) && price >= 1e-8));
    if (!candles.length) return res.status(404).json({ message: 'No completed OHLC bars for this session' });
    const now = Date.now();
    for (const [id, session] of sessions) if (session.expires < now) sessions.delete(id);
    if (sessions.size >= 200) return res.status(503).json({ message: 'Replay capacity reached' });
    const session = {
      id: randomUUID(), owner: req.userId, cursor: 0, expires: now + ttl, candles, interval,
      currency: item?.currency || 'USDT', provider: data.provider, account: replayAccount(), receipts: new Set(),
    };
    sessions.set(session.id, session);
    res.status(201).json(view(session));
  } catch {
    res.status(503).json({ message: 'Historical session unavailable' });
  }
});

router.use('/replay/:id', authMiddleware, (req, res, next) => {
  const session = sessions.get(req.params.id);
  if (!session || session.expires < Date.now() || session.owner !== req.userId) return res.status(404).json({ message: 'Replay session unavailable' });
  req.replaySession = session;
  next();
});

router.post('/replay/:id/step', (req, res) => {
  const session = req.replaySession;
  const cursor = req.body?.cursor;
  if (!Number.isInteger(cursor) || cursor < 0) return res.status(400).json({ message: 'Invalid replay cursor' });
  if (cursor === session.cursor && cursor < session.candles.length - 1) {
    session.cursor++;
    advanceOrders(session.account, session.candles[session.cursor], clock(session));
    session.expires = Date.now() + ttl;
  } else if (cursor !== session.cursor - 1 && cursor !== session.cursor) {
    return res.status(409).json({ message: 'Replay cursor is out of sync' });
  }
  res.json(view(session));
});

router.post('/replay/:id/orders', (req, res) => {
  const session = req.replaySession;
  const key = req.get('Idempotency-Key');
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(key ?? '')) return res.status(400).json({ message: 'Replay order requires an idempotency key' });
  if (session.receipts.has(key)) return res.json(view(session));
  if (req.body?.cursor !== session.cursor) return res.status(409).json({ message: 'Replay moved before order arrived' });
  if (session.cursor === session.candles.length - 1 && req.body?.type === 'LIMIT') return res.status(409).json({ message: 'No later replay bars for a limit fill' });
  try {
    replayOrder(session.account, req.body, candleUnits(session.candles[session.cursor].close), clock(session));
    session.receipts.add(key);
    session.expires = Date.now() + ttl;
    res.status(201).json(view(session));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    res.status(422).json({ message: error.message });
  }
});

router.delete('/replay/:id/orders/:orderId', (req, res) => {
  const session = req.replaySession;
  try {
    replayCancel(session.account, Number(req.params.orderId));
    res.json(view(session));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    res.status(404).json({ message: error.message });
  }
});

export default router;
