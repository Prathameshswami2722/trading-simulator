import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const testConnection = async () => {
  try {
    console.log('Testing MongoDB connection...');
    console.log('URI:', process.env.MONGODB_URI);
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB Connected Successfully!');
    
    // List all collections
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('\n📁 Collections in database:');
    collections.forEach(c => console.log(`  - ${c.name}`));
    
    // Count documents
    console.log('\n📊 Document counts:');
    const users = await mongoose.connection.db.collection('users').countDocuments();
    const orders = await mongoose.connection.db.collection('orders').countDocuments();
    const trades = await mongoose.connection.db.collection('trades').countDocuments();
    
    console.log(`  Users: ${users}`);
    console.log(`  Orders: ${orders}`);
    console.log(`  Trades: ${trades}`);
    
    // Show one sample user (if exists)
    if (users > 0) {
      console.log('\n👤 Sample User:');
      const sampleUser = await mongoose.connection.db.collection('users').findOne({});
      console.log('  Email:', sampleUser.email);
      console.log('  Wallet:', sampleUser.wallet);
      console.log('  Created:', sampleUser.createdAt);
    } else {
      console.log('\n⚠️  No users yet. Register an account to see data!');
    }
    
    mongoose.connection.close();
    console.log('\n✅ Test completed!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

testConnection();
