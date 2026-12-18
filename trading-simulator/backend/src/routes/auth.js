import express from 'express';
import { register, login } from '../controllers/register-login.js';

import User from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);

router.get('/session', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('email').lean();
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    res.json({ user: { id: String(user._id), email: user.email } });
  } catch {
    res.status(503).json({ message: 'Session verification unavailable' });
  }
});

export default router;
