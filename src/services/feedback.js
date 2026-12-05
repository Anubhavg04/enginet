const crypto = require('crypto');
const storage = require('../config/storage');
const createError = require('./errors');

const feedbackTypes = new Set(['bug', 'idea', 'other']);

function requiredText(value, label, minLength, maxLength) {
  if (typeof value !== 'string') throw createError(400, `${label} must be text.`);
  const normalized = value.trim();
  if (normalized.length < minLength) {
    throw createError(400, `${label} must be at least ${minLength} characters.`);
  }
  if (normalized.length > maxLength) {
    throw createError(400, `${label} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

function optionalText(value, label, maxLength) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw createError(400, `${label} must be text.`);
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw createError(400, `${label} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

async function submitFeedback(userId, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createError(400, 'Feedback must be an object.');
  }
  if (!feedbackTypes.has(input.type)) {
    throw createError(400, 'Choose bug report, idea, or other feedback.');
  }

  const viewport = optionalText(input.viewport, 'Viewport', 11);
  if (viewport && !/^\d{2,5}x\d{2,5}$/.test(viewport)) {
    throw createError(400, 'Viewport must use width x height format.');
  }

  const feedback = {
    id: crypto.randomUUID(),
    userId,
    type: input.type,
    summary: requiredText(input.summary, 'Summary', 3, 100),
    details: requiredText(input.details, 'Details', 10, 1200),
    currentView: optionalText(input.currentView, 'Current view', 60),
    viewport,
    status: 'new',
    createdAt: Date.now()
  };
  await storage.createFeedback(feedback);
  return { ok: true, id: feedback.id, createdAt: feedback.createdAt };
}

module.exports = { submitFeedback };
