const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
delete process.env.TRUST_PROXY_HOPS;

const storage = require('../src/config/storage');
const createApp = require('../src/app');

test('limits account creation and unsuccessful sign-in attempts by client IP', async (t) => {
  await storage.initializeStorage();
  const app = createApp({ emit() {}, to() { return { emit() {} }; } }, new Map());
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body) {
    return fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal((await post('/api/signup', { id: 'rate-test', password: 'weak' })).status, 400);
  }
  assert.equal((await post('/api/signup', { id: 'rate-test', password: 'weak' })).status, 429);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal((await post('/api/login', { id: 'missing-rate-test', password: 'Wrong@123' })).status, 401);
  }
  assert.equal((await post('/api/login', { id: 'missing-rate-test', password: 'Wrong@123' })).status, 429);
});
