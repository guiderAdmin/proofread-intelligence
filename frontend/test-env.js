import { config } from 'dotenv';
import path from 'path';
config({ path: '.env.local' });
console.log('MONGODB_URI:', process.env.MONGODB_URI);
