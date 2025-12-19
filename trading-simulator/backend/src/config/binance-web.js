/**
 * MARKETSIMULATOR.JS - Real-Time Price Integration
 * 
 * This file is responsible for:
 * 1. Connecting to Binance's WebSocket API (live cryptocurrency exchange)
 * 2. Receiving real-time BTC and ETH price updates
 * 3. Broadcasting prices to all connected users via Socket.IO
 * 4. Handling connection errors and auto-reconnecting
 * 
 * Why WebSocket? Unlike HTTP which is request-response, WebSocket allows
 * the server (Binance) to "push" data to us whenever price changes.
 * This is much more efficient than asking "what's the price?" every second.
 */

import WebSocket from 'ws'; // WebSocket client library for connecting to Binance

/**
 * In-memory storage for latest prices
 * These default values are overwritten once Binance connection establishes
 */
const marketPrices = {
  BTCUSDT: 42000, // Default BTC price (will be replaced with real price)
  ETHUSDT: 2500   // Default ETH price (will be replaced with real price)
};

/**
 * INITIALIZE MARKET SIMULATOR
 * Sets up WebSocket connections to Binance and broadcasts prices
 * 
 * @param {SocketIO.Server} io - Socket.IO instance from server.js
 *                                Used to broadcast prices to all connected clients
 */
export const initializeMarketSimulator = (io) => {
  console.log('🔗 Connecting to Binance WebSocket for real-time prices...');

  /**
   * CREATE WEBSOCKET CONNECTIONS
   * Binance provides free public WebSocket streams for ticker data
   * Format: wss://stream.binance.com:9443/ws/{symbol}@ticker
   * Ticker = 24-hour rolling window statistics for a trading pair
   */
  const btcStream = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@ticker');
  const ethStream = new WebSocket('wss://stream.binance.com:9443/ws/ethusdt@ticker');

  /**
   * BTC PRICE UPDATES
   * This event fires whenever Binance sends new BTC price data
   * Typically updates multiple times per second when market is active
   */
  btcStream.on('message', (data) => {
    try {
      // Parse JSON data from Binance
      const ticker = JSON.parse(data);
      
      // Extract current price (ticker.c = "close" or current price)
      const price = parseFloat(ticker.c);
      
      // Extract 24-hour price change percentage (ticker.P = percentage change)
      const priceChange = parseFloat(ticker.P);

      // Update our in-memory price storage
      marketPrices.BTCUSDT = price;

      /**
       * BROADCAST TO ALL CLIENTS
       */
      io.emit('market:update', {      //sends data to all connected react apps
        symbol: 'BTCUSDT',            // Trading pair identifier
        price: price,                  // Current price (e.g., 86123.45)
        change: priceChange,           // 24h change % (e.g., +1.05 or -2.30)
        timestamp: new Date().toISOString() // When this price was received
      });

      // Log price to console for monitoring
      console.log(`📈 BTC: $${price.toFixed(2)} (${priceChange > 0 ? '+' : ''}${priceChange.toFixed(2)}%)`);
    } catch (error) {
      // If JSON parsing fails or data is malformed, log error
      console.error('Error parsing BTC data:', error);
    }
  });

  /**
   * ETH PRICE UPDATES
   * Same logic as BTC, but for Ethereum
   */
  ethStream.on('message', (data) => {
    try {
      const ticker = JSON.parse(data);
      const price = parseFloat(ticker.c);
      const priceChange = parseFloat(ticker.P);

      marketPrices.ETHUSDT = price;

      // Broadcast ETH price to all connected clients
      io.emit('market:update', {
        symbol: 'ETHUSDT',
        price: price,
        change: priceChange,
        timestamp: new Date().toISOString()
      });

      console.log(`📈 ETH: $${price.toFixed(2)} (${priceChange > 0 ? '+' : ''}${priceChange.toFixed(2)}%)`);
    } catch (error) {
      console.error('Error parsing ETH data:', error);
    }
  });

  /**
   * ERROR HANDLING
   * WebSocket connections can fail due to network issues
   */
  btcStream.on('error', (error) => {
    console.error('❌ BTC WebSocket error:', error.message);
  });

  ethStream.on('error', (error) => {
    console.error('❌ ETH WebSocket error:', error.message);
  });

  /**
   * AUTO-RECONNECT ON DISCONNECT
   * If Binance closes the connection, automatically reconnect after 5 seconds
   * This ensures continuous price updates even if network temporarily fails
   */
  btcStream.on('close', () => {
    console.log('⚠️ BTC stream closed, reconnecting in 5 seconds...');
    setTimeout(() => initializeMarketSimulator(io), 5000);
  });

  ethStream.on('close', () => {
    console.log('⚠️ ETH stream closed, reconnecting in 5 seconds...');
  });

  /**
   * CONNECTION SUCCESS LOGS
   * Fires when WebSocket connection successfully opens
   */
  btcStream.on('open', () => console.log('✅ BTC stream connected'));
  ethStream.on('open', () => console.log('✅ ETH stream connected'));
};

/**
 * GET CURRENT PRICES
 * Returns the latest prices from memory
 * Used by API endpoints if needed
 * 
 * @returns {Object} Current BTC and ETH prices
 */
export const getMarketPrices = () => {
  return { ...marketPrices }; // Return copy to prevent external modification
};
