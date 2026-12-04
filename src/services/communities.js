const storage = require('../config/storage');
const createError = require('./errors');

async function listCommunities() {
  return storage.listCommunities();
}

async function createCommunity(name) {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) throw createError(400, 'Community name is required.');
  if (trimmedName.length > 40) throw createError(400, 'Community names must be 40 characters or fewer.');

  await storage.createCommunity(trimmedName);
  return { name: trimmedName, communities: await storage.listCommunities() };
}

async function communityExists(name) {
  return storage.communityExists(name);
}

module.exports = { communityExists, createCommunity, listCommunities };
