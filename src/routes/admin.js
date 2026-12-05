const express = require('express');
const adminConfig = require('../config/admin');
const adminService = require('../services/admin');
const sessions = require('../services/sessions');
const createError = require('../services/errors');

function getToken(req) {
  return req.get('x-enginet-token');
}

async function requireAdmin(req, res) {
  const userId = await sessions.getUserId(getToken(req));
  if (!userId) {
    res.status(401).json({ error: 'Please log in again.' });
    return null;
  }
  if (!adminConfig.isAdmin(userId)) {
    res.status(403).json({ error: 'Admin access is required.' });
    return null;
  }
  return userId;
}

function queryInteger(value, fallback, field, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw createError(400, `${field} must be a whole number.`);
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0 || number > max) {
    throw createError(400, `${field} is outside the allowed range.`);
  }
  return number;
}

module.exports = function createAdminRouter() {
  const router = express.Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/overview', async (req, res, next) => {
    try {
      if (!await requireAdmin(req, res)) return;
      const limit = queryInteger(req.query.limit, 25, 'Limit', 50);
      if (limit < 1) throw createError(400, 'Limit must be at least 1.');
      const offset = queryInteger(req.query.offset, 0, 'Offset', 100000);
      res.json(await adminService.getOverview(limit, offset));
    } catch (error) {
      next(error);
    }
  });

  router.patch('/feedback/:id', async (req, res, next) => {
    try {
      if (!await requireAdmin(req, res)) return;
      const feedback = await adminService.updateFeedbackStatus(
        req.params.id,
        req.body && req.body.status
      );
      res.json({ feedback });
    } catch (error) {
      next(error);
    }
  });

  return router;
};
