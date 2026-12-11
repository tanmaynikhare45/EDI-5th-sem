const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
process.env.STORAGE_MODE = 'local';
const app = require('../src/app');

const TEST_USER_ID = '3eee103d-6fab-487f-ab9d-157d6fe6d4ac';
const token = jwt.sign(
  { id: TEST_USER_ID },
  process.env.JWT_SECRET || 'ayuraksha_dev_jwt_secret',
  { expiresIn: '5m' }
);

let server;
let baseUrl;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

test('X-ray prediction requires a valid JWT before upload processing', async () => {
  const response = await fetch(`${baseUrl}/api/xray-research/predict`, { method: 'POST' });
  assert.equal(response.status, 401);
});

test('X-ray prediction rejects unsupported image types for an authenticated user', async () => {
  const body = new FormData();
  body.append('xray', new Blob(['not an image'], { type: 'text/plain' }), 'notes.txt');
  const response = await fetch(`${baseUrl}/api/xray-research/predict`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /Unsupported file type/i);
});

test('X-ray prediction enforces the 10 MB upload limit', async () => {
  const body = new FormData();
  body.append('xray', new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)], { type: 'image/png' }), 'large.png');
  const response = await fetch(`${baseUrl}/api/xray-research/predict`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /10 MB/i);
});

test('X-ray service status remains protected and reports service downtime cleanly', async () => {
  const response = await fetch(`${baseUrl}/api/xray-research/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.success, true);
  assert.equal(typeof payload.serviceAvailable, 'boolean');
  assert.equal(payload.modelName, 'densenet121-res224-all');
});
