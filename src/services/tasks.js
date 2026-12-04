const crypto = require('crypto');
const storage = require('../config/storage');
const createError = require('./errors');

const taskStatuses = new Set(['todo', 'in_progress', 'done']);

async function listCommunityTasks(community) {
  if (!await storage.communityExists(community)) throw createError(404, 'Community not found.');
  return storage.listCommunityTasks(community);
}

async function createCommunityTask(community, createdBy, input = {}) {
  if (!await storage.communityExists(community)) throw createError(404, 'Community not found.');
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const dueDate = typeof input.dueDate === 'string' && input.dueDate ? input.dueDate : null;

  if (!title) throw createError(400, 'A task title is required.');
  if (title.length > 100) throw createError(400, 'Task titles must be 100 characters or fewer.');
  if (description.length > 1000) throw createError(400, 'Task descriptions must be 1000 characters or fewer.');
  if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)
      || !Number.isFinite(Date.parse(`${dueDate}T00:00:00Z`))
      || new Date(`${dueDate}T00:00:00Z`).toISOString().slice(0, 10) !== dueDate)) {
    throw createError(400, 'Enter a valid due date.');
  }

  const now = Date.now();
  return storage.createCommunityTask({
    id: crypto.randomUUID(),
    community,
    title,
    description,
    status: 'todo',
    dueDate,
    createdBy,
    createdAt: now,
    updatedAt: now
  });
}

async function updateTaskStatus(community, taskId, status) {
  if (!await storage.communityExists(community)) throw createError(404, 'Community not found.');
  if (!taskStatuses.has(status)) throw createError(400, 'Choose a valid task status.');
  return storage.updateCommunityTaskStatus(community, taskId, status, Date.now());
}

module.exports = { createCommunityTask, listCommunityTasks, updateTaskStatus };
