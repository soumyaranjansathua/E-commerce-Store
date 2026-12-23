import 'dotenv/config';
import mongoose from 'mongoose';
import { seedCatalog } from './seedData.js';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/forme-store';

try {
  await mongoose.connect(uri);
  await seedCatalog();
} catch (err) {
  console.error('Seed failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

