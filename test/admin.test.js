const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
delete process.env.TRUST_PROXY_HOPS;
process.env.ADMIN_USER_IDS = 'configured-owner';

const storage = require('../src/config/storage');
const sessions = require('../src/services/sessions');
const createApp = require('../src/app');

test('only the configured admin can view and update private dashboard data', async (t) => {
  const originals = {
    getUserId: sessions.getUserId,
    getProfile: storage.getProfile,
    getAdminOverview: storage.getAdminOverview,
    updateFeedbackStatus: storage.updateFeedbackStatus
  };
  sessions.getUserId = async (token) => ({
    'admin-session': 'configured-owner',
    'member-session': 'regular-member'
  })[token] || null;
  storage.getProfile = async (id) => ({
    id,
    profile: { displayName: '', bio: '' },
    friends: [],
    requests: []
  });
  storage.getAdminOverview = async () => ({
    registeredCount: 12,
    feedbackCount: 1,
    feedback: [{ id: 'report-1', summary: 'Sidebar issue', status: 'new' }]
  });
  storage.updateFeedbackStatus = async (id, status) => (
    id === 'report-1' ? { id, status } : null
  );
  t.after(() => {
    sessions.getUserId = originals.getUserId;
    storage.getProfile = originals.getProfile;
    storage.getAdminOverview = originals.getAdminOverview;
    storage.updateFeedbackStatus = originals.updateFeedbackStatus;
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
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const profileResponse = await fetch(`${baseUrl}/api/me`, {
    headers: { 'x-enginet-token': 'admin-session' }
  });
  assert.equal((await profileResponse.json()).isAdmin, true);

  const regularProfileResponse = await fetch(`${baseUrl}/api/me`, {
    headers: { 'x-enginet-token': 'member-session' }
  });
  assert.equal((await regularProfileResponse.json()).isAdmin, false);

  const unauthenticated = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(unauthenticated.status, 401);

  const denied = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { 'x-enginet-token': 'member-session' }
  });
  assert.equal(denied.status, 403);

  const overviewResponse = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { 'x-enginet-token': 'admin-session' }
  });
  assert.equal(overviewResponse.status, 200);
  assert.equal(overviewResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await overviewResponse.json(), {
    registeredCount: 12,
    feedbackCount: 1,
    feedback: [{ id: 'report-1', summary: 'Sidebar issue', status: 'new' }]
  });

  const updateResponse = await fetch(`${baseUrl}/api/admin/feedback/report-1`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      'x-enginet-token': 'admin-session'
    },
    body: JSON.stringify({ status: 'resolved' })
  });
  assert.equal(updateResponse.status, 200);
  assert.deepEqual(await updateResponse.json(), {
    feedback: { id: 'report-1', status: 'resolved' }
  });

  const invalidStatus = await fetch(`${baseUrl}/api/admin/feedback/report-1`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      'x-enginet-token': 'admin-session'
    },
    body: JSON.stringify({ status: 'public' })
  });
  assert.equal(invalidStatus.status, 400);
});
