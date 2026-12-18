/**
 * TRADE.JS - Trade Model (Database Schema)
 * 
 * This file defines the structure of Trade documents in MongoDB.
 * A trade is a historical record of a completed buy/sell transaction.
 * 
 * Difference between Order and Trade:
 * - Order = Current/active orders (can be cancelled, status changes)
 * - Trade = Historical record (immutable, never modified, for history tracking)
 * 
 * Used for Trade History page and analytics
 */

import mongoose from 'mongoose';

/**
 * TRADE SCHEMA DEFINITION
 * Blueprint for trade history documents
 */
const tradeSchema = new mongoose.Schema({
  /**
   * USER ID FIELD
   * Links trade to specific user
   */
  userId: {
    type: mongoose.Schema.Types.ObjectId, // MongoDB unique ID
    ref: 'User',         // References User model
    required: true       // Every trade must belong to a user
  },
  
  /**
   * TRADE TYPE FIELD
   * Was this a buy or sell trade?
   */
  type: {
    type: String,
    enum: ['BUY', 'SELL'], // Only BUY or SELL allowed
    required: true
  },
  
  /**
   * TRADING PAIR FIELD
   * Which cryptocurrency was traded
   */
  pair: {
    type: String,
    default: 'BTC/USDT'    // Default to Bitcoin
  },
  
  /**
   * TIME FIELD
   * Exact timestamp when trade was executed
   * Used for sorting trades by date in history
   */
  time: {
    type: Date,
    default: Date.now      // Automatically records current time
  },
  
  /**
   * PRICE FIELD
   * Price per unit at which trade was executed
   * Example: 86123 = traded at $86,123 per BTC
   */
  price: {
    type: Number,
    required: true,
    min: 0                 // Cannot be negative
  },
  
  /**
   * VOLUME FIELD
   * Amount of cryptocurrency traded
   * Same as "amount" but often used in trading terminology
   * Example: 0.5 = traded 0.5 BTC
   */
  volume: {
    type: Number,
    required: true,
    min: 0
  },
  
  /**
   * AMOUNT FIELD
   * Quantity of crypto in the trade
   * (Duplicate of volume for compatibility)
   */
  amount: {
    type: Number,
    required: true,
    min: 0
  }
});

/**
 * CREATE AND EXPORT MODEL
 * Creates "trades" collection in MongoDB
 * Used for querying trade history: Trade.find(), Trade.create()
 */
tradeSchema.add({ orderId: mongoose.Schema.Types.ObjectId, quantityExact: String, priceExact: String });

tradeSchema.index({ userId: 1, time: -1, _id: -1 });

export default mongoose.model('Trade', tradeSchema);
