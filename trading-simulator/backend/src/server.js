/**
 * SERVER.JS - Main Entry Point for Backend
 * 
 * This file is responsible for:
 * 1. Setting up the Express server for handling HTTP requests
 * 2. Configuring Socket.IO for real-time price updates
 * 3. Connecting to MongoDB database
 * 4. Registering all API routes (authentication and trading)
 * 5. Starting the server on port 5000
 * 
 * Think of this as the "main control center" that brings everything together.
 */

// Import required packages
import express from 'express'; // Web framework for creating REST APIs
import { createServer } from 'http'; // HTTP server (needed for Socket.IO)
import { Server } from 'socket.io'; // Real-time bidirectional communication
import cors from 'cors'; // Allows frontend (different port) to call backend
import dotenv from 'dotenv'; // Loads environment variables from .env file

// Import our custom configuration and route files
import connectDB from './config/database.js'; // MongoDB connection setup
import { initializeMarketSimulator } from './config/binance-web.js'; // Binance WebSocket setup
import authRoutes from './routes/auth.js'; // Login/Register routes
import tradingRoutes from './routes/trading.js'; // Order/Trade routes

// Load environment variables from .env file
// This reads PORT, MONGODB_URI, JWT_SECRET, etc.
dotenv.config();

// Initialize Express app - this creates our web server
const app = express();

// Create HTTP server (needed because Socket.IO requires HTTP server, not just Express)
const httpServer = createServer(app);

// Initialize Socket.IO for real-time communication with frontend
// Socket.IO allows server to "push" data to clients (like price updates)
const io = new Server(httpServer, {
  cors: {
    origin: 'http://localhost:5173', // Allow requests from React frontend
    methods: ['GET', 'POST'] // Allowed HTTP methods
  }
});

/**
 * MIDDLEWARE SETUP
 * Middleware are functions that process requests before they reach routes
 */

// CORS middleware - allows frontend (port 5173) to call backend (port 5000)
// Without this, browser blocks requests due to "Same-Origin Policy"
app.use(cors());

// JSON parser middleware - converts incoming JSON strings to JavaScript objects
// Example: "{"email":"user@test.com"}" becomes req.body.email accessible object
app.use(express.json());

/**
 * DATABASE CONNECTION
 * Connect to MongoDB when server starts
 */
connectDB();

/**
 * API ROUTES REGISTRATION
 * Routes define what happens when user calls specific URLs
 */

// Authentication routes: /api/auth/register, /api/auth/login
app.use('/api/auth', authRoutes);

// Trading routes: /api/orders, /api/wallet, /api/trades
app.use('/api', tradingRoutes);

/**
 * HEALTH CHECK ENDPOINT
 * Simple endpoint to test if server is running
 * Visit http://localhost:5000/api/health in browser to check
 */
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

/**
 * SOCKET.IO CONNECTION HANDLING
 * This runs whenever a client (React app) connects via WebSocket
 * Used for real-time price updates - server pushes data to clients
 */
io.on('connection', (socket) => {
  // Log when a client connects (each browser tab gets unique socket.id)
  console.log('Client connected:', socket.id);

  // Log when client disconnects (browser tab closed or navigated away)
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

/**
 * INITIALIZE MARKET SIMULATOR
 * Connects to Binance WebSocket API and broadcasts real-time prices
 * to all connected clients via Socket.IO
 * This runs continuously in the background
 */
initializeMarketSimulator(io);

/**
 * START THE SERVER
 * Listen on port 5000 (or PORT from .env file)
 * Server starts accepting HTTP requests and WebSocket connections
 */
const PORT = process.env.PORT || 5000; // Use port from .env, default to 5000
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Socket.IO enabled for real-time updates`);
});
