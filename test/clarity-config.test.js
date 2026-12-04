const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

process.env.NODE_ENV = 'test';
delete process.env.TRUST_PROXY_HOPS;

const createApp = require('../src/app');

async function listen(app) {
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    server,
    url: `http://127.0.0.1:${server.address().port}`
  };
}

test('serves the optional Clarity project ID without caching it', async (t) => {
  process.env.CLARITY_PROJECT_ID = 'project123';
  const app = createApp({ emit() {}, to() { return { emit() {} }; } }, new Map());
  const { server, url } = await listen(app);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const response = await fetch(`${url}/clarity-config.js`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(await response.text(), 'window.ENGINET_CLARITY_PROJECT_ID = "project123";');
});

test('disables Clarity when no project ID is configured', async (t) => {
  delete process.env.CLARITY_PROJECT_ID;
  const app = createApp({ emit() {}, to() { return { emit() {} }; } }, new Map());
  const { server, url } = await listen(app);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const response = await fetch(`${url}/clarity-config.js`);
  assert.equal(await response.text(), 'window.ENGINET_CLARITY_PROJECT_ID = null;');
});

test('rejects a malformed Clarity project ID', () => {
  process.env.CLARITY_PROJECT_ID = 'project-id;alert(1)';
  assert.throws(
    () => createApp({ emit() {}, to() { return { emit() {} }; } }, new Map()),
    /CLARITY_PROJECT_ID must contain only letters and numbers/
  );
  delete process.env.CLARITY_PROJECT_ID;
});

test('loads Clarity automatically with analytics storage denied', () => {
  const scriptSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'clarity.js'), 'utf8');
  const calls = [];
  const appendedScripts = [];
  const context = {
    window: {
      ENGINET_CLARITY_PROJECT_ID: 'project123',
      clarity: (...args) => calls.push(args)
    },
    document: {
      createElement: () => ({}),
      head: { append: (script) => appendedScripts.push(script) }
    },
    console
  };

  vm.runInNewContext(scriptSource, context);

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'consentv2');
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])), {
    ad_Storage: 'denied',
    analytics_Storage: 'denied'
  });
  assert.equal(appendedScripts.length, 1);
  assert.equal(appendedScripts[0].src, 'https://www.clarity.ms/tag/project123');
});
