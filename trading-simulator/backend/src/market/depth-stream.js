import WebSocket from 'ws';
import { DepthBook } from './depth-book.js';
import { publicMarket } from './binance-public.js';

const maxSymbols = 8;
const maxBufferedEvents = 250;
export const depthMetrics = { gaps: 0, activeBooks: 0 };

function stream(symbol, publish) {
  let socket;
  let retry;
  let closed = false;
  let attempts = 0;
  let ready = false;
  let dirty = false;
  let lastActivity = 0;
  const book = new DepthBook();

  function connect() {
    const upstream = new WebSocket('wss://data-stream.binance.vision/ws/' + symbol.toLowerCase() + '@depth@100ms', {
      handshakeTimeout: 6000, maxPayload: 256 * 1024,
    });
    socket = upstream;
    let pending = [];
    let loading = false;
    ready = false;
    dirty = false;
    const activity = () => { lastActivity = Date.now(); };
    upstream.on('open', activity);
    upstream.on('ping', activity);
    upstream.on('message', async payload => {
      activity();
      let event;
      try { event = JSON.parse(payload); } catch { return; }
      if (event?.e !== 'depthUpdate' || event.s !== symbol) return;
      if (ready) {
        const outcome = book.update(event);
        if (outcome === 'GAP') {
          depthMetrics.gaps++;
          upstream.terminate();
        } else if (outcome === 'APPLIED') dirty = true;
        return;
      }

      pending.push(event);
      if (pending.length > maxBufferedEvents) {
        upstream.terminate();
        return;
      }
      if (loading) return;
      loading = true;
      try {
        const snapshot = await publicMarket('depth', { symbol, limit: 1000 }, 0);
        if (closed || socket !== upstream || upstream.readyState !== WebSocket.OPEN) return;
        book.load(snapshot);
        for (const update of pending) if (book.update(update) === 'GAP') {
          depthMetrics.gaps++;
          upstream.terminate();
          return;
        }
        pending = [];
        ready = true;
        dirty = true;
        attempts = 0;
      } catch {
        upstream.terminate();
      }
    });
    upstream.on('error', () => upstream.terminate());
    upstream.on('close', () => {
      ready = false;
      publish({ symbol, status: 'RESYNCING' });
      if (!closed) retry = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(attempts++, 4)));
    });
  }

  connect();
  const timer = setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN && Date.now() - lastActivity > 45000) socket.terminate();
    if (ready && dirty) {
      dirty = false;
      publish({ symbol, status: 'LIVE', ...book.view() });
    }
  }, 200);
  return () => {
    closed = true;
    clearTimeout(retry);
    clearInterval(timer);
    socket?.terminate();
  };
}

export function depthGateway(io) {
  const active = new Map();

  function leave(socket) {
    const symbol = socket.data.depth;
    const subscription = active.get(symbol);
    if (!subscription) return;
    socket.leave('depth:' + symbol);
    delete socket.data.depth;
    subscription.clients--;
    if (!subscription.clients) {
      subscription.stop();
      active.delete(symbol);
      depthMetrics.activeBooks = active.size;
    }
  }

  io.on('connection', socket => {
    socket.on('market:depth', symbol => {
      if (typeof symbol !== 'string' || !/^[A-Z0-9]{2,32}$/.test(symbol) || socket.data.depth === symbol) return;
      leave(socket);
      if (!active.has(symbol)) {
        if (active.size >= maxSymbols) {
          socket.emit('market.depth', { symbol, status: 'CAPACITY' });
          return;
        }
        const stop = stream(symbol, event => io.to('depth:' + symbol).volatile.emit('market.depth', event));
        active.set(symbol, { stop, clients: 0 });
        depthMetrics.activeBooks = active.size;
      }
      socket.data.depth = symbol;
      active.get(symbol).clients++;
      socket.join('depth:' + symbol);
    });
    socket.on('market:depth:leave', () => leave(socket));
    socket.on('disconnect', () => leave(socket));
  });

  return () => {
    for (const subscription of active.values()) subscription.stop();
    active.clear();
    depthMetrics.activeBooks = 0;
  };
}
