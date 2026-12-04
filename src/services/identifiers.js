function normalizeCommunityId(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidCommunityId(value) {
  return value.length >= 3
    && value.length <= 24
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

module.exports = { isValidCommunityId, normalizeCommunityId };
