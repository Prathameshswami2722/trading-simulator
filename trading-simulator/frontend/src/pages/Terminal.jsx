import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { backend, publicApi } from '../api';
import { marketHistory } from '../market-data';
import { CompanyResearch, GlobalMarkets, ProviderStatus } from './Research';
import { io } from 'socket.io-client';
import { useAuth } from '../context/auth-session';
import MarketChart from '../components/MarketChart';
import { ExchangeLab, OrderFlow, ReplayLab, StrategyLab } from './Labs';

const markets = [
  { symbol: 'BTCUSDT', pair: 'BTC/USDT', name: 'Bitcoin', base: 'BTC', balance: 'btcBalance' },
  { symbol: 'ETHUSDT', pair: 'ETH/USDT', name: 'Ethereum', base: 'ETH', balance: 'ethBalance' },
];
const intervals = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'];
const modes = ['Candles', 'OHLC', 'Line', 'Area', 'Heikin-Ashi'];
const destinations = [
  ['/dashboard', 'Overview', '◈'],
  ['/terminal', 'Trading Terminal', '⌘'],
  ['/markets', 'Global Markets', '⊞'],
  ['/research', 'Company Research', '◎'],
  ['/providers', 'Data Providers', '⛓'],
  ['/order-flow', 'Order Flow', '⇅'],
  ['/strategy', 'Strategy Lab', '∿'],
  ['/replay', 'Market Replay', '▷'],
  ['/matching', 'Matching Lab', '⌘'],
  ['/trade-history', 'Trade History', '≡'],
  ['/system', 'System Status', '◉'],
];
const formatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = value => value == null ? '—' : formatter.format(value);
const date = value => value ? new Date(value).toLocaleString() : '—';

function stored(key, fallback, allowed) {
  const value = localStorage.getItem(key);
  return allowed.includes(value) ? value : fallback;
}

function QuoteStatus({ status }) {
  return <span className={`quote-status ${status === 'LIVE' ? 'positive' : ''}`}><i />{status}</span>;
}

function History({ rows, trades = false, loading, onCancel }) {
  return <div className="table-scroll">
    <table>
      <thead><tr><th>Instrument</th><th>Side</th><th>Quantity</th><th>Price (USDT)</th><th>{trades ? 'Executed' : 'Submitted'}</th><th>{trades ? 'Record' : 'Status'}</th>{!trades && <th>Action</th>}</tr></thead>
      <tbody>
        {rows.map(row => <tr key={row._id}>
          <td>{row.pair}</td><td className={row.type === 'BUY' ? 'positive' : 'negative'}>{row.type}</td>
          <td className="mono">{row.quantityExact ?? row.amount}</td><td className="mono">{money(row.price)}</td>
          <td>{date(trades ? row.time : row.createdAt)}</td>
          <td>{trades ? (row.orderId ? 'Paper fill' : 'Legacy record') : row.status}</td>
          {!trades && <td>{row.status === 'OPEN' && <button onClick={() => onCancel(row._id)}>Cancel</button>}</td>}
        </tr>)}
        {!rows.length && <tr><td className="empty" colSpan={trades ? 6 : 7}>{loading ? 'Loading account activity…' : 'No account activity loaded'}</td></tr>}
      </tbody>
    </table>
  </div>;
}

function Ticket({ market, quote, wallet, onSubmit }) {
  const [side, setSide] = useState('BUY');
  const [quantity, setQuantity] = useState('');
  const [busy, setBusy] = useState(false);
  const retry = useRef(null);
  const indication = side === 'BUY' ? quote.ask : quote.bid;
  const valid = /^\d{1,16}(\.\d{1,8})?$/.test(quantity) && Number(quantity) > 0;

  async function submit(event) {
    event.preventDefault();
    if (busy || !valid || quote.status !== 'LIVE') return;
    const fingerprint = side + ':' + quantity;
    if (retry.current?.fingerprint !== fingerprint) retry.current = { fingerprint, key: crypto.randomUUID() };
    setBusy(true);
    try {
      const filled = await onSubmit({ type: side, amount: quantity, pair: market.pair }, retry.current.key);
      if (filled) {
        setQuantity('');
        retry.current = null;
      }
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel ticket">
    <header><h2>Order ticket</h2><span className="muted">PAPER</span></header>
    <form onSubmit={submit}>
      <div className="segmented" aria-label="Order side">
        {['BUY', 'SELL'].map(value => <button type="button" key={value} aria-pressed={side === value}
          className={value === 'BUY' ? 'positive' : 'negative'} disabled={busy} onClick={() => setSide(value)}>{value}</button>)}
      </div>
      <dl><dt>Instrument</dt><dd>{market.pair}</dd><dt>Order type</dt><dd>Market</dd>
        <dt>Indicative {side === 'BUY' ? 'ask' : 'bid'}</dt><dd>{money(indication)} USDT</dd>
        <dt>Available</dt><dd>{side === 'BUY' ? money(wallet?.usdtBalance) + ' USDT' : (wallet?.[market.balance] ?? '—') + ' ' + market.base}</dd></dl>
      <label htmlFor="quantity">Quantity ({market.base})</label>
      <input id="quantity" value={quantity} inputMode="decimal" onChange={event => setQuantity(event.target.value)} disabled={busy} placeholder="0.00" />
      <dl><dt>Estimated notional</dt><dd>{valid && indication ? money(Number(quantity) * Number(indication)) : '—'} USDT</dd></dl>
      <button className="primary" type="submit" disabled={busy || !valid || quote.status !== 'LIVE' || !wallet}>
        {busy ? 'Submitting…' : `${side === 'BUY' ? 'Buy' : 'Sell'} ${market.base}`}
      </button>
      <p className="muted">{quote.status === 'LIVE' ? 'Paper fills use the server’s latest bid or ask.' : 'A fresh Binance quote is required to trade.'}</p>
    </form>
  </section>;
}

export default function Terminal({ user }) {
  const { token, logout, api } = useAuth();
  const navigate = useNavigate();
  const prefix = 'terminal:' + (user.id || user.email) + ':';
  const [market, setMarket] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(prefix + 'instrument'));
      if (/^[A-Z0-9.^-]{1,40}$/.test(saved?.symbol) && saved?.pair) return saved.id ? saved : markets.find(item => item.symbol === saved.symbol) ?? saved;
    } catch { /* Use the default instrument if preferences are invalid. */ }
    return markets.find(item => item.symbol === localStorage.getItem(prefix + 'symbol')) ?? markets[0];
  });
  const symbol = market.symbol;
  const identity = market.id ?? symbol;
  function selectMarket(item, route) {
    setMarket(item);
    if (route) navigate(route);
  }
  const setSymbol = value => selectMarket(markets.find(item => item.symbol === value));
  const [found, setFound] = useState({ query: null, instruments: [], total: 0, error: '' });
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(prefix + 'favorites'));
      if (Array.isArray(saved)) return saved.filter(item => item?.symbol && item?.pair);
    } catch { /* Start from the default watchlist. */ }
    return markets;
  });
  const [watchTab, setWatchTab] = useState('Watchlist');
  const [activityTab, setActivityTab] = useState('Orders');
  const [rightTab, setRightTab] = useState('Ticket');
  const [leftSize, setLeftSize] = useState(() => +localStorage.getItem(prefix + 'leftSize') || 228);
  const [rightSize, setRightSize] = useState(() => +localStorage.getItem(prefix + 'rightSize') || 276);
  const [hiddenPanels, setHiddenPanels] = useState({});
  const [chartIndicator, setChartIndicator] = useState('None');
  const [olderBusy, setOlderBusy] = useState(false);
  const [interval, setIntervalValue] = useState(() => stored(prefix + 'interval', '15m', intervals));
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(prefix + 'collapsed') === 'true');
  const [mode, setMode] = useState(() => stored(prefix + 'mode', 'Candles', modes));
  const [query, setQuery] = useState('');
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteSearch, setPaletteSearch] = useState({ query: '', entries: [], error: '' });
  const [quotes, setQuotes] = useState({});
  const [socketReady, setSocketReady] = useState(false);
  const [gateway, setGateway] = useState(null);
  const [providerReady, setProviderReady] = useState(false);
  const [historyRetry, retryHistory] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [chart, setChart] = useState({ key: '', candles: [], error: '' });
  const [account, setAccount] = useState({ wallet: null, orders: [], trades: [] });
  const [reconciliation, setReconciliation] = useState({ result: null, busy: false, error: '' });
  const [health, setHealth] = useState(null);
  const [notice, setNotice] = useState(null);
  const [accountError, setAccountError] = useState('');
  const [chartExpanded, setChartExpanded] = useState(false);
  const socket = useRef(null);
  const marketRoom = useRef(null);
  const dialog = useRef(null);
  const marketIntervals = market.intervals ?? intervals;
  const activeInterval = marketIntervals.includes(interval) ? interval : (marketIntervals.includes('1d') ? '1d' : marketIntervals[0]);
  const chartKey = identity + ':' + activeInterval;
  const reference = market.capabilities?.referenceOnly || chart.kind === 'reference' && chart.key === chartKey;
  const chartProvider = chart.key === chartKey ? chart.provider : null;
  const lastPrice = (chart.key === chartKey ? chart.candles.at(-1)?.close : null);
  const priceFormatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: market.assetClass === 'Forex' ? 4 : 2, maximumFractionDigits: market.assetClass === 'Forex' ? 6 : 2,
  });
  const marketQuote = key => {
    const quote = quotes[key];
    return { ...quote, status: !quote?.eventTime ? 'UNAVAILABLE' : socketReady && providerReady && now - quote.eventTime <= 15_000 ? 'LIVE' : 'STALE' };
  };
  const quote = marketQuote(symbol);
  const tradable = market.capabilities?.paperTrading ?? markets.some(item => item.symbol === symbol);
  const canDepth = market.capabilities?.orderBook ?? true;
  const canResearch = market.capabilities?.research ?? false;
  const ticketMarket = tradable ? (markets.find(item => item.symbol === symbol) ?? market) : market;
  function togglePanel(panel) {
    setHiddenPanels(previous => ({ ...previous, [panel]: !previous[panel] }));
  }
  function toggleFavorite() {
    setFavorites(previous => previous.some(item => (item.id ?? item.symbol) === identity)
      ? previous.filter(item => (item.id ?? item.symbol) !== identity) : [...previous, market]);
  }

  useEffect(() => {
    const controller = new AbortController();
    const term = query.trim();
    if (watchTab !== 'Directory' && !term) return;
    const timer = setTimeout(() => {
      publicApi.get('/registry', { params: { q: term }, signal: controller.signal })
        .then(({ data }) => { if (!controller.signal.aborted) setFound({ query: term, ...data, error: '' }); })
        .catch(() => { if (!controller.signal.aborted) setFound({ query: term, instruments: [], total: 0, error: 'Instrument directory unavailable.' }); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, watchTab]);

  useEffect(() => {
    const query = paletteQuery.trim();
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      publicApi.get('/registry', { params: { q: query }, signal: controller.signal })
        .then(({ data }) => { if (!controller.signal.aborted) setPaletteSearch({ query, entries: data.instruments.slice(0, 8), error: '' }); })
        .catch(() => { if (!controller.signal.aborted) setPaletteSearch({ query, entries: [], error: 'Instrument search unavailable' }); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [paletteQuery]);

  useEffect(() => {
    localStorage.setItem(prefix + 'instrument', JSON.stringify(market));
    localStorage.setItem(prefix + 'favorites', JSON.stringify(favorites));
    localStorage.setItem(prefix + 'mode', mode);
    localStorage.setItem(prefix + 'leftSize', String(leftSize));
    localStorage.setItem(prefix + 'rightSize', String(rightSize));
  }, [market, favorites, mode, prefix, leftSize, rightSize]);

  const refresh = useCallback(async signal => {
    const response = await Promise.all(['wallet', 'orders', 'trades'].map(path =>
      api.get('/' + path, { signal })));
    if (!signal?.aborted) {
      setAccount({ wallet: response[0].data, orders: response[1].data, trades: response[2].data });
      setAccountError('');
    }
  }, [api]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => refresh(controller.signal)).catch(error => {
      if (!controller.signal.aborted) setAccountError(error.response?.status === 401 ? 'Session expired. Sign in again.' : 'Account data is unavailable.');
    });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    localStorage.setItem(prefix + 'symbol', symbol);
    localStorage.setItem(prefix + 'interval', interval);
    localStorage.setItem(prefix + 'collapsed', String(collapsed));
    marketRoom.current = tradable ? { symbol, interval: activeInterval } : null;
    socket.current?.emit('market:subscribe', marketRoom.current);
  }, [prefix, symbol, interval, activeInterval, collapsed, tradable]);

  useEffect(() => {
    const controller = new AbortController();
    const client = io(backend, { auth: { token }, reconnection: true });
    socket.current = client;
    function merge(next) {
      setQuotes(previous => {
        const merged = { ...previous };
        for (const item of next) if (item.eventTime && (!merged[item.symbol] || item.eventTime >= merged[item.symbol].eventTime)) merged[item.symbol] = item;
        return merged;
      });
    }
    async function status() {
      try {
        const { data } = await publicApi.get('/health', { signal: controller.signal, validateStatus: value => value === 200 || value === 503 });
        if (controller.signal.aborted) return;
        setHealth(data);
        setProviderReady(data.market.connected);
        merge(data.market.quotes);
      } catch {
        if (!controller.signal.aborted) setHealth(null);
      }
    }
    client.on('connect', () => {
      setSocketReady(true);
      setGateway(client);
      client.emit('market:subscribe', marketRoom.current);
      void status();
    });
    client.on('disconnect', () => setSocketReady(false));
    client.on('market:update', value => {
      setProviderReady(true);
      merge([value]);
    });
    client.on('market:connection', ({ connected }) => {
      setProviderReady(false);
      if (connected) setQuotes({});
    });
    client.on('market.candle', candle => {
      if (candle.symbol + ':' + candle.interval !== marketRoom.current?.symbol + ':' + marketRoom.current?.interval) return;
      setChart(previous => {
        if (previous.symbol !== candle.symbol || previous.interval !== candle.interval) return previous;
        const last = previous.candles.at(-1);
        if (last && (candle.time < last.time || (candle.time === last.time && candle.eventTime <= (last.eventTime ?? 0)))) return previous;
        const candles = last?.time === candle.time ? [...previous.candles.slice(0, -1), candle] : [...previous.candles, candle].slice(-1800);
        return { ...previous, candles };
      });
    });
    void status();
    const heartbeat = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(status, 15_000);
    function shortcuts(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else dialog.current?.showModal();
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => {
      controller.abort();
      client.removeAllListeners();
      client.disconnect();
      clearInterval(heartbeat);
      clearInterval(poll);
      window.removeEventListener('keydown', shortcuts);
    };
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    if (!activeInterval) return;
    marketHistory(market, { interval: activeInterval }, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setChart(previous => {
        const latest = new Map(data.candles.map(candle => [candle.time, candle]));
        if (previous.key === chartKey) for (const candle of previous.candles) if (candle.eventTime) latest.set(candle.time, candle);
        return { key: chartKey, symbol: market.symbol, interval: activeInterval, provider: data.provider,
          kind: data.kind, adjustment: data.adjustment, candles: [...latest.values()].sort((a, b) => a.time - b.time),
          error: latest.size ? '' : 'No historical observations were returned.' };
      }); })
      .catch(error => { if (!controller.signal.aborted) setChart({ key: chartKey, candles: [], error: error.response?.data?.message || 'Historical data is unavailable.' }); });
    return () => controller.abort();
  }, [market, activeInterval, chartKey, historyRetry]);

  async function olderHistory() {
    if (olderBusy || !chart.candles.length || chart.candles.length >= 1600) return;
    setOlderBusy(true);
    try {
      const { data } = await marketHistory(market, { interval: activeInterval, before: chart.candles[0].time });
      setChart(previous => previous.key === chartKey ? {
        ...previous, candles: [...data.candles.filter(candle => candle.time < previous.candles[0].time), ...previous.candles],
      } : previous);
      if (!data.candles.length) setNotice({ message: 'No earlier candles returned.' });
    } catch {
      setNotice({ message: 'Earlier candles are unavailable.', error: true });
    } finally {
      setOlderBusy(false);
    }
  }

  async function runReconciliation() {
    setReconciliation({ result: null, busy: true, error: '' });
    try {
      const { data } = await api.get('/ledger/reconciliation');
      setReconciliation({ result: data, busy: false, error: '' });
    } catch {
      setReconciliation({ result: null, busy: false, error: 'Reconciliation is unavailable.' });
    }
  }

  async function submit(payload, key) {
    try {
      const { data } = await api.post('/orders', payload, {
        headers: { 'Idempotency-Key': key },
      });
      setAccount(previous => ({ ...previous, wallet: data.wallet }));
      setNotice({ message: `Paper fill · ${payload.type} ${payload.amount} ${payload.pair} at ${money(data.order.price)} USDT` });
      await refresh().catch(() => setAccountError('Fill confirmed. Account history could not be refreshed.'));
      return true;
    } catch (error) {
      setNotice({ error: true, message: error.response?.data?.message || 'Order status could not be confirmed. Retry with the same quantity and side.' });
      return false;
    }
  }

  async function cancel(id) {
    try {
      await api.patch(`/orders/${id}/cancel`);
      await refresh();
      setNotice({ message: 'Order cancelled.' });
    } catch (error) {
      setNotice({ error: true, message: error.response?.data?.message || 'Could not refresh order status.' });
    }
  }

  const holdings = markets.filter(item => account.wallet?.[item.balance] > 0);
  const equity = account.wallet && holdings.every(item => marketQuote(item.symbol).status === 'LIVE')
    ? holdings.reduce((total, item) => total + account.wallet[item.balance] * quotes[item.symbol].price, account.wallet.usdtBalance)
    : null;
  const directoryMode = watchTab === 'Directory' || Boolean(query.trim());
  const loaded = found.query === query.trim();
  const watchlist = directoryMode ? (loaded ? found.instruments : []) : favorites;
  const positions = <div className="table-scroll"><table><thead><tr><th>Asset</th><th>Quantity</th><th>Live mark</th><th>Market value (USDT)</th></tr></thead>
    <tbody>{holdings.map(item => {
      const mark = marketQuote(item.symbol);
      return <tr key={item.symbol}><td>{item.pair}</td><td>{account.wallet[item.balance]}</td><td>{mark.status === 'LIVE' ? money(mark.price) : '—'}</td>
        <td>{mark.status === 'LIVE' ? money(mark.price * account.wallet[item.balance]) : '—'}</td></tr>;
    })}{!holdings.length && <tr><td colSpan={4}>{account.wallet ? 'No open holdings.' : 'Account data unavailable.'}</td></tr>}</tbody></table></div>;
  const desktop = <>
    <div className="workspace-controls">
      {['Watchlist', 'Execution', 'Activity'].map(panel => <button key={panel} aria-pressed={!hiddenPanels[panel]} onClick={() => togglePanel(panel)}>{panel}</button>)}
      {!hiddenPanels.Watchlist && <label>Watchlist width <input aria-label="Watchlist width" type="range" min="165" max="315" value={leftSize} onChange={event => setLeftSize(+event.target.value)} /></label>}
      {!hiddenPanels.Execution && <label>Execution width <input aria-label="Execution width" type="range" min="235" max="360" value={rightSize} onChange={event => setRightSize(+event.target.value)} /></label>}
    </div>
    <div className={`terminal-grid workstation-grid ${hiddenPanels.Watchlist ? 'hide-watch' : ''} ${hiddenPanels.Execution ? 'hide-execution' : ''}`}
      style={{ '--watch-width': leftSize + 'px', '--execution-width': rightSize + 'px' }}>
      {!hiddenPanels.Watchlist && <section className="panel watchlist">
        <header><h2>Instruments</h2><small>Multi-asset</small></header>
        <div className="lab-bar">{['Watchlist', 'Directory'].map(value => <button key={value} aria-pressed={watchTab === value} onClick={() => { setWatchTab(value); setQuery(''); }}>{value}</button>)}</div>
        <div className="watch-search"><input aria-label="Search instruments" placeholder="Search symbols or pairs" value={query} onChange={event => setQuery(event.target.value)} /></div>
        {directoryMode && <small className="directory-count">{!loaded ? 'Searching…' : found.error || `${watchlist.length} of ${found.total} results`}</small>}
        <div className="watch-items">{watchlist.map(item => {
          const saved = item.capabilities?.paperTrading || !item.id;
          const current = saved ? marketQuote(item.symbol) : {};
          const itemId = item.id ?? item.symbol;
          return <button key={itemId} className="watch-row" aria-pressed={identity === itemId} onClick={() => selectMarket(item)}>
            <strong>{item.pair}<small>{item.name ?? item.exchange}</small></strong>
            <span className="mono">{money(current.price)}<small className={current.change < 0 ? 'negative' : current.change > 0 ? 'positive' : 'muted'}>
              {current.change == null ? (saved ? current.status : 'HISTORY') : `${current.change > 0 ? '+' : ''}${current.change.toFixed(2)}%`}</small></span>
          </button>;
        })}</div>
        {!directoryMode && !watchlist.length && <p className="empty">Add instruments from the directory.</p>}
      </section>}
      <section className={`panel chart-panel ${chartExpanded ? 'chart-expanded' : ''}`}>
        <header><div><h2>{market.pair} <span className="muted">· {market.name ?? market.exchange}</span></h2><small>{[chartProvider || market.source || 'Binance Spot', market.exchange, market.currency || 'USDT'].filter(Boolean).join(' · ')}
          {tradable && quote.timestamp ? ' · ' + date(quote.timestamp) : chart.key === chartKey && chart.candles.length ? ' · Last bar ' + new Date(chart.candles.at(-1).time * 1000).toISOString().slice(0, 10) : ''}</small></div>
          <div className="segmented">{canResearch && <button onClick={() => navigate('/research')}>Financials</button>}<button onClick={toggleFavorite}>{favorites.some(item => (item.id ?? item.symbol) === identity) ? 'Unpin' : 'Pin'}</button>
            <button onClick={() => setChartExpanded(!chartExpanded)}>{chartExpanded ? 'Close expanded chart' : 'Expand chart'}</button></div></header>
        <div className="quote-heading"><strong className="mono">{(tradable && quote.price ? quote.price : lastPrice) == null ? '—' : priceFormatter.format(tradable && quote.price ? quote.price : lastPrice)}</strong><QuoteStatus status={tradable && quote.price ? quote.status : chart.key === chartKey && chart.candles.length ? 'HISTORICAL' : 'UNAVAILABLE'} /></div>
        <div className="chart-tools">
          <div className="segmented">{marketIntervals.map(value => <button key={value} aria-pressed={activeInterval === value} onClick={() => setIntervalValue(value)}>{value}</button>)}</div>
          <div className="segmented">
            <select value={reference ? 'Line' : mode} aria-label="Chart type" onChange={event => setMode(event.target.value)}>{(reference ? ['Line'] : modes).map(value => <option key={value}>{value}</option>)}</select>
            <select value={chartIndicator} aria-label="Chart indicator" onChange={event => setChartIndicator(event.target.value)}>{['None', 'SMA 20', 'EMA 20', 'VWAP (loaded bars)'].map(value => <option key={value}>{value}</option>)}</select>
          </div>
        </div>
        {!activeInterval ? <p className="empty chart-empty">Historical coverage requires provider configuration.</p> : chart.key !== chartKey ? <p className="empty chart-empty" role="status">Loading historical chart…</p> :
          chart.candles.length ? <MarketChart key={chartKey} candles={chart.candles} mode={reference ? 'Line' : mode} reference={reference} indicator={reference ? 'None' : chartIndicator}
            fills={account.trades.filter(trade => trade.orderId && trade.pair === market.pair)} onOlder={olderHistory} olderBusy={olderBusy} /> :
            <div className="empty chart-empty" role="status"><div>{chart.error}<p><button onClick={() => retryHistory(value => value + 1)}>Retry history</button></p></div></div>}
        {tradable ? <footer><span>Bid <b className="mono">{money(quote.bid)}</b></span><span>Ask <b className="mono">{money(quote.ask)}</b></span>
          <span>Spread <b className="mono">{quote.ask && quote.bid ? money(Number(quote.ask) - Number(quote.bid)) : '—'}</b></span></footer> :
        <footer><span>{reference ? 'Daily reference observations' : chart.adjustment || 'Historical data'}</span><span>{market.session}</span></footer>}
      </section>
      {!hiddenPanels.Execution && <div className="execution-stack"><div className="lab-bar panel">{(canDepth ? ['Ticket', 'Depth'] : ['Ticket']).map(value =>
        <button key={value} aria-pressed={rightTab === value} onClick={() => setRightTab(value)}>{value}</button>)}</div>
        {rightTab === 'Depth' && canDepth ? <OrderFlow key={symbol} symbol={symbol} compact gateway={gateway} /> : tradable ?
          <Ticket key={symbol} market={ticketMarket} quote={quote} wallet={account.wallet} onSubmit={submit} /> :
          <section className="panel"><header><h2>Paper execution unavailable</h2></header><p className="empty">Market-driven orders require an executable quote feed and an enabled settlement account.</p>
            {!reference && marketIntervals.length > 0 && <div className="account-strip"><button onClick={() => navigate('/replay')}>Trade in Historical Replay</button></div>}</section>}
      </div>}
    </div>
    {!hiddenPanels.Activity && <section className="panel activity">
      <header><div className="segmented">{['Orders', 'Executions', 'Positions', 'Balances'].map(value =>
        <button key={value} aria-pressed={activityTab === value} onClick={() => setActivityTab(value)}>{value}</button>)}</div><small>Paper account</small></header>
      {activityTab === 'Orders' && <History rows={account.orders} loading={!account.wallet && !accountError} onCancel={cancel} />}
      {activityTab === 'Executions' && <History rows={account.trades} trades loading={!account.wallet && !accountError} />}
      {activityTab === 'Positions' && positions}
      {activityTab === 'Balances' && <div className="account-strip">Available USDT <strong>{money(account.wallet?.usdtBalance)}</strong> · BTC <strong>{account.wallet?.btcBalance ?? '—'}</strong> · ETH <strong>{account.wallet?.ethBalance ?? '—'}</strong></div>}
    </section>}
  </>;

  return <div className={`workspace ${collapsed ? 'rail-collapsed' : ''}`}>
    <aside className="rail">
      <div className="brand"><span className="brand-mark">◈</span><strong>APEX <small>TERMINAL</small></strong></div>
      <nav aria-label="Workspace">
        {destinations.map(([path, name, icon]) => <NavLink to={path} key={path} title={name} aria-label={name}><span aria-hidden="true">{icon}</span><span>{name}</span></NavLink>)}
      </nav>
      <button className="rail-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>{collapsed ? '»' : '«'} <span>Collapse</span></button>
    </aside>
    <main>
      <div className="topbar"><button className="command" onClick={() => dialog.current.showModal()}>Search stocks, forex, crypto… <kbd>⌘ / Ctrl K</kbd></button>
        <span className="paper-tag">Paper account</span><span className="account-email" title={user.email}>{user.email}</span><button onClick={logout}>Sign out</button></div>
      <div className="ticker-strip">{markets.map(item => {
        const current = marketQuote(item.symbol);
        return <button key={item.symbol} onClick={() => { setSymbol(item.symbol); navigate('/terminal'); }}>
          <strong>{item.pair}</strong><span className="mono">{money(current.price)}</span><QuoteStatus status={current.status} />
        </button>;
      })}</div>
      <div className="work-body">
        {notice && <div className={`notice ${notice.error ? 'negative' : 'positive'}`} role={notice.error ? 'alert' : 'status'}>{notice.message}<button onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button></div>}
        {accountError && <p className="notice negative" role="alert">{accountError}</p>}
        <Routes>
          <Route path="/dashboard" element={<><div className="page-heading"><h1>Account overview</h1><p>Paper account · USDT</p></div>
            <div className="metrics">
              <div className="panel"><span>Estimated equity</span><strong className="mono">{money(equity)}</strong></div>
              <div className="panel"><span>Available cash</span><strong className="mono">{money(account.wallet?.usdtBalance)}</strong></div>
              {markets.map(item => <div className="panel" key={item.symbol}><span>{item.base} holdings</span><strong className="mono">{account.wallet?.[item.balance] ?? '—'}</strong></div>)}
            </div><div className="lab-columns overview-details">
            <section className="panel"><header><h2>Open holdings</h2><small>Mark to market</small></header>{positions}</section>
            <section className="panel"><header><h2>Cash allocation</h2></header>
              <div className="allocation"><strong className="mono">{equity ? (account.wallet.usdtBalance / equity * 100).toFixed(1) + '%' : '—'}</strong><span>Cash as a share of marked equity</span>
                {equity > 0 && <progress aria-label="Cash allocation" max="100" value={account.wallet.usdtBalance / equity * 100} />}</div></section>
            </div><section className="panel activity"><header><h2>Recent executions</h2></header><History rows={account.trades.slice(0, 8)} trades loading={!account.wallet && !accountError} /></section></>} />
          <Route path="/terminal" element={<><div className="page-heading"><h1>Trading terminal</h1><p>{market.exchange || 'Binance Spot'} · {market.assetClass || 'Crypto'}</p></div>{desktop}</>} />
          <Route path="/trade-history" element={<><div className="page-heading"><h1>Trade history</h1><p>Most recent 200 records</p></div>
            <section className="panel"><History rows={account.trades} trades loading={!account.wallet && !accountError} /></section></>} />
          <Route path="/markets" element={<GlobalMarkets select={item => selectMarket(item, '/terminal')} />} />
          <Route path="/research" element={<CompanyResearch key={identity} symbol={canResearch ? symbol : null} openChart={() => navigate('/terminal')} />} />
          <Route path="/providers" element={<ProviderStatus />} />
          <Route path="/order-flow" element={canDepth ? <OrderFlow key={identity} symbol={symbol} gateway={gateway} /> :
            <div className="panel account-strip">Level 2 is available for Binance Spot instruments. Select a spot pair in Global Markets.</div>} />
          <Route path="/strategy" element={<StrategyLab key={identity} symbol={symbol} instrument={market} />} />
          <Route path="/replay" element={<ReplayLab key={identity} symbol={symbol} instrument={market} />} />
          <Route path="/matching" element={<ExchangeLab />} />
          <Route path="/system"  element={<><div className="page-heading"><h1>System status</h1><p>Trading API and market data</p></div>
            <section className="panel status-panel"><dl><dt>API</dt><dd>{health?.status ?? 'UNAVAILABLE'}</dd><dt>Database</dt><dd>{health?.database ?? 'UNAVAILABLE'}</dd>
              <dt>Socket.IO</dt><dd>{socketReady ? 'CONNECTED' : 'DISCONNECTED'}</dd><dt>Binance Spot feed</dt><dd>{providerReady ? 'CONNECTED' : 'DISCONNECTED'}</dd>
              <dt>API uptime</dt><dd>{health ? health.uptimeSeconds + ' s' : '—'}</dd>
              {markets.map(item => <div className="status-row" key={item.symbol}><dt>{item.pair}</dt><dd><QuoteStatus status={marketQuote(item.symbol).status} /></dd></div>)}
              {[
                ['Incoming messages (total)', health?.metrics?.messages], ['Connected clients', health?.metrics?.websocketClients],
                ['Active candle subscriptions', health?.metrics?.subscriptions], ['Active Level 2 books', health?.metrics?.activeBooks], ['Depth sequence gaps', health?.metrics?.gaps], ['Latest quote lag (ms)', health?.metrics?.lastLagMs],
                ['API p50 (ms)', health?.metrics?.apiLatencyMs?.p50?.toFixed(2)], ['API p95 (ms)', health?.metrics?.apiLatencyMs?.p95?.toFixed(2)],
                ['API p99 (ms)', health?.metrics?.apiLatencyMs?.p99?.toFixed(2)], ['Paper fills (total)', health?.metrics?.fills],
                ['Memory RSS (MiB)', health?.metrics?.rssBytes == null ? null : (health.metrics.rssBytes / 1048576).toFixed(1)],
                ['Provider cache hits', health?.metrics?.cacheHits], ['Provider cache misses', health?.metrics?.cacheMisses],
                ['Provider failures', health?.metrics?.providerFailures], ['Duplicate / older quotes', health?.metrics?.duplicateQuotes],
              ].map(([label, value]) => <div className="status-row" key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl></section>
            <section className="panel activity"><header><h2>Account journal reconciliation</h2><button onClick={runReconciliation} disabled={reconciliation.busy}>{reconciliation.busy ? 'Replaying posted balances…' : 'Reconcile journal'}</button></header>
              {reconciliation.error && <p className="empty" role="alert">{reconciliation.error}</p>}
              {reconciliation.result && <div className="account-strip">
                <p>{reconciliation.result.journalStatus}</p>
                <ul>{reconciliation.result.assets.map(item => <li key={item.asset}>{item.asset} · Journal {item.journal} · Wallet {item.projected}</li>)}</ul>
              </div>}
            </section></>} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </div>
    </main>
    <dialog ref={dialog} onClose={() => setPaletteQuery('')} aria-label="Command palette">
      <div className="palette-header"><input autoFocus aria-label="Find a page or instrument" placeholder="Find a page or instrument" value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} /><button onClick={() => dialog.current.close()}>Close</button></div>
      {paletteQuery.trim().length >= 2 && <div className="palette-market-results">
        {paletteSearch.query !== paletteQuery.trim() && <p className="lab-note">Searching instruments…</p>}
        {paletteSearch.query === paletteQuery.trim() && paletteSearch.error && <p className="lab-note">{paletteSearch.error}</p>}
        {paletteSearch.query === paletteQuery.trim() && paletteSearch.entries.map(item => <button className="palette-option" key={item.id} onClick={() => {
          selectMarket(item, '/terminal');
          dialog.current.close();
        }}><strong>{item.pair}</strong> <small>{item.name} · {item.exchange}</small></button>)}
      </div>}
      {destinations.filter(([, label]) => label.toLowerCase().includes(paletteQuery.toLowerCase()))
        .map(([path, label, icon]) => <button className="palette-option" key={path} onClick={() => {
          navigate(path);
          dialog.current.close();
        }}><span aria-hidden="true">{icon} </span>{label}</button>)}
    </dialog>
  </div>;
}
