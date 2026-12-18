import { readFile } from 'node:fs/promises';

export const offlineMode = () => process.env.APEX_OFFLINE_DEMO === 'true';
let archivePromise;

async function archive() {
  if (!process.env.APEX_RECORDING_FILE) throw new Error('APEX_RECORDING_FILE is required in offline mode');
  archivePromise ??= readFile(process.env.APEX_RECORDING_FILE, 'utf8').then(JSON.parse).then(data => {
    if (data.version !== 1 || !Array.isArray(data.series) || data.series.length > 50 ||
      !data.series.every(item => typeof item.instrument?.id === 'string' && Array.isArray(item.candles) && item.candles.length <= 1000)) {
      throw new Error('Invalid APEX historical recording');
    }
    return data;
  });
  return archivePromise;
}

export async function recordedInstruments() {
  const data = await archive();
  return data.series.map(item => ({
    ...item.instrument, intervals: [item.interval], source: item.provider,
    capabilities: { historical: true, liveQuotes: false, orderBook: false, paperTrading: false,
      research: false, referenceOnly: item.kind === 'reference', orderTypes: [] },
  }));
}

export async function recordedSeries(id, { interval, before, count }) {
  const data = await archive();
  const item = data.series.find(entry => entry.instrument.id === id && entry.interval === interval);
  if (!item) throw Object.assign(new Error('Instrument or interval is missing from this recording'), { status: 400 });
  const candles = item.candles.filter(candle => before == null || candle.time < before).slice(-count);
  const instrument = (await recordedInstruments()).find(entry => entry.id === id);
  return {
    instrument, candles, kind: item.kind, status: 'HISTORICAL', recordedAt: data.recordedAt,
    provider: item.provider + ' · local recording', adjustment: item.adjustment,
    lastBarTime: candles.at(-1)?.time ?? null, marketState: 'OFFLINE',
  };
}
