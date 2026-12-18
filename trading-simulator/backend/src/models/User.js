/**
 * USER.JS - User Model (Database Schema)
 * 
 * This file defines the structure of User documents in MongoDB.
 * It acts as a blueprint that ensures all user data follows the same format.
 * 
 * Mongoose Schema = Rules for how data should look in the database
 * Model = Interface to interact with the database (create, read, update, delete users)
 */

import mongoose from 'mongoose'; // MongoDB object modeling library

/**
 * USER SCHEMA DEFINITION
 * Defines what fields a user document must/can have
 * Like a form that says: "These are the required fields and their types"
 */
const userSchema = new mongoose.Schema({
  /**
   * EMAIL FIELD
   * User's email address (used for login)
   */
  email: {
    type: String,        // Must be text
    required: true,      // Cannot create user without email
    unique: true,        // No two users can have same email (prevents duplicates)
    lowercase: true,     // Automatically converts to lowercase (john@TEST.com → john@test.com)
    trim: true           // Removes spaces from start/end (" user@test.com " → "user@test.com")
  },
  
  /**
   * PASSWORD HASH FIELD
   * Stores encrypted password (NOT plain text for security)
   * Generated using bcrypt during registration
   * Example: "$2a$10$N9qo8uLiYU..." (irreversible encryption)
   */
  passwordHash: {
    type: String,        // Encrypted password string
    required: true       // Must have password to create account
  },
  
  /**
   * WALLET OBJECT
   * Stores user's virtual money and crypto balances
   * This is the "bank account" where we track their holdings
   */
  wallet: {
    /**
     * USDT BALANCE
     * USDT = US Dollar Tether (stablecoin, acts like regular USD)
     * This is the "cash" users spend to buy crypto
     */
    usdtBalance: {
      type: Number,      // Numeric value (e.g., 8598.50)
      default: 10000     // New users start with $10,000 virtual money
    },
    
    /**
     * BTC BALANCE
     * How much Bitcoin user owns
     */
    btcBalance: {
      type: Number,      // Can be fractional (e.g., 0.5 BTC)
      default: 0         // New users start with 0 BTC
    },
    
    /**
     * ETH BALANCE
     * How much Ethereum user owns
     */
    ethBalance: {
      type: Number,      // Can be fractional (e.g., 1.5 ETH)
      default: 0         // New users start with 0 ETH
    }
  },
  
  /**
   * CREATED AT FIELD
   * Timestamp when user account was created
   * Automatically set to current date/time
   */
  createdAt: {
    type: Date,          // Date object
    default: Date.now    // Automatically sets to current time when user created
  }
});

/**
 * CREATE AND EXPORT MODEL
 * mongoose.model() creates a "User" collection in MongoDB
 * This gives us methods like: User.create(), User.findOne(), User.findById()
 * 
 * Collection name in MongoDB = "users" (automatically pluralized and lowercased)
 */
userSchema.add({
  settlement: {
    usdtBalance: mongoose.Schema.Types.Decimal128,
    btcBalance: mongoose.Schema.Types.Decimal128,
    ethBalance: mongoose.Schema.Types.Decimal128,
  },
});

export default mongoose.model('User', userSchema);
