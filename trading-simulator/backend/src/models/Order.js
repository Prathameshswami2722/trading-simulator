/**
 * ORDER.JS - Order Model (Database Schema)
 * 
 * This file defines the structure of Order documents in MongoDB.
 * An order represents a buy or sell request made by a user.
 * 
 * Think of it like a "receipt" that records:
 * - Who placed the order (userId)
 * - What they want to do (BUY or SELL)
 * - How much crypto they want (amount)
 * - At what price (price)
 * - Current status (OPEN, FILLED, CANCELLED)
 */

import mongoose from 'mongoose';

/**
 * ORDER SCHEMA DEFINITION
 * Blueprint for order documents in the database
 */
const orderSchema = new mongoose.Schema({
  /**
   * USER ID FIELD
   * Links order to specific user (relationship/foreign key)
   */
  userId: {
    type: mongoose.Schema.Types.ObjectId, // MongoDB's unique ID format
    ref: 'User',         // References the User model (creates relationship)
    required: true       // Every order must belong to a user
  },
  
  /**
   * ORDER TYPE FIELD
   * Specifies if user is buying or selling
   */
  type: {
    type: String,
    enum: ['BUY', 'SELL'], // Only these two values allowed (validation)
    required: true          // Must specify BUY or SELL
  },
  
  /**
   * AMOUNT FIELD
   * How much cryptocurrency to buy/sell
   * Example: 0.5 means half a Bitcoin
   */
  amount: {
    type: Number,
    required: true,        // Must specify amount
    min: 0                 // Cannot be negative (validation rule)
  },
  
  /**
   * PRICE FIELD
   * Price per unit of cryptocurrency in USDT
   * Example: 86000 means $86,000 per BTC
   */
  price: {
    type: Number,
    required: true,        // Must specify price
    min: 0                 // Cannot be negative
  },
  
  /**
   * PAIR FIELD
   * Trading pair (which crypto vs which currency)
   * Examples: "BTC/USDT" = Bitcoin vs USDT, "ETH/USDT" = Ethereum vs USDT
   */
  pair: {
    type: String,
    default: 'BTC/USDT'    // Default to Bitcoin if not specified
  },
  
  /**
   * STATUS FIELD
   * Current state of the order
   * - OPEN: Waiting to be executed (not used in current implementation)
   * - FILLED: Order completed successfully
   * - CANCELLED: User cancelled the order
   */
  status: {
    type: String,
    enum: ['OPEN', 'FILLED', 'CANCELLED'], // Only these values allowed
    default: 'FILLED'      // In simulator, orders execute instantly (filled immediately)
  },
  
  /**
   * CREATED AT FIELD
   * When the order was placed
   */
  createdAt: {
    type: Date,
    default: Date.now      // Automatically set to current time
  }
});

/**
 * CREATE AND EXPORT MODEL
 * Creates "orders" collection in MongoDB
 * Provides methods like: Order.create(), Order.find(), Order.findById()
 */
orderSchema.index({ userId: 1, createdAt: -1, _id: -1 });
orderSchema.add({ idempotencyKey: String, quantityExact: String, priceExact: String });
orderSchema.index({ userId: 1, idempotencyKey: 1 }, {
  unique: true,
  partialFilterExpression: { idempotencyKey: { $type: 'string' } },
});

export default mongoose.model('Order', orderSchema);
