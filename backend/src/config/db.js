const mongoose = require('mongoose');

let connectionPromise = null;

const getStorageMode = () => String(process.env.STORAGE_MODE || 'mongodb').trim().toLowerCase();

const usesMongoStorage = () => getStorageMode() === 'mongodb';

const logConnectionState = () => {
  mongoose.connection.on('connected', () => {
    console.log(`[MongoDB] Connected to database "${mongoose.connection.name}".`);
  });
  mongoose.connection.on('reconnected', () => {
    console.log('[MongoDB] Connection restored. MongoDB remains the active storage backend.');
  });
  mongoose.connection.on('disconnected', () => {
    if (usesMongoStorage()) {
      console.error('[MongoDB] Connection lost. Requests will fail until MongoDB reconnects; no local fallback will be used.');
    }
  });
  mongoose.connection.on('error', (error) => {
    console.error(`[MongoDB] Connection error (${error.name || 'Error'}${error.code ? `, code ${error.code}` : ''}).`);
  });
};

logConnectionState();

const connectDB = async () => {
  const mode = getStorageMode();
  if (mode === 'local') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('STORAGE_MODE=local is only allowed outside production.');
    }
    console.warn('[Storage] Explicit development local-file mode selected. MongoDB is not active.');
    return false;
  }

  if (mode !== 'mongodb') {
    throw new Error('Invalid STORAGE_MODE. Set STORAGE_MODE=mongodb or STORAGE_MODE=local.');
  }

  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI is required when STORAGE_MODE=mongodb. Set it in backend/.env.');
  }

  if (mongoose.connection.readyState === 1) return true;
  if (connectionPromise) return connectionPromise;

  connectionPromise = mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  }).then(() => true).catch((error) => {
    console.error(`[MongoDB] Initial connection failed (${error.name || 'Error'}${error.code ? `, code ${error.code}` : ''}). Check Atlas network access, cluster status, and database-user credentials. The backend will not start and will not fall back to local files.`);
    throw error;
  }).finally(() => {
    connectionPromise = null;
  });

  return connectionPromise;
};

const isMongoConnected = () => mongoose.connection.readyState === 1;

module.exports = connectDB;
module.exports.isMongoConnected = isMongoConnected;
module.exports.usesMongoStorage = usesMongoStorage;
module.exports.getStorageMode = getStorageMode;
