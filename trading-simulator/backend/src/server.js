import 'dotenv/config';
import express from 'express';
import { performance } from 'node:perf_hooks';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import cors from 'cors';
import mongoose from 'mongoose';
import connectDB from './config/database.js';
import { feedMetrics, getCandles, initializeMarketSimulator, instruments, intervals, marketSnapshot } from './config/binance-web.js';
import { depthGateway, depthMetrics } from './market/depth-stream.js';
import { directory, marketMetrics, orderFlow } from './market/binance-public.js';
import { verifyIdentity } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import tradingRoutes from './routes/trading.js';
import exchangeLab from './routes/exchange-lab.js';
import replay from './routes/replay.js';
import apexMarket from './routes/apex-market.js';
import { offlineMode } from './market/recording.js';
import { refreshFamily } from './market/registry.js';
import Instrument from './models/Instrument.js';


import Order from './models/Order.js';
import Trade from './models/Trade.js';
import LedgerEntry from './models/LedgerEntry.js';
import JournalEvent from './models/JournalEvent.js';

if (!process.env.JWT_SECRET || !process.env.MONGODB_URI) {
  throw new Error('JWT_SECRET and MONGODB_URI are required');
}

const origin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin },
  allowRequest: (req, accept) => accept(null, !req.headers.origin || req.headers.origin === origin),
  maxHttpBufferSize: 4096,
});

app.disable('x-powered-by');
app.use(cors({ origin }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'no-store');
  next();
});
const requests = [];
let fills = 0;
app.use((req, res, next) => {
  const start = performance.now();
  res.on('finish', () => {
    if (req.path === '/api/orders' && req.method === 'POST' && res.statusCode === 201) fills++;
    requests.push(performance.now() - start);
    if (requests.length > 512) requests.shift();
  });
  next();
});
app.use(express.json({ limit: '16kb' }));

app.get('/api/health', (req, res) => {
  const database = mongoose.connection.readyState === 1 ? 'READY' : 'UNAVAILABLE';
  res.status(database === 'READY' ? 200 : 503).json({
    status: database === 'READY' ? 'OK' : 'DEGRADED',
    database, uptimeSeconds: Math.floor(process.uptime()), market: marketSnapshot(),
    metrics: {
      ...feedMetrics, ...marketMetrics, ...depthMetrics, fills, rssBytes: process.memoryUsage.rss(),
      websocketClients: io.of('/').sockets.size,
      subscriptions: [...io.of('/').sockets.values()].filter(socket => socket.data.market).length,
      apiLatencyMs: percentiles(requests),
    },
  });
});
function percentiles(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  return Object.fromEntries([50, 95, 99].map(p => ['p' + p, sorted[Math.ceil(p / 100 * sorted.length) - 1] ?? null]));
}

app.get('/api/market', (req, res) => res.json(marketSnapshot()));
app.use('/api/market', (req, res, next) => {
  if (offlineMode()) return res.status(503).json({ message: 'Provider is offline in demonstration mode' });
  next();
});

function validMarket(symbol, interval) {
  return instruments.some(item => item.symbol === symbol) && intervals.includes(interval);
}

app.get('/api/market/instruments', async (req, res) => {
  const { q = '' } = req.query;
  if (typeof q !== 'string' || q.length > 40) return res.status(400).json({ message: 'Invalid search' });
  try {
    const term = q.trim().toUpperCase();
    const matches = (await directory()).filter(item => item.symbol.includes(term) || item.pair.includes(term));
    matches.sort((a, b) => Number(b.base === term) - Number(a.base === term) ||
      Number(b.currency === 'USDT') - Number(a.currency === 'USDT') || a.symbol.localeCompare(b.symbol));
    res.json({ total: matches.length, instruments: matches.slice(0, 40) });
  } catch {
    res.status(503).json({ message: 'Instrument directory is unavailable' });
  }
});

app.get('/api/market/:symbol/flow', async (req, res) => {
  if (!/^[A-Z0-9]{2,32}$/.test(req.params.symbol)) return res.status(400).json({ message: 'Invalid symbol' });
  try {
    res.json(await orderFlow(req.params.symbol));
  } catch {
    res.status(503).json({ message: 'Order flow is unavailable' });
  }
});

app.get('/api/market/:symbol/candles', async (req, res) => {
  const { symbol } = req.params;
  const { interval = '1m', before, count = '200' } = req.query;
  const endTime = before === undefined ? undefined : Number(before) * 1000 - 1;
  if (!/^[A-Z0-9]{2,32}$/.test(symbol) || !intervals.includes(interval) ||
    (endTime !== undefined && (typeof before !== 'string' || !Number.isSafeInteger(endTime) || endTime <= 0 || endTime > Date.now())) ||
    typeof count !== 'string' || !/^\d{1,4}$/.test(count) || +count < 1 || +count > 1000) return res.status(400).json({ message: 'Unsupported market or interval' });
  try {
    res.json(await getCandles(symbol, interval, { endTime, count: +count }));
  } catch {
    res.status(503).json({ status: 'UNAVAILABLE', message: 'Binance Spot history is unavailable' });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api', tradingRoutes);
app.use('/api', exchangeLab);
app.use('/api', replay);
app.use('/api', apexMarket);



io.use((socket, next) => {
  try {
    socket.data.identity = verifyIdentity(socket.handshake.auth.token);
    next();
  } catch {
    next(new Error('Invalid or expired session'));
  }
});

io.on('connection', socket => {
  const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.identity.exp * 1000 - Date.now()));
  socket.once('disconnect', () => clearTimeout(expiry));
  socket.on('market:subscribe', payload => {
    const { symbol, interval } = payload ?? {};
    if (socket.data.market) socket.leave(socket.data.market);
    delete socket.data.market;
    if (!validMarket(symbol, interval)) return;
    socket.data.market = symbol + ':' + interval;
    socket.join(socket.data.market);
  });
});

const stopDepth = offlineMode() ? () => {} : depthGateway(io);

await connectDB();
await Promise.all([Order.createIndexes(), Trade.createIndexes(), LedgerEntry.createIndexes(), JournalEvent.createIndexes(), Instrument.createIndexes()]);
const stopMarket = offlineMode() ? () => {} : initializeMarketSimulator(io);
void Promise.all(['stock', 'forex', 'crypto'].map(refreshFamily));
const port = process.env.PORT || 5000;
httpServer.listen(port, process.env.BIND_HOST || '127.0.0.1', () => console.log('Paper trading API listening on port', port));

function shutdown() {
  stopMarket();
  stopDepth();
  io.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
