const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const storage = require('../config/storage');
const sessions = require('./sessions');
const createError = require('./errors');
const { isValidCommunityId, normalizeCommunityId } = require('./identifiers');

const adjectives = ['swift', 'silent', 'bright', 'cosmic', 'clever', 'quiet', 'bold', 'lucky', 'wild', 'calm', 'sharp', 'hidden'];
const animals = ['falcon', 'otter', 'panther', 'sparrow', 'tiger', 'fox', 'whale', 'wolf', 'hawk', 'lynx', 'raven', 'orca'];
const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/;

async function generateId() {
  let id;
  do {
    const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
    const animal = animals[Math.floor(Math.random() * animals.length)];
    const number = Math.floor(1000 + Math.random() * 9000);
    id = `${adjective}-${animal}-${number}`;
  } while (await storage.userExists(id));
  return id;
}

async function createToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await sessions.createSession(userId, token);
  return { id: userId, token };
}

async function suggestId() {
  return generateId();
}

async function signUp(requestedId, password) {
  if (!passwordPattern.test(password) || Buffer.byteLength(password, 'utf8') > 72) {
    throw createError(400, 'Password must be at least 6 characters, no more than 72 UTF-8 bytes, and include a letter, a number, and a special character.');
  }

  const normalizedId = normalizeCommunityId(requestedId);
  const hasRequestedId = requestedId !== undefined && requestedId !== '';
  if (hasRequestedId && (typeof requestedId !== 'string' || !isValidCommunityId(normalizedId))) {
    throw createError(400, 'Community IDs must be 3-24 letters or numbers, with single hyphens between groups.');
  }
  const id = normalizedId || await generateId();
  const user = {
    passwordHash: await bcrypt.hash(password, 10),
    createdAt: Date.now(),
    profile: { displayName: '', bio: '' },
    friends: [],
    requests: []
  };
  await storage.createUser(id, user);
  return createToken(id);
}

async function signIn(id, password) {
  const normalizedId = normalizeCommunityId(id);
  const user = await storage.getAuthUser(normalizedId);
  if (!user) throw createError(401, 'That ID does not exist. Check for typos or extra spaces.');
  if (!await bcrypt.compare(password, user.passwordHash)) throw createError(401, 'Wrong password.');
  return createToken(user.id || normalizedId);
}

module.exports = { signIn, signUp, suggestId };
