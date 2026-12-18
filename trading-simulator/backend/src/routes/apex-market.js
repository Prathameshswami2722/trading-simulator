import { Router } from 'express';
import { offlineMode } from '../market/recording.js';
import { companyResearch } from '../market/sec-research.js';
import { findInstrument, historicalBars, providerCapabilities, searchInstruments } from '../market/registry.js';

const router = Router();
const familySet = ['stock', 'forex', 'crypto'];
const safeId = value => /^[a-z]+:[a-z-]+:[A-Z0-9.^-]{1,40}$/.test(value);
const upstream = (res, error, message) => res.status([400, 429].includes(error.status) ? error.status : 503)
  .json({ status: 'UNAVAILABLE', message: error.status === 429 ? 'Provider quota exhausted. Try again shortly.' : error.status === 400 ? error.message : message });

router.get('/registry', async (req, res) => {
  const { q = '', family } = req.query;
  if (typeof q !== 'string' || q.length > 64 || (family !== undefined && !familySet.includes(family))) {
    return res.status(400).json({ message: 'Invalid instrument search' });
  }
  try {
    res.json(await searchInstruments(q, family));
  } catch (error) {
    upstream(res, error, 'Instrument registry unavailable');
  }
});

router.get('/registry/:id/bars', async (req, res) => {
  const { id } = req.params;
  const { interval = '1d', before, count = '180', adjustment = 'raw' } = req.query;
  if (!safeId(id) || typeof interval !== 'string' || typeof count !== 'string' || !/^\d{1,4}$/.test(count) ||
    Number(count) < 1 || Number(count) > 1000 || !['raw', 'split', 'all'].includes(adjustment) ||
    (before !== undefined && (typeof before !== 'string' || !/^\d{1,10}$/.test(before) || +before <= 0 || +before > Date.now() / 1000))) {
    return res.status(400).json({ message: 'Invalid historical request' });
  }
  try {
    const item = await findInstrument(id);
    if (!item) return res.status(404).json({ message: 'Instrument is not listed in the registry' });
    res.json(await historicalBars(item, { interval, before: before == null ? undefined : +before, count: +count, adjustment }));
  } catch (error) {
    upstream(res, error, 'Historical provider is unavailable');
  }
});

router.get('/research/:symbol', async (req, res) => {
  if (offlineMode()) return res.status(503).json({ message: 'SEC EDGAR is offline in demonstration mode' });
  const { symbol } = req.params;
  const { period = 'annual' } = req.query;
  if (!/^[A-Z0-9.^-]{1,14}$/.test(symbol) || !['annual', 'quarterly'].includes(period)) return res.status(400).json({ message: 'Invalid research request' });
  try {
    const company = await companyResearch(symbol, period);
    if (!company) return res.status(404).json({ message: 'No confirmed SEC issuer mapping for this symbol' });
    res.json(company);
  } catch (error) {
    upstream(res, error, 'SEC EDGAR research is unavailable');
  }
});

router.get('/providers', (req, res) => res.json({ providers: providerCapabilities() }));
export default router;
