const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;

const storage = require('../src/config/storage');
const sessions = require('../src/services/sessions');
const createApp = require('../src/app');
const { submitFeedback } = require('../src/services/feedback');

test('validates, normalizes, and stores authenticated feedback with limited context', async (t) => {
  const originalCreateFeedback = storage.createFeedback;
  let savedFeedback;
  storage.createFeedback = async (feedback) => {
    savedFeedback = feedback;
  };
  t.after(() => {
    storage.createFeedback = originalCreateFeedback;
  });

  const result = await submitFeedback('member-123', {
    type: 'bug',
    summary: '  Friend list clips  ',
    details: '  The last friend is hidden at normal zoom.  ',
    currentView: '  Direct messages  ',
    viewport: '1365x768'
  });

  assert.equal(result.ok, true);
  assert.equal(savedFeedback.userId, 'member-123');
  assert.equal(savedFeedback.type, 'bug');
  assert.equal(savedFeedback.summary, 'Friend list clips');
  assert.equal(savedFeedback.details, 'The last friend is hidden at normal zoom.');
  assert.equal(savedFeedback.currentView, 'Direct messages');
  assert.equal(savedFeedback.viewport, '1365x768');
  assert.equal(savedFeedback.id, result.id);
  assert.equal(savedFeedback.createdAt, result.createdAt);
});

test('rejects invalid feedback fields before writing to storage', async () => {
  await assert.rejects(
    submitFeedback('member-123', {
      type: 'bug',
      summary: '  ',
      details: 'This is enough detail.'
    }),
    { status: 400, message: 'Summary must be at least 3 characters.' }
  );
  await assert.rejects(
    submitFeedback('member-123', {
      type: 'private-message',
      summary: 'Invalid type',
      details: 'This is enough detail.'
    }),
    { status: 400 }
  );
  await assert.rejects(
    submitFeedback('member-123', {
      type: 'idea',
      summary: 'Good idea',
      details: 'This is enough detail.',
      viewport: 'not-a-size'
    }),
    { status: 400, message: 'Viewport must use width x height format.' }
  );
});

test('POST /api/feedback requires a session and stores the authenticated report', async (t) => {
  const originalGetUserId = sessions.getUserId;
  const originalCreateFeedback = storage.createFeedback;
  let savedFeedback;
  sessions.getUserId = async (token) => (token === 'feedback-test-token' ? 'member-test' : null);
  storage.createFeedback = async (feedback) => {
    savedFeedback = feedback;
  };
  t.after(() => {
    sessions.getUserId = originalGetUserId;
    storage.createFeedback = originalCreateFeedback;
  });

  const app = createApp({ emit() {}, to() { return { emit() {} }; } }, new Map());
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const url = `http://127.0.0.1:${server.address().port}/api/feedback`;
  const body = {
    type: 'idea',
    summary: 'Add a dark theme',
    details: 'It would be useful to choose between themes.'
  };

  const unauthenticated = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(unauthenticated.status, 401);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-enginet-token': 'feedback-test-token'
    },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).ok, true);
  assert.equal(savedFeedback.userId, 'member-test');
  assert.equal(savedFeedback.summary, body.summary);
});
