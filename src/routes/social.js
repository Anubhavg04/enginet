const express = require('express');
const messagesService = require('../services/messages');
const sessions = require('../services/sessions');
const socialService = require('../services/social');
const growthService = require('../services/growth');
const feedbackService = require('../services/feedback');
const adminConfig = require('../config/admin');
const { normalizeCommunityId } = require('../services/identifiers');
const { rateLimit } = require('express-rate-limit');

const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'You have sent several feedback reports recently. Please try again later.' }
});

function getToken(req) {
  return (req.body && req.body.token) || req.query.token || req.get('x-enginet-token');
}

async function requireUser(req, res) {
  const userId = await sessions.getUserId(getToken(req));
  if (!userId) res.status(401).json({ error: 'Please log in again.' });
  return userId;
}

module.exports = function createSocialRouter(io, userSockets) {
  const router = express.Router();

  router.get('/me', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const profile = await socialService.getProfile(userId);
      res.json(Object.assign(profile, { isAdmin: adminConfig.isAdmin(userId) }));
    } catch (error) {
      next(error);
    }
  });

  router.get('/users/:id', async (req, res, next) => {
    try {
      if (!await requireUser(req, res)) return;
      res.json(await socialService.getPublicProfile(req.params.id));
    } catch (error) {
      next(error);
    }
  });

  router.post('/profile', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      res.json({ ok: true, profile: await socialService.updateProfile(userId, (req.body || {}).profile) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/growth', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      res.json(await growthService.getCareerProfile(userId));
    } catch (error) {
      next(error);
    }
  });

  router.put('/growth', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      res.json(await growthService.saveCareerProfile(userId, req.body));
    } catch (error) {
      next(error);
    }
  });

  router.post('/feedback', feedbackLimiter, async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      res.status(201).json(await feedbackService.submitFeedback(userId, req.body));
    } catch (error) {
      next(error);
    }
  });

  router.post('/friend-request', async (req, res, next) => {
    try {
      const fromId = await requireUser(req, res);
      if (!fromId) return;
      const result = await socialService.sendFriendRequest(fromId, (req.body || {}).to);
      (userSockets.get(result.to) || new Set()).forEach((socketId) => {
        io.to(socketId).emit('friend:request', { from: result.from });
      });
      res.status(201).json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  router.post('/friend-respond', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const request = req.body || {};
      const result = await socialService.respondToFriendRequest(userId, request.from, request.accept === true);
      (userSockets.get(result.from) || new Set()).forEach((socketId) => {
        io.to(socketId).emit('friend:responded', { from: result.to, accept: result.accept });
      });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  router.get('/direct-messages/:id', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const friendId = normalizeCommunityId(req.params.id);
      await socialService.assertFriends(userId, friendId);
      res.json(await messagesService.getDirectHistory(userId, friendId));
    } catch (error) {
      next(error);
    }
  });

  return router;
};
