const { test } = require('node:test');
const assert = require('node:assert/strict');

const connectDB = require('../src/config/db');

test('MongoDB remains the selected storage backend while disconnected', () => {
  process.env.STORAGE_MODE = 'mongodb';
  assert.equal(connectDB.usesMongoStorage(), true);
  assert.equal(connectDB.isMongoConnected(), false);
});

test('MongoDB mode refuses to start without MONGO_URI instead of falling back', async () => {
  process.env.STORAGE_MODE = 'mongodb';
  delete process.env.MONGO_URI;
  await assert.rejects(connectDB(), /MONGO_URI is required/);
  assert.equal(connectDB.usesMongoStorage(), true);
});

test('local files are available only when explicitly selected outside production', async () => {
  process.env.STORAGE_MODE = 'local';
  process.env.NODE_ENV = 'development';
  assert.equal(await connectDB(), false);
  assert.equal(connectDB.usesMongoStorage(), false);

  process.env.NODE_ENV = 'production';
  await assert.rejects(connectDB(), /only allowed outside production/);
});
