const storage = require('../config/storage');
const { normalizeCommunityId } = require('./identifiers');

function getCommunityHistory(community, limit = 200) {
  return storage.getCommunityHistory(community, limit);
}

function saveCommunityMessage(community, message) {
  return storage.saveCommunityMessage(community, message);
}

function getDirectHistory(firstId, secondId) {
  return storage.getDirectHistory(firstId, normalizeCommunityId(secondId));
}

function saveDirectMessage(firstId, secondId, message) {
  return storage.saveDirectMessage(firstId, normalizeCommunityId(secondId), message);
}

module.exports = {
  getCommunityHistory,
  getDirectHistory,
  saveCommunityMessage,
  saveDirectMessage
};
