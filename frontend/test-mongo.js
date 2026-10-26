import mongoose from 'mongoose';
const uri = 'mongodb://127.0.0.1:27017/proofdesk';
try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 2000 });
  console.log('Successfully connected to MongoDB');
  process.exit(0);
} catch (err) {
  console.error('Failed to connect to MongoDB:', err.message);
  process.exit(1);
}
