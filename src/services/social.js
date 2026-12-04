const storage = require('../config/storage');
const createError = require('./errors');
const { normalizeCommunityId } = require('./identifiers');

async function getProfile(userId) {
  const profile = await storage.getProfile(userId);
  if (!profile) throw createError(404, 'Account not found.');
  return profile;
}

async function getPublicProfile(userId) {
  const profile = await storage.getPublicProfile(normalizeCommunityId(userId));
  if (!profile) throw createError(404, 'User not found.');
  return profile;
}

async function updateProfile(userId, profile = {}) {
  const nextProfile = {
    displayName: (typeof profile.displayName === 'string' ? profile.displayName : '').trim().slice(0, 40),
    bio: (typeof profile.bio === 'string' ? profile.bio : '').trim().slice(0, 240)
  };
  const updated = await storage.updateProfile(userId, nextProfile);
  if (!updated) throw createError(404, 'Account not found.');
  return updated;
}

async function sendFriendRequest(fromId, requestedToId) {
  const toId = normalizeCommunityId(requestedToId);
  if (toId === fromId) throw createError(400, 'You cannot add yourself.');
  return storage.sendFriendRequest(fromId, toId);
}

async function respondToFriendRequest(userId, fromId, accept) {
  return storage.respondToFriendRequest(userId, normalizeCommunityId(fromId), accept);
}

async function assertFriends(firstId, secondId) {
  if (!await storage.areUserFriends(firstId, normalizeCommunityId(secondId))) {
    throw createError(403, 'Direct messages are available between friends.');
  }
}

function areFriends(firstId, secondId) {
  return storage.areUserFriends(firstId, normalizeCommunityId(secondId));
}

module.exports = {
  areFriends,
  assertFriends,
  getProfile,
  getPublicProfile,
  respondToFriendRequest,
  sendFriendRequest,
  updateProfile
};
