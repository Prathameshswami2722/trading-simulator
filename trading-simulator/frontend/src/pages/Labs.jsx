import { useCallback, useEffect, useRef, useState } from 'react';
import { publicApi } from '../api';
import { useAuth } from '../context/auth-session';
import MarketChart from '../components/MarketChart';
import { marketHistory } from '../market-data';
import { simulate } from '../quant/backtest';

const format = (value, digits = 2) => value == null ? '—' : Number(value).toLocaleString('en-US', { maximumFractionDigits: digits });
const time = value => new Date(value).toISOString().slice(0, 16).replace('T', ' ');
const pct = value => value == null ? '—' : format(value * 100) + '%';
const today = () => new Date().toISOString().slice(0, 10);

function Page({ title, description, children }) {
  return <><header className="page-heading"><h1>{title}</h1><p>{description}</p></header>{children}</>;
}

function Numeric({ label, name, value, step = 1, min = 0 }) {
  return <label>{label}<input type="number" required name={name} defaultValue={value} step={step} min={min} /></label>;
}

async function loadHistory(instrument, interval, day, count) {
  const before = Math.min(Math.floor(Date.now() / 1000), Date.parse(day + 'T00:00:00Z') / 1000 + 86400);
  const { data } = await marketHistory(instrument, { interval, before, count });
  return { ...data, candles: data.candles.filter(candle => candle.closed) };
}

function Curve({ points, drawdown = false }) {
  if (!points.length) return null;
  const values = points.flatMap(point => drawdown ? [point.drawdown, 0] : [point.equity, point.benchmark]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const line = field => points.map((point, index) =>
    (10 + index / Math.max(1, points.length - 1) * 770) + ',' + (155 - (point[field] - low) / (high - low || 1) * 135)
  ).join(' ');
  return <svg className="lab-curve" viewBox="0 0 800 170" role="img" aria-label={drawdown ? 'Drawdown through time' : 'Strategy equity and buy-and-hold benchmark'}>
    {[25, 70, 115, 155].map(y => <line key={y} x1="10" x2="780" y1={y} y2={y} stroke="#252D3A" />)}
    {!drawdown && <polyline points={line('benchmark')} fill="none" stroke="#8A96A8" strokeWidth="2" />}
    <polyline points={line(drawdown ? 'drawdown' : 'equity')} fill="none" stroke={drawdown ? '#F04465' : '#4F8CFF'} strokeWidth="2" />
  </svg>;
}

function TradeLog({ trades }) {
  return <div className="table-scroll"><table><thead><tr><th>Time (UTC)</th><th>Side</th><th>Price</th><th>Quantity</th><th>Fees</th><th>Closed P&L</th></tr></thead>
    <tbody>{trades.map((trade, i) => <tr key={i}><td>{time(trade.time * 1000)}</td><td className={trade.side === 'BUY' ? 'positive' : 'negative'}>{trade.side}</td>
      <td>{format(trade.price, 8)}</td><td>{format(trade.quantity, 8)}</td><td>{format(trade.fee)}</td><td>{format(trade.pnl)}</td></tr>)}
      {!trades.length && <tr><td colSpan={6}>No fills in this session.</td></tr>}</tbody></table></div>;
}

export function StrategyLab({ symbol, instrument }) {
  const [job, setJob] = useState({ result: null, busy: false, error: '' });

  async function run(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setJob({ result: null, busy: true, error: '' });
    try {
      const { candles, provider } = await loadHistory(instrument, form.interval, form.date, +form.count);
      const settings = Object.fromEntries(['fast', 'slow', 'capital', 'feeBps', 'slippageBps', 'allocation'].map(key => [key, Number(form[key])]));
      const result = simulate(candles, { ...settings, rule: form.rule });
      setJob({ result: { ...result, provider }, busy: false, error: '' });
    } catch (error) {
      setJob({ result: null, busy: false, error: error instanceof RangeError ? error.message : 'Historical candles are unavailable.' });
    }
  }

  const result = job.result;
  return <Page title="Strategy Lab" description={symbol + ' · Historical OHLC · long-only simulation'}>
    {instrument.capabilities?.referenceOnly || instrument.intervals?.length === 0 ? <p className="notice">This instrument has no supported OHLC dataset for strategy execution.</p> : <form className="panel lab-form" onSubmit={run}>
      <label>Strategy<select name="rule"><option value="crossover">Moving average crossover</option><option value="momentum">Momentum ±1%</option></select></label>
      <label>Interval<select name="interval">{(instrument.intervals ?? ['1h', '15m', '4h', '1d']).map(interval => <option key={interval}>{interval}</option>)}</select></label>
      <label>Through (UTC)<input type="date" name="date" required defaultValue={today()} max={today()} /></label>
      <label>Candle count<select name="count"><option>500</option><option>200</option><option>1000</option></select></label>
      <Numeric label="Fast window" name="fast" value={10} min={2} /><Numeric label="Slow / warmup window" name="slow" value={30} min={3} />
      <Numeric label="Capital (quote currency)" name="capital" value={10000} min={1} />
      <Numeric label="Allocation (%)" name="allocation" value={90} min={1} />
      <Numeric label="Fee (bps)" name="feeBps" value={10} /><Numeric label="Slippage (bps)" name="slippageBps" value={5} />
      <button className="primary" disabled={job.busy}>{job.busy ? 'Running…' : 'Run backtest'}</button>
    </form>}
    {job.error && <p role="alert" className="notice negative">{job.error}</p>}
    <p className="lab-note">Signals use closed candles. Execution occurs at the next open. Open positions are marked at the final close. The buy-and-hold benchmark excludes fees.</p>
    {result && <>
      <div className="metrics">{[['Return', pct(result.return)], ['Max drawdown', pct(result.drawdown)], ['Win rate', pct(result.winRate)], ['Profit factor', format(result.profitFactor)]].map(([label, value]) => <div className="panel" key={label}><span>{label}</span><strong className="mono">{value}</strong></div>)}</div>
      <div className="lab-columns"><section className="panel"><header><h2>Equity vs. benchmark</h2><small>{result.provider} · Strategy / buy and hold</small></header><Curve points={result.curve} /></section>
        <section className="panel"><header><h2>Drawdown</h2></header><Curve points={result.curve} drawdown /></section></div>
      <section className="panel activity"><header><h2>Trade log</h2></header><TradeLog trades={result.trades} /></section>
    </>}
  </Page>;
}

export function ReplayLab({ symbol, instrument }) {
  const { api } = useAuth();
  const [candles, setCandles] = useState([]);
  const [session, setSession] = useState(null);
  const stepping = useRef(false);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [executing, setExecuting] = useState(false);
  const pendingOrder = useRef(null);
  const [orderType, setOrderType] = useState('LIMIT');
  const account = session?.account;
  const [status, setStatus] = useState({ busy: false, error: '' });
  const current = session?.candle;
  const finished = session?.finished;
  const step = useCallback(async () => {
    if (!session || session.finished || stepping.current || executing) return;
    stepping.current = true;
    try {
      const { data } = await api.post('/replay/' + session.id + '/step', { cursor: session.cursor });
      if (data.cursor > session.cursor) {
        setCandles(previous => [...previous, data.candle]);
        setSession(data);
      }
      setStatus({ busy: false, error: '' });
    } catch (error) {
      setPlaying(false);
      setStatus({ busy: false, error: error.response?.data?.message || 'Replay step failed.' });
    } finally {
      stepping.current = false;
    }
  }, [api, session, executing]);

  useEffect(() => {
    if (!playing || finished) return;
    const timer = setTimeout(step, 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, finished, step, speed]);

  async function load(event) {
    event.preventDefault();
    if (stepping.current || executing) return;
    const date = new FormData(event.currentTarget).get('date');
    setPlaying(false);
    setCandles([]);
    setSession(null);
    setStatus({ busy: true, error: '' });
    try {
      const { data } = await api.post('/replay', { symbol, date, instrumentId: instrument.id });
      setCandles([data.candle]);
      setSession(data);
      setStatus({ busy: false, error: '' });
    } catch (error) {
      setStatus({ busy: false, error: error.response?.data?.message || 'No historical session could be loaded for that date.' });
    }
  }

  async function execute(event) {
    event.preventDefault();
    if (!current || executing || stepping.current) return;
    const payload = { ...Object.fromEntries(new FormData(event.currentTarget)), cursor: session.cursor, type: orderType };
    const fingerprint = JSON.stringify(payload);
    if (pendingOrder.current?.fingerprint !== fingerprint) pendingOrder.current = { key: crypto.randomUUID(), fingerprint };
    setExecuting(true);
    try {
      const { data } = await api.post('/replay/' + session.id + '/orders', payload, { headers: { 'Idempotency-Key': pendingOrder.current.key } });
      setSession(data);
      pendingOrder.current = null;
      setStatus({ busy: false, error: '' });
    } catch (error) {
      setStatus({ busy: false, error: error.response?.data?.message || 'Replay order status could not be confirmed. Retry the same order.' });
    } finally {
      setExecuting(false);
    }
  }

  async function cancel(orderId) {
    if (executing || stepping.current) return;
    setExecuting(true);
    try {
      const { data } = await api.delete('/replay/' + session.id + '/orders/' + orderId);
      setSession(data);
      setStatus({ busy: false, error: '' });
    } catch (error) {
      setStatus({ busy: false, error: error.response?.data?.message || 'Replay cancellation unavailable.' });
    } finally {
      setExecuting(false);
    }
  }

  return <Page title="Market Replay" description={symbol + ' · Historical bars · isolated replay account'}>
    <form className="panel lab-form" onSubmit={load}>
      <label>Session date (UTC)<input type="date" name="date" required defaultValue={new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)} max={today()} /></label>
      <button className="primary" disabled={status.busy || executing}>{status.busy ? 'Loading…' : 'Load session'}</button>
    </form>
    {status.error && <p role="alert" className="notice negative">{status.error}</p>}
    {current && <>
      <div className="lab-bar">
        <button disabled={finished} onClick={() => setPlaying(!playing)}>{playing && !finished ? 'Pause' : 'Play'}</button>
        <button disabled={finished || playing} onClick={step}>Step one candle</button>
        <select value={speed} onChange={event => setSpeed(+event.target.value)} aria-label="Replay speed"><option value={1}>1×</option><option value={4}>4×</option><option value={12}>12×</option></select>
        <span>{time(session.clock)} UTC {finished && '· Session complete'}</span>
        <span>{session.provider} · {session.interval}</span>
      </div>
      <section className="panel"><header><h2>Replayed price</h2><span>Marked equity {format(account.equity)} {session.currency}</span></header>
        <MarketChart candles={candles} mode="Candles" />
      </section>
      <p className="lab-note">Market orders use the displayed close. Limit orders can fill from the next bar, at the limit or a better opening price. All fills charge 10 bps.</p>
      <form className="panel lab-form" onSubmit={execute}>
        <label>Side<select name="side"><option>BUY</option><option>SELL</option></select></label>
        <label>Type<select value={orderType} onChange={event => setOrderType(event.target.value)}><option>LIMIT</option><option>MARKET</option></select></label>
        <label>Quantity<input name="quantity" inputMode="decimal" defaultValue="1" required /></label>
        {orderType === 'LIMIT' && <label>Limit ({session.currency})<input name="limit" inputMode="decimal" placeholder={format(current.close, 8).replaceAll(',', '')} required /></label>}
        <button className="primary" disabled={executing || (orderType === 'LIMIT' && finished)}>Place replay order</button>
      </form>
      <div className="metrics">{[['Cash', account.cash], ['Available buying power', account.available], ['Position', account.quantity], ['Available quantity', account.availableQuantity]].map(([label, value]) =>
        <div className="panel" key={label}><span>{label}</span><strong className="mono">{format(value, 8)}</strong></div>)}</div>
      <section className="panel"><header><h2>Replay orders</h2></header><div className="table-scroll"><table><thead><tr><th>ID</th><th>Side</th><th>Type</th><th>Quantity</th><th>Limit</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {account.orders.map(order => <tr key={order.id}><td>{order.id}</td><td>{order.side}</td><td>{order.type}</td><td>{format(order.quantity, 8)}</td><td>{format(order.limit, 8)}</td><td>{order.status}</td>
          <td>{order.status === 'OPEN' && <button disabled={executing} onClick={() => cancel(order.id)}>Cancel</button>}</td></tr>)}
        {!account.orders.length && <tr><td colSpan={7}>No replay orders.</td></tr>}
      </tbody></table></div></section>
      <section className="panel activity"><header><h2>Replay fills</h2></header><TradeLog trades={account.fills} /></section>
    </>}
  </Page>;
}

export function ExchangeLab() {
  const { api } = useAuth();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const { data } = await api.post('/exchange-lab', Object.fromEntries(new FormData(event.currentTarget)));
      setResult(data);
    } catch (issue) {
      setError(issue.response?.data?.message || 'Matching simulation unavailable.');
    } finally {
      setBusy(false);
    }
  }
  return <Page title="Matching Lab" description="Synthetic liquidity · integer ticks and lots · isolated from account balances">
    <form className="panel lab-form" onSubmit={run}>
      <label>Side<select name="side"><option>BUY</option><option>SELL</option></select></label>
      <Numeric label="Limit ticks (0 = market)" name="price" value={101} />
      <Numeric label="Lots" name="quantity" value={8} min={1} />
      <label>Time in force<select name="tif"><option>GTC</option><option>IOC</option><option>FOK</option></select></label>
      <button className="primary" disabled={busy}>{busy ? 'Matching…' : 'Run matching scenario'}</button>
    </form>
    <p className="lab-note">Each run starts with the same synthetic orders, including two FIFO makers at ask 101. For a market order, select IOC or FOK.</p>
    {error && <p role="alert" className="notice negative">{error}</p>}
    {result && <>
      <div className="lab-columns">{[['Before', result.before], ['After', result.after]].map(([label, book]) => <section key={label} className="panel"><header><h2>{label}</h2></header><DepthTable book={book} /></section>)}</div>
      <section className="panel activity"><header><h2>Execution trace</h2><span>{result.result.status} · {result.result.remaining} lots unfilled</span></header>
        <table><thead><tr><th>Sequence</th><th>Maker</th><th>Price (ticks)</th><th>Quantity (lots)</th></tr></thead><tbody>
          {result.result.fills.map(fill => <tr key={fill.sequence}><td>{fill.sequence}</td><td>{fill.maker}</td><td>{fill.price}</td><td>{fill.quantity}</td></tr>)}
          {!result.result.fills.length && <tr><td colSpan={4}>No fills.</td></tr>}</tbody></table>
      </section>
    </>}
  </Page>;
}

function DepthTable({ book }) {
  return <table><thead><tr><th>Bid price</th><th>Bid size</th><th>Ask price</th><th>Ask size</th></tr></thead><tbody>
    {Array.from({ length: Math.max(book.bids.length, book.asks.length) }, (_, i) => {
      const bid = book.bids[i];
      const ask = book.asks[i];
      return <tr key={i}><td className="positive">{bid?.price ?? '—'}</td><td>{bid?.quantity ?? '—'}</td>
        <td className="negative">{ask?.price ?? '—'}</td><td>{ask?.quantity ?? '—'}</td></tr>;
    })}</tbody></table>;
}

function DepthCurve({ bids, asks }) {
  if (!bids.length || !asks.length) return null;
  const low = Number(bids.at(-1)[0]);
  const high = Number(asks.at(-1)[0]);
  const maximum = Math.max(...[bids, asks].map(levels => levels.reduce((sum, level) => sum + Number(level[1]), 0)));
  if (!(high > low && maximum > 0)) return null;
  const x = price => 22 + (Number(price) - low) / (high - low) * 716;
  const curve = levels => {
    let volume = 0;
    let path = 'M' + x(levels[0][0]) + ' 161';
    for (const [price, quantity] of levels) {
      volume += Number(quantity);
      path += ' H' + x(price) + ' V' + (161 - volume / maximum * 133);
    }
    return path + ' V161 Z';
  };
  return <svg className="lab-curve" viewBox="0 0 760 195" role="img" aria-label="Cumulative bid and ask depth by price">
    {[28, 72, 116, 161].map(y => <line key={y} x1="22" x2="738" y1={y} y2={y} stroke="#252D3A" />)}
    <path d={curve(bids)} stroke="#00C896" fill="#00C896" fillOpacity=".16" />
    <path d={curve(asks)} stroke="#F04465" fill="#F04465" fillOpacity=".16" />
    <text x="22" y="184" fill="#8A96A8">{format(low, 8)}</text>
    <text x="738" y="184" textAnchor="end" fill="#8A96A8">{format(high, 8)}</text>
    <text x="380" y="16" textAnchor="middle" fill="#8A96A8">Displayed depth · {format(maximum, 4)} maximum cumulative units</text>
  </svg>;
}

export function OrderFlow({ symbol, compact = false, gateway }) {
  const [depth, setDepth] = useState(null);
  useEffect(() => {
    if (!gateway) return;
    function subscribe() { gateway.emit('market:depth', symbol); }
    function update(event) {
      if (event.symbol === symbol) setDepth(event);
    }
    function disconnected() { setDepth(null); }
    gateway.on('market.depth', update);
    gateway.on('connect', subscribe);
    gateway.on('disconnect', disconnected);
    if (gateway.connected) subscribe();
    return () => {
      gateway.off('market.depth', update);
      gateway.off('connect', subscribe);
      gateway.off('disconnect', disconnected);
      gateway.emit('market:depth:leave');
    };
  }, [gateway, symbol]);
  const [state, setState] = useState({ data: null, stale: false });
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const { data } = await publicApi.get('/market/' + symbol + '/flow', { signal: controller.signal });
        if (!controller.signal.aborted) setState({ data, stale: false });
      } catch {
        if (!controller.signal.aborted) setState(previous => ({ ...previous, stale: true }));
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [symbol]);
  const data = state.data;
  const live = depth?.status === 'LIVE';
  const source = live ? depth : data;
  const book = source && Object.fromEntries(['bids', 'asks'].map(side => [side, source[side].slice(0, compact ? 6 : 20)
    .map(([price, quantity]) => ({ price: format(price, 8), quantity: format(quantity, 8) }))]));
  const buy = data?.trades.reduce((sum, item) => sum + (item.aggressor === 'BUY' ? +item.quantity : 0), 0) ?? 0;
  const sell = data?.trades.reduce((sum, item) => sum + (item.aggressor === 'SELL' ? +item.quantity : 0), 0) ?? 0;
  const body = <><section className="panel"><header><h2>Order book</h2><small>{live ? 'LIVE · sequenced' : state.stale ? 'STALE' : 'REST snapshots'}</small></header>
    {!compact && source && <DepthCurve bids={source.bids} asks={source.asks} />}
    {book ? <DepthTable book={book} /> : <p className="empty">{state.stale ? 'Depth unavailable' : 'Loading depth…'}</p>}
    {source && <footer>Sequence {source.sequence} · Spread {format(+source.asks[0]?.[0] - +source.bids[0]?.[0], 8)}</footer>}</section>
    {!compact && <section className="panel"><header><h2>Time and sales</h2><small>50 recent executions</small></header>
      {data && <><p className="lab-note">Aggressor volume · Buy {format(buy, 8)} · Sell {format(sell, 8)} · Delta {format(buy - sell, 8)}</p>
        <div className="table-scroll"><table><thead><tr><th>UTC</th><th>Aggressor</th><th>Price</th><th>Quantity</th></tr></thead><tbody>
          {[...data.trades].reverse().map(trade => <tr key={trade.id}><td>{new Date(trade.time).toISOString().slice(11, 23)}</td><td className={trade.aggressor === 'BUY' ? 'positive' : 'negative'}>{trade.aggressor}</td><td>{format(trade.price, 8)}</td><td>{format(trade.quantity, 8)}</td></tr>)}
        </tbody></table></div></>}</section>}</>;
  return compact ? body : <Page title="Order Flow" description={symbol + ' · Binance Spot · sequenced depth and recent trade snapshots'}><div className="lab-columns">{body}</div></Page>;
}
