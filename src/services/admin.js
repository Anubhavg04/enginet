const storage = require('../config/storage');
const createError = require('./errors');

const feedbackStatuses = new Set(['new', 'in_progress', 'resolved']);

async function getOverview(limit, offset) {
  return storage.getAdminOverview(limit, offset);
}

async function updateFeedbackStatus(feedbackId, status) {
  if (!feedbackStatuses.has(status)) {
    throw createError(400, 'Choose new, in progress, or resolved.');
  }
  const feedback = await storage.updateFeedbackStatus(feedbackId, status);
  if (!feedback) throw createError(404, 'Feedback report not found.');
  return feedback;
}

module.exports = { getOverview, updateFeedbackStatus };
