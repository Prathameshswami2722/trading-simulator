import { useEffect, useRef, useState } from 'react';
import { movingAverage } from '../quant/backtest';

const width = 900;
const height = 390;
const right = 812;
const bottom = 335;
const currency = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 });
const noFills = [];

function transform(candles, mode) {
  if (mode !== 'Heikin-Ashi') return candles;
  let previous;
  return candles.map(candle => {
    const close = (candle.open + candle.high + candle.low + candle.close) / 4;
    const open = previous ? (previous.open + previous.close) / 2 : (candle.open + candle.close) / 2;
    const current = { ...candle, open, close, high: Math.max(candle.high, open, close), low: Math.min(candle.low, open, close) };
    previous = current;
    return current;
  });
}

function overlay(candles, indicator) {
  if (indicator === 'SMA 20') return movingAverage(candles.map(candle => candle.close), 20);
  let ema;
  let volume = 0;
  let total = 0;
  return candles.map(candle => {
    if (indicator === 'EMA 20') {
      ema = ema == null ? candle.close : ema + (candle.close - ema) * 2 / 21;
      return ema;
    }
    if (indicator === 'VWAP (loaded bars)') {
      volume += candle.volume;
      total += candle.volume * (candle.high + candle.low + candle.close) / 3;
      return volume > 0 ? total / volume : null;
    }
    return null;
  });
}

export default function MarketChart({ candles, mode, indicator, fills = noFills, onOlder, olderBusy, reference = false }) {
  const [hover, setHover] = useState(null);
  const [size, setSize] = useState(100);
  const [offset, setOffset] = useState(0);
  const [horizontal, setHorizontal] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [scale, setScale] = useState('linear');
  const svg = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    function wheel(event) {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) {
        const delta = event.deltaX || event.deltaY;
        setOffset(value => Math.max(0, Math.min(candles.length - 1, value + Math.sign(delta) * 8)));
      } else {
        setSize(value => Math.max(16, Math.min(400, Math.round(value * (event.deltaY < 0 ? .85 : 1.18)))));
      }
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [candles.length]);

  if (!candles.length) return null;
  const end = Math.max(1, candles.length - offset);
  const start = Math.max(0, end - size);
  const visible = transform(candles, mode).slice(start, end);
  const study = overlay(candles, indicator).slice(start, end);
  const floor = Math.min(...visible.map(item => item.low ?? item.close), ...study.filter(value => value != null));
  const ceiling = Math.max(...visible.map(item => item.high ?? item.close), ...study.filter(value => value != null));
  const mapPrice = scale === 'log' ? Math.log : value => value;
  const spread = mapPrice(ceiling) - mapPrice(floor) || .001;
  const maxVolume = Math.max(...visible.map(item => item.volume ?? 0), 1e-12);
  const step = (right - 16) / visible.length;
  const y = price => 16 + (mapPrice(ceiling) - mapPrice(price)) / spread * 250;
  const x = index => 16 + (index + .5) * step;
  const active = visible[hover?.index] ?? visible.at(-1);
  const ticks = Array.from({ length: 6 }, (_, index) => {
    const scaled = mapPrice(ceiling) - index * spread / 5;
    return scale === 'log' ? Math.exp(scaled) : scaled;
  });
  const closeLine = visible.map((item, index) => x(index) + ',' + y(item.close)).join(' ');
  const indicatorLine = study.flatMap((value, index) => value == null ? [] : [x(index) + ',' + y(value)]).join(' ');
  const latest = candles.at(-1).close;
  const executionMarkers = fills.flatMap(fill => {
    const timestamp = Date.parse(fill.time) / 1000;
    if (timestamp < visible[0].time || (candles[end] && timestamp >= candles[end].time)) return [];
    const index = visible.findLastIndex(item => item.time <= timestamp);
    return index >= 0 && fill.price >= floor && fill.price <= ceiling ? [{ ...fill, index }] : [];
  });

  return <div className="chart-content">
    <div className="ohlc mono">{reference ? <>Reference {currency.format(active.close)} · {new Date(active.time * 1000).toISOString().slice(0, 10)}</> :
      <>O {currency.format(active.open)} · H {currency.format(active.high)} · L {currency.format(active.low)} · C {currency.format(active.close)} · Vol {active.volume == null ? '—' : currency.format(active.volume)}</>}</div>
    <svg ref={svg} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Interactive price and volume chart"
      onPointerDown={event => {
        if (event.button !== 0) return;
        if (drawing && hover) {
          const scaled = mapPrice(ceiling) - (hover.y - 16) / 250 * spread;
          setHorizontal(scale === 'log' ? Math.exp(scaled) : scaled);
          setDrawing(false);
          return;
        }
        drag.current = { x: event.clientX, offset };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onPointerLeave={() => setHover(null)}
      onPointerMove={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const local = (event.clientX - bounds.left) / bounds.width * width;
        const mouseY = (event.clientY - bounds.top) / bounds.height * height;
        setHover({ index: Math.max(0, Math.min(visible.length - 1, Math.floor((local - 16) / step))), y: mouseY });
        if (drag.current) {
          const displacement = Math.round((event.clientX - drag.current.x) / bounds.width * width / step);
          setOffset(Math.max(0, Math.min(candles.length - 1, drag.current.offset + displacement)));
        }
      }}>
      <title>Price and volume. Drag to pan. Scroll to zoom.</title>
      {ticks.map((price, index) => <g key={index}>
        <line x1="12" x2={right} y1={16 + index * 50} y2={16 + index * 50} stroke="#252D3A" />
        <text x={right + 8} y={20 + index * 50}>{currency.format(price)}</text>
      </g>)}
      {visible.map((item, index) => {
        const color = item.close >= item.open ? '#00C896' : '#F04465';
        const center = x(index);
        const bar = Math.max(1, step * .64);
        const volume = (item.volume ?? 0) / maxVolume * 48;
        return <g key={item.time}>
          {['Candles', 'Heikin-Ashi', 'OHLC'].includes(mode) && <line x1={center} x2={center} y1={y(item.high)} y2={y(item.low)} stroke={color} />}
          {['Candles', 'Heikin-Ashi'].includes(mode) && <rect x={center - bar / 2} y={Math.min(y(item.open), y(item.close))} width={bar} height={Math.max(1, Math.abs(y(item.open) - y(item.close)))} fill={color} />}
          {mode === 'OHLC' && <path d={`M${center - bar / 2} ${y(item.open)}H${center} M${center} ${y(item.close)}H${center + bar / 2}`} stroke={color} />}
          <rect x={center - bar / 2} y={bottom - volume} width={bar} height={volume} fill={color} opacity=".35" />
          {index % Math.max(1, Math.ceil(visible.length / 6)) === 0 &&
            <text textAnchor={index ? 'middle' : 'start'} x={center} y={bottom + 20}>{new Date(item.time * 1000).toISOString().slice(5, 16).replace('T', ' ')}</text>}
        </g>;
      })}
      {mode === 'Area' && <polygon points={`${x(0)},278 ${closeLine} ${x(visible.length - 1)},278`} fill="#4F8CFF" opacity=".2" />}
      {['Line', 'Area'].includes(mode) && <polyline points={closeLine} fill="none" stroke="#4F8CFF" strokeWidth="2" />}
      {indicatorLine && <polyline points={indicatorLine} fill="none" stroke="#eab668" strokeWidth="1.7" />}
      {offset === 0 && latest >= floor && latest <= ceiling && <g>
        <line x1="12" x2={right} y1={y(latest)} y2={y(latest)} stroke="#4F8CFF" strokeDasharray="3 4" />
        <rect x={right + 2} y={y(latest) - 8} width="84" height="16" rx="3" fill="#214a8e" />
        <text x={right + 8} y={y(latest) + 3} className="price-marker">{currency.format(latest)}</text>
      </g>}
      {horizontal != null && horizontal >= floor && horizontal <= ceiling && <line x1="12" x2={right} y1={y(horizontal)} y2={y(horizontal)} stroke="#eab668" strokeDasharray="6 4" />}
      {executionMarkers.map(fill => <circle key={fill._id} cx={x(fill.index)} cy={y(fill.price)} r="4" fill={fill.type === 'BUY' ? '#00C896' : '#F04465'} stroke="#fff">
        <title>{fill.type} {fill.amount} at {fill.price}</title></circle>)}
      {hover && <g stroke="#8A96A8" strokeDasharray="4 4" pointerEvents="none">
        <line x1={x(hover.index)} x2={x(hover.index)} y1="12" y2={bottom} />
        {hover.y >= 12 && hover.y <= bottom && <line x1="12" x2={right} y1={hover.y} y2={hover.y} />}
      </g>}
      <text x={right + 8} y={bottom + 20}>UTC</text>
    </svg>
    <div className="chart-nav">
      {onOlder && <button onClick={onOlder} disabled={olderBusy}>{olderBusy ? 'Loading…' : 'Load older'}</button>}
      <button onClick={() => setOffset(Math.min(candles.length - 1, offset + 24))} disabled={start === 0}>Earlier</button>
      <button onClick={() => setOffset(0)} disabled={!offset}>Latest</button>
      <button aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>Horizontal line</button>
      {horizontal != null && <button onClick={() => setHorizontal(null)}>Clear line</button>}
      <select aria-label="Price scale" value={scale} onChange={event => setScale(event.target.value)}><option value="linear">Linear scale</option><option value="log">Log scale</option></select>
    </div>
  </div>;
}
