/**
 * 
 * This file contains functions that handle user registration and login.
 * 
 * Think of controllers as the "chef" in a restaurant:
 * - Routes = Menu (defines what can be ordered)
 * - Middleware = Waiter (checks and validates order)
 * - Controller = Chef (does the actual work)
 * - Database = Kitchen storage (ingredients/data)
 */

import bcrypt from 'bcryptjs'; // Library for hashing passwords securely
import jwt from 'jsonwebtoken'; // Library for creating JWT tokens
import User from '../models/User.js'; // User model for database operations 

/**
 * REGISTER NEW USER
 * Endpoint: POST /api/auth/register
 * 
 * What this function does:
 * 1. Receives email and password from frontend
 * 2. Validates input (email exists, password long enough)
 * 3. Checks if email already registered
 * 4. Encrypts password with bcrypt (never store plain text!)
 * 5. Creates user in database with default wallet ($10,000 USDT)
 * 6. Generates JWT token for auto-login
 * 7. Sends token and user info back to frontend
 * 
 * @param {Object} req - Request object containing email and password in body
 * @param {Object} res - Response object to send data back to frontend
 */
export const register = async (req, res) => {
  try {
    // Extract email and password from request body
    // Frontend sends: { email: "user@test.com", password: "secret123" }
    const { email: input, password } = req.body ?? {};
    const email = typeof input === 'string' ? input.trim().toLowerCase() : '';

    /**
     * INPUT VALIDATION
     * Check if required fields are present
     */
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254 || typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Password must be at least 6 characters for security
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    /**
     * CHECK FOR DUPLICATE EMAIL
     * Search database for existing user with same email
     * User.findOne() = Mongoose method to find one document matching criteria
     */
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    /**
     * HASH PASSWORD WITH BCRYPT
     * Why hash? So if database is compromised, attackers can't see real passwords
     * 
     * bcrypt.genSalt(10) = Generate random "salt" (10 rounds of hashing)
     * Higher rounds = more secure but slower (10 is good balance)
     * 
     * Example: "password123" → "$2a$10$N9qo8uLiYU3hwQtJdJZqJe..." (irreversible)
     */
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    /**
     * CREATE USER IN DATABASE
     * User.create() inserts new document into MongoDB
     * Automatically adds wallet with default values from schema:
     * {
     *   email: "user@test.com",
     *   passwordHash: "$2a$10$...",
     *   wallet: { usdtBalance: 10000, btcBalance: 0, ethBalance: 0 }
     * }
     */
    const user = await User.create({
      email,
      passwordHash
    });

    /**
     * GENERATE JWT TOKEN
     * Token = Encrypted string containing user's ID
     * Purpose: User sends this token with every request to prove identity
     * 
     * jwt.sign() creates token with:
     * - Payload: { userId: user._id } (what to encode)
     * - Secret: process.env.JWT_SECRET (encryption key, only server knows)
     * - Options: { expiresIn: '7d' } (token valid for 7 days)
     * 
     * Result: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." (long encrypted string)
     */
    const token = jwt.sign(
      { userId: user._id }, // Payload - data to encode
      process.env.JWT_SECRET, // Secret key from .env
      { expiresIn: '7d' } // Token expires in 7 days
    );

    /**
     * SEND SUCCESS RESPONSE
     * Status 201 = Created (new resource created successfully)
     * Frontend receives token and saves to localStorage
     * Frontend uses token for all future API calls
     */
    res.status(201).json({
      message: 'User registered successfully',
      token, // JWT token for authentication
      user: {
        id: user._id, // MongoDB's unique ID
        email: user.email // User's email
      }
    });
  } catch (error) {
    // If anything goes wrong (database error, etc.), log and send error response
    if (error.code === 11000) return res.status(400).json({ message: 'User already exists' });
    console.error('Register error:', error.name);
    res.status(500).json({ message: 'Server error during registration' });
  }
};

/**
 * LOGIN EXISTING USER
 * Endpoint: POST /api/auth/login
 * 
 * What this function does:
 * 1. Receives email and password from frontend
 * 2. Finds user in database by email
 * 3. Compares entered password with stored hash
 * 4. If match, generates JWT token
 * 5. Sends token back to frontend
 * 
 * @param {Object} req - Request object with email and password
 * @param {Object} res - Response object
 */
export const login = async (req, res) => {
  try {
    // Extract credentials from request
    const { email: input, password } = req.body ?? {};
    const email = typeof input === 'string' ? input.trim().toLowerCase() : '';

    /**
     * INPUT VALIDATION
     */
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254 || typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    /**
     * FIND USER BY EMAIL
     * Search database for user with this email
     * Returns user document or null if not found
     */
    const user = await User.findOne({ email });
    if (!user) {
      // User doesn't exist - return generic error message
      // Don't say "user not found" or "wrong password" - prevents email enumeration attack
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    /**
     * VERIFY PASSWORD
     * bcrypt.compare() checks if plain text password matches hashed password
     * It re-hashes the input and compares with stored hash
     * 
     * Example: 
     * Input: "password123"
     * Stored: "$2a$10$N9qo8..."
     * bcrypt re-hashes input → compares → returns true/false
     * 
     * Why not decrypt stored hash? bcrypt is one-way (can't be decrypted)
     */
    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      // Wrong password - return same generic error message
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    /**
     * GENERATE JWT TOKEN
     * User proved identity, create token for future requests
     * Same logic as register function
     */
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    /**
     * SEND SUCCESS RESPONSE
     * Status 200 = OK (request successful)
     * Frontend saves token and redirects to dashboard
     */
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Login error:', error.name);
    res.status(500).json({ message: 'Server error during login' });
  }
};
