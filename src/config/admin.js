function isAdmin(userId) {
  if (typeof userId !== 'string') return false;
  const allowedIds = (process.env.ADMIN_USER_IDS || '')
    .split(',')
    .map((id) => id.trim().toLocaleLowerCase())
    .filter(Boolean);
  return allowedIds.includes(userId.trim().toLocaleLowerCase());
}

module.exports = { isAdmin };
