import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { io } from 'socket.io-client';

const target = new URL(process.env.PAPER_LOAD_URL || 'http://localhost:5102');
if (target.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
  throw new Error('Use an isolated localhost paper deployment.');
}
const concurrent = Number(process.argv[2] || 20);
if (!Number.isInteger(concurrent) || concurrent < 1 || concurrent > 200) throw new Error('Client count must be 1–200.');

let token;
let incomingQuotes = 0;
let incomingCandles = 0;
const sockets = [];

async function request(path, payload, key) {
  const response = await fetch(new URL('/api' + path, target), {
    method: payload ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(key && { 'Idempotency-Key': key }),
    },
    body: payload && JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

function connect() {
  const socket = io(target.origin, { auth: { token }, timeout: 4000, reconnection: false });
  sockets.push(socket);
  socket.on('market:update', () => incomingQuotes++);
  socket.on('market.candle', () => incomingCandles++);
  return new Promise(resolve => {
    socket.once('connect_error', () => resolve(false));
    socket.once('connect', () => {
      socket.emit('market:subscribe', { symbol: 'BTCUSDT', interval: '1m' });
      resolve(true);
    });
  });
}

try {
  const name = 'load-' + randomUUID() + '@example.test';
  const registration = await request('/auth/register', { email: name, password: randomUUID() });
  if (registration.status !== 201) throw new Error('Could not create the test account.');
  token = registration.body.token;
  const { body: market } = await request('/market');
  if (!market.quotes.some(quote => quote.symbol === 'BTCUSDT' && quote.status === 'LIVE')) {
    throw new Error('Wait for a fresh BTCUSDT quote on the preview.');
  }

  const wsStart = performance.now();
  const accepted = (await Promise.all(Array.from({ length: concurrent }, connect))).filter(Boolean).length;
  const connectMs = performance.now() - wsStart;
  const sampleStart = performance.now();
  await wait(3000);
  const sampleSeconds = (performance.now() - sampleStart) / 1000;
  const quoteDeliveries = incomingQuotes;
  const candleDeliveries = incomingCandles;

  const start = performance.now();
  const attempts = await Promise.all(Array.from({ length: concurrent }, async () => {
    const began = performance.now();
    try {
      const result = await request('/orders', { type: 'BUY', pair: 'BTC/USDT', amount: '0.00001' }, randomUUID());
      return { latency: performance.now() - began, status: result.status };
    } catch {
      return { latency: performance.now() - began, status: 0 };
    }
  }));
  const elapsed = performance.now() - start;
  const fills = attempts.filter(attempt => attempt.status === 201).length;
  const samples = attempts.map(attempt => attempt.latency).sort((a, b) => a - b);
  const { body: report } = await request('/ledger/reconciliation');
  const { body: health } = await request('/health');
  console.log(JSON.stringify({
    clientsRequested: concurrent, clientsConnected: accepted, connectMs: Math.round(connectMs),
    sampleSeconds, quoteDeliveries, candleDeliveries,
    orders: concurrent, fills, errors: concurrent - fills, fillsPerSecond: fills / elapsed * 1000,
    orderLatencyMs: Object.fromEntries([50, 95, 99].map(p => ['p' + p, Math.round(samples[Math.ceil(p * samples.length / 100) - 1])])),
    journal: report.journalStatus, rssMiB: Math.round(health.metrics.rssBytes / 1048576),
  }, null, 2));
  if (fills !== concurrent || accepted !== concurrent || report.journalStatus !== 'RECONCILED') process.exitCode = 1;
} finally {
  for (const socket of sockets) socket.disconnect();
}
