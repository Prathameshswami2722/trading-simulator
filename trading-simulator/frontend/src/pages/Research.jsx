import { useEffect, useState } from 'react';
import { publicApi } from '../api';

const cells = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const regular = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

function useResource(path, query) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    publicApi.get(path, { params: query ? Object.fromEntries(new URLSearchParams(query)) : undefined, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResult({ path, query, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ path, query, error: error.response?.data?.message || 'Data unavailable' }); });
    return () => controller.abort();
  }, [path, query]);
  return result.path === path && result.query === query ? result : {};
}

function Section({ title, description, children }) {
  return <><header className="page-heading"><h1>{title}</h1><p>{description}</p></header>{children}</>;
}

export function GlobalMarkets({ select }) {
  const [filter, setFilter] = useState('');
  const [family, setFamily] = useState('stock');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(filter.trim()), 250);
    return () => clearTimeout(timer);
  }, [filter]);
  const { data, error } = useResource('/registry', new URLSearchParams({ q: query, ...(family && { family }) }).toString());
  return <Section title="Global markets" description="Search the listed securities, currency pairs, and spot markets available in APEX.">
    <section className="panel">
      <header><div className="segmented">{[['stock', 'US stocks & ETFs'], ['forex', 'Forex'], ['crypto', 'Crypto'], ['', 'All listings']].map(([value, label]) =>
        <button key={value} aria-pressed={family === value} onClick={() => setFamily(value)}>{label}</button>)}</div>
        <input aria-label="Filter instruments" placeholder="Symbol or company name" value={filter} onChange={event => setFilter(event.target.value)} /></header>
      <div className="table-scroll discovery-table"><table><thead><tr><th>Ticker</th><th>Instrument</th><th>Asset</th><th>Venue</th><th>Currency</th><th>Coverage</th></tr></thead>
        <tbody>{data?.instruments.map(item => <tr key={item.id}><td><button className="symbol-link" onClick={() => select(item)}>{item.pair}</button></td>
          <td>{item.name}</td><td>{item.assetClass}</td><td>{item.exchange}</td><td>{item.currency}</td>
          <td>{item.capabilities.liveQuotes ? 'Live quotes & history' : item.capabilities.referenceOnly ? 'Daily reference rates' : item.capabilities.historical ? 'Historical' : 'History requires configuration'}</td></tr>)}
          {!data?.instruments.length && <tr><td colSpan={6}>{error || (data ? 'No matching listings.' : 'Loading listings…')}</td></tr>}</tbody></table></div>
    </section>
  </Section>;
}

export function ProviderStatus() {
  const { data, error } = useResource('/providers');
  return <Section title="Market data providers" description="Adapter capabilities and observed API usage for this server process.">
    <section className="panel"><div className="table-scroll"><table><thead><tr><th>Provider</th><th>Coverage</th><th>Status</th><th>Capabilities</th><th>Requests</th><th>Cache hits</th><th>Errors</th></tr></thead>
      <tbody>{data?.providers.map(item => <tr key={item.name}><td>{item.name}</td><td>{item.coverage}</td>
        <td>{item.status.replaceAll('_', ' ')}{item.requires && item.status !== 'CONFIGURED' && <small className="provider-requirement">{item.requires}</small>}</td>
        <td>{item.capabilities.join(', ') || '—'}</td><td>{item.usage.requests}</td><td>{item.usage.cacheHits}</td><td>{item.usage.failures}</td></tr>)}
        {!data && <tr><td colSpan={7}>{error || 'Loading capabilities…'}</td></tr>}</tbody></table></div></section>
  </Section>;
}

function FinancialTrend({ points }) {
  if (points.length < 2) return null;
  const bars = [...points].reverse();
  const extent = Math.max(...bars.map(point => Math.abs(point.value)), 1);
  return <div className="statement-trend" aria-label="Revenue by fiscal period">
    {bars.map(point => <div key={point.end} title={point.end + ' · ' + regular.format(point.value) + ' USD'}>
      <span>{cells.format(point.value)}</span><i style={{ '--bar-height': Math.max(1, Math.abs(point.value) / extent * 72) + '%' }} /><small>{point.end}</small>
    </div>)}
  </div>;
}

export function CompanyResearch({ symbol, openChart }) {
  const [period, setPeriod] = useState('annual');
  const [statement, setStatement] = useState('Income');
  const { data, error } = useResource(symbol ? '/research/' + encodeURIComponent(symbol) : null, 'period=' + period);
  const selected = data?.statements.find(item => item.name === statement);
  const dates = selected ? [...new Set(selected.metrics.flatMap(metric => metric.points.map(point => point.end)))].sort().reverse().slice(0, 6) : [];
  return <Section title={data?.name || 'Company research'} description={symbol ? symbol + ' · SEC EDGAR company facts' : 'Open a US listed company from Global Markets to view its filings and financial statements.'}>
    {symbol && <>
      <div className="lab-bar">
        <button onClick={openChart}>Open chart</button>
        {['annual', 'quarterly'].map(value => <button key={value} aria-pressed={value === period} onClick={() => setPeriod(value)}>{value === 'annual' ? 'Annual' : 'Quarterly'}</button>)}
        {data && <a href={data.source} target="_blank" rel="noreferrer">SEC filing index ↗</a>}
      </div>
      {error && <p role="alert" className="notice negative">{error}</p>}
      {data ? <>
        <div className="metrics">{[['Industry', data.industry], ['Listing', data.exchanges?.join(', ')], ['SEC CIK', data.cik], ['Fiscal year end', data.fiscalYearEnd]].map(([label, value]) =>
          <div className="panel" key={label}><span>{label}</span><strong>{value || '—'}</strong></div>)}</div>
        <section className="panel">
          <header><div className="segmented">{data.statements.map(item => <button key={item.name} aria-pressed={statement === item.name} onClick={() => setStatement(item.name)}>{item.name}</button>)}</div>
            <small>USD · SEC filings</small></header>
          {statement === 'Income' && <FinancialTrend points={selected.metrics[0].points.slice(0, 6)} />}
          <div className="table-scroll"><table><thead><tr><th>Fiscal period ending</th>{dates.map(date => <th key={date}>{date}</th>)}</tr></thead>
            <tbody>{selected.metrics.map(metric => <tr key={metric.label}><td>{metric.label}</td>{dates.map(date => {
              const point = metric.points.find(item => item.end === date);
              const value = point ? (point.unit === 'USD/shares' ? regular : cells).format(point.value) : '—';
              return <td key={date} className="mono">{point?.filing ? <a href={point.filing} target="_blank" rel="noreferrer" title={point.concept + ' · filed ' + point.filed}>{value} ↗</a> : value}</td>;
            })}</tr>)}</tbody></table></div>
        </section>
        <p className="lab-note">Values use the latest filing available for each reported fiscal period. Quarterly flows appear only when a standalone quarter was reported.</p>
      </> : !error && <p className="empty" role="status">Loading SEC filings…</p>}
    </>}
  </Section>;
}
