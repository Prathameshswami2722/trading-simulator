/**
 * DATABASE.JS - MongoDB Connection Configuration
 */

import mongoose from 'mongoose'; // ODM (Object Document Mapper) for MongoDB

/**
 * CONNECT TO MONGODB
 */
const connectDB = async () => {
  try {
    // Attempt to connect to MongoDB using URL from .env file
    // process.env.MONGODB_URI = "mongodb://localhost:27017/trading-simulator"
    const conn = await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    
    // If connection successful, log the host (usually "localhost")
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    // If connection fails, log the error message
    console.error('MongoDB connection failed:', error.name);
    
    // Exit the application with error code 1
    // This stops the server because it can't work without database
    process.exit(1);
  }
};

// Export the function so server.js can use it
export default connectDB;
