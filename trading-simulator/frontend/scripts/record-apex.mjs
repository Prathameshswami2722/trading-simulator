import { writeFile } from 'node:fs/promises';

const path = process.argv[2];
if (!path) throw new Error('Usage: node scripts/record-apex.mjs /path/to/private-recording.json');
const host = new URL(process.env.PAPER_LOAD_URL || 'http://localhost:5102');
if (!['localhost', '127.0.0.1', '[::1]'].includes(host.hostname)) throw new Error('Use a local APEX instance.');
const selection = [['NVDA', 'stock', 'NVDA'], ['AAPL', 'stock', 'AAPL'], ['EUR/USD', 'forex', 'EURUSD'], ['BTC', 'crypto', 'BTCUSDT']];
async function get(resource) {
  const response = await fetch(new URL('/api/' + resource, host), { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(resource + ' returned HTTP ' + response.status);
  return response.json();
}
const series = [];
for (const [query, family, symbol] of selection) {
  const list = await get('registry?' + new URLSearchParams({ q: query, family }));
  const item = list.instruments.find(instrument => instrument.symbol === symbol);
  if (!item) throw new Error('Instrument unavailable: ' + symbol);
  const data = await get('registry/' + encodeURIComponent(item.id) + '/bars?interval=1d&count=100');
  if (!data.candles.length) throw new Error('Empty recording: ' + symbol);
  const { instrument, provider, candles, kind, adjustment } = data;
  series.push({ instrument, provider, candles, kind, adjustment, interval: '1d' });
}
await writeFile(path, JSON.stringify({ version: 1, recordedAt: new Date().toISOString(), series }), { flag: 'wx', mode: 0o600 });
console.log('Recorded ' + series.length + ' historical series to a private local file.');
