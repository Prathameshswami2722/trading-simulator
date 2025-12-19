/**
 * AUTH.JS - Authentication Middleware
 * 
 * This file is responsible for:
 * 1. Verifying JWT tokens on protected routes
 * 2. Extracting user ID from valid tokens
 * 3. Blocking unauthorized requests
 * 
 * Middleware = Function that runs BEFORE the controller
 * Think of it as a "security guard" checking your ID before letting you in
 * 
 * Why needed? Prevents unauthorized users from accessing protected APIs
 * like /api/orders, /api/wallet, etc.
 */

import jwt from 'jsonwebtoken'; // Library for creating and verifying JWT tokens

/**
 * AUTHENTICATION MIDDLEWARE FUNCTION
 * Runs on every protected route to verify user identity
 * 
 * Flow:
 * 1. Request arrives with Authorization header
 * 2. Extract JWT token from header
 * 3. Verify token is valid and not expired
 * 4. Extract userId from token
 * 5. Attach userId to request object
 * 6. Call next() to proceed to controller
 * 
 * @param {Object} req - Express request object (contains headers, body, params)
 * @param {Object} res - Express response object (used to send response back)
 * @param {Function} next - Callback to proceed to next middleware/controller
 */
export const authMiddleware = (req, res, next) => {
  try {
    /**
     * STEP 1: GET TOKEN FROM HEADER
     * Frontend sends: Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
     */
    const authHeader = req.headers.authorization;
    
    /**
     * STEP 2: VALIDATE HEADER FORMAT
     * Check if:
     * - Header exists
     * - Starts with "Bearer " (standard format)
     * If not, user is not logged in
     */
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    /**
     * STEP 3: EXTRACT TOKEN
     * Remove "Bearer " prefix to get just the token
     * Example: "Bearer abc123" → "abc123"
     */
    const token = authHeader.substring(7); // Start from index 7 (after "Bearer ")
    
    /**
     * STEP 4: VERIFY TOKEN
     * jwt.verify() checks:
     * - Token signature is valid (not tampered with)
     * - Token is not expired (within 7 days)
     * - Token was created with our SECRET key
     * 
     * If verification succeeds, returns decoded payload: { userId: "693bcd71..." }
     * If verification fails, throws error
     */
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    /**
     * STEP 5: ATTACH USER ID TO REQUEST
     * Now every controller function can access req.userId
     * This tells us WHO is making the request
     * 
     * Example: User A places order → req.userId = "693bcd71..."
     *          Controller knows to update User A's wallet, not User B's
     */
    req.userId = decoded.userId;
    
    /**
     * STEP 6: PROCEED TO CONTROLLER
     * next() tells Express "authentication passed, continue to controller"
     * If we don't call next(), request hangs and never reaches controller
     */
    next();
  } catch (error) {
    /**
     * ERROR HANDLING
     * If jwt.verify() fails, token is invalid or expired
     * Return 401 Unauthorized status
     * User must log in again to get new token
     */
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};
