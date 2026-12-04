const crypto = require('crypto');
const storage = require('../config/storage');

const sessionLifetimeDays = 30;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createSession(userId, token) {
  const expiresAt = new Date(Date.now() + sessionLifetimeDays * 24 * 60 * 60 * 1000);
  return storage.createSession(hashToken(token), userId, expiresAt);
}

function getUserId(token) {
  if (typeof token !== 'string' || !token) return Promise.resolve(undefined);
  return storage.getSessionUserId(hashToken(token));
}

function removeSession(token) {
  if (typeof token !== 'string' || !token) return Promise.resolve();
  return storage.deleteSession(hashToken(token));
}

module.exports = { createSession, getUserId, removeSession };
