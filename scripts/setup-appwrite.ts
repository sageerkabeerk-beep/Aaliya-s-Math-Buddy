import dotenv from 'dotenv';
import { Client, Storage, TablesDB } from 'node-appwrite';
import { provisionAppwriteSchema } from '../src/server/appwrite-schema.ts';

dotenv.config();

const endpoint = process.env['APPWRITE_ENDPOINT'] || process.env['VITE_APPWRITE_ENDPOINT'];
const projectId = process.env['APPWRITE_PROJECT_ID'] || process.env['VITE_APPWRITE_PROJECT_ID'];
const apiKey = process.env['APPWRITE_SERVER_API_KEY'];
const databaseId = process.env['APPWRITE_DATABASE_ID'] || 'math_buddy_db';
const bucketId = process.env['APPWRITE_STORAGE_BUCKET_ID'] || 'textbooks';

if (!endpoint || !projectId || !apiKey) {
  console.error(
    'Missing required env vars: APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_SERVER_API_KEY',
  );
  process.exit(1);
}

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
const tablesDB = new TablesDB(client);
const storage = new Storage(client);

provisionAppwriteSchema({
  tablesDB,
  storage,
  databaseId,
  bucketId,
  verbose: true,
})
  .then(() => {
    console.log('Appwrite provisioning complete!');
  })
  .catch((err) => {
    console.error('Setup failed:', err);
    process.exit(1);
  });
