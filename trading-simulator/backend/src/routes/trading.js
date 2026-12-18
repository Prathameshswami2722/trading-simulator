import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import {
  getWallet,
  getOrders,
  createOrder,
  cancelOrder,
  getTrades,
  getReconciliation
} from '../controllers/getwallet-order.js';

const router = express.Router();

// All routes are protected with authMiddleware
router.get('/wallet', authMiddleware, getWallet);
router.get('/orders', authMiddleware, getOrders);
router.post('/orders', authMiddleware, createOrder);
router.patch('/orders/:id/cancel', authMiddleware, cancelOrder);
router.get('/trades', authMiddleware, getTrades);
router.get('/ledger/reconciliation', authMiddleware, getReconciliation);


export default router;
