import Order from '../models/Order.js';
import Trade from '../models/Trade.js';
import User from '../models/User.js';

/**
 * Get user wallet balance
 * GET /api/wallet
 */
export const getWallet = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      usdtBalance: user.wallet.usdtBalance,
      btcBalance: user.wallet.btcBalance,
      ethBalance: user.wallet.ethBalance
    });
  } catch (error) {
    console.error('Get wallet error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Get user orders
 * GET /api/orders
 */
export const getOrders = async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Create new order
 * POST /api/orders
 */
export const createOrder = async (req, res) => {
  try {
    const { type, amount, price, pair = 'BTC/USDT' } = req.body;

    // Validation
    if (!type || !amount || !price) {
      return res.status(400).json({ message: 'Type, amount, and price are required' });
    }

    if (amount <= 0 || price <= 0) {
      return res.status(400).json({ message: 'Amount and price must be greater than 0' });
    }

    if (!['BUY', 'SELL'].includes(type)) {
      return res.status(400).json({ message: 'Type must be BUY or SELL' });
    }

    // Get user wallet
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const totalCost = amount * price;
    const crypto = pair.split('/')[0]; // BTC or ETH

    // Check balance and update wallet
    if (type === 'BUY') {
      // Check USDT balance
      if (user.wallet.usdtBalance < totalCost) {
        return res.status(400).json({ message: 'Insufficient USDT balance' });
      }

      // Deduct USDT, add crypto
      user.wallet.usdtBalance -= totalCost;
      if (crypto === 'BTC') {
        user.wallet.btcBalance += amount;
      } else if (crypto === 'ETH') {
        user.wallet.ethBalance += amount;
      }
    } else {
      // SELL order - check crypto balance
      const cryptoBalance = crypto === 'BTC' ? user.wallet.btcBalance : user.wallet.ethBalance;
      
      if (cryptoBalance < amount) {
        return res.status(400).json({ message: `Insufficient ${crypto} balance` });
      }

      // Deduct crypto, add USDT
      if (crypto === 'BTC') {
        user.wallet.btcBalance -= amount;
      } else if (crypto === 'ETH') {
        user.wallet.ethBalance -= amount;
      }
      user.wallet.usdtBalance += totalCost;
    }

    // Save updated wallet
    await user.save();

    // Create order
    const order = await Order.create({
      userId: req.userId,
      type,
      amount,
      price,
      pair,
      status: 'FILLED'
    });

    // Create trade record
    await Trade.create({
      userId: req.userId,
      type,
      pair,
      time: new Date(),
      price,
      volume: amount,
      amount
    });

    res.status(201).json({
      message: 'Order created successfully',
      order,
      wallet: {
        usdtBalance: user.wallet.usdtBalance,
        btcBalance: user.wallet.btcBalance,
        ethBalance: user.wallet.ethBalance
      }
    });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Get user trades
 * GET /api/trades
 */
export const getTrades = async (req, res) => {
  try {
    const trades = await Trade.find({ userId: req.userId }).sort({ time: -1 });
    res.json(trades);
  } catch (error) {
    console.error('Get trades error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Cancel an order
 * PATCH /api/orders/:id/cancel
 */
export const cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findOne({ _id: id, userId: req.userId });
    
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (order.status !== 'OPEN') {
      return res.status(400).json({ message: 'Can only cancel open orders' });
    }

    order.status = 'CANCELLED';
    await order.save();

    res.json({
      message: 'Order cancelled',
      order
    });
  } catch (error) {
    console.error('Cancel order error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Generate fake trade
 * POST /api/trades/fake
 */
export const createFakeTrade = async (req, res) => {
  try {
    // Generate random trade data
    const randomPrice = Math.floor(Math.random() * (70000 - 30000 + 1)) + 30000;
    const randomVolume = parseFloat((Math.random() * 2).toFixed(4));
    const randomType = Math.random() > 0.5 ? 'BUY' : 'SELL';

    const trade = await Trade.create({
      userId: req.userId,
      type: randomType,
      pair: 'BTC/USDT',
      time: new Date(),
      price: randomPrice,
      volume: randomVolume,
      amount: randomVolume
    });

    res.status(201).json({
      message: 'Fake trade generated',
      trade
    });
  } catch (error) {
    console.error('Create fake trade error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
