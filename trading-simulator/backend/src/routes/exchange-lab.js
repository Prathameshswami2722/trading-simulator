import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { MatchingBook } from '../trading/matching-book.js';

const router = Router();
router.post('/exchange-lab', authMiddleware, (req, res) => {
  const { side, price, quantity, tif } = req.body ?? {};
  if (![price, quantity].every(value => typeof value === 'string' && /^(0|[1-9]\d{0,5})$/.test(value))) {
    return res.status(400).json({ message: 'Enter integer price ticks and lots.' });
  }
  const book = new MatchingBook();
  for (const [id, direction, level, lots] of [
    ['A1', 'SELL', 101n, 4n], ['A2', 'SELL', 101n, 3n], ['A3', 'SELL', 103n, 8n],
    ['B1', 'BUY', 99n, 6n], ['B2', 'BUY', 98n, 10n],
  ]) book.submit({ id, side: direction, price: level, quantity: lots });

  try {
    const before = book.snapshot();
    const result = book.submit({ id: 'DEMO', side, price: price === '0' ? null : BigInt(price), quantity: BigInt(quantity), tif });
    const after = book.snapshot();
    // Encode integer ticks and lots exactly for clients.
    const encode = (_, value) => typeof value === 'bigint' ? String(value) : value;
    res.type('json').send(JSON.stringify({ before, result, after }, encode));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    res.status(400).json({ message: error.message });
  }
});
export default router;
