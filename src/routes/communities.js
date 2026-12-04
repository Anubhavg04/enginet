const express = require('express');
const communitiesService = require('../services/communities');
const messagesService = require('../services/messages');
const tasksService = require('../services/tasks');
const journeysService = require('../services/journeys');
const sessions = require('../services/sessions');

function getToken(req) {
  return (req.body && req.body.token) || req.query.token || req.get('x-enginet-token');
}

async function requireUser(req, res) {
  const userId = await sessions.getUserId(getToken(req));
  if (!userId) res.status(401).json({ error: 'Please log in to use community tools.' });
  return userId;
}

module.exports = function createCommunitiesRouter(io) {
  const router = express.Router();

  router.get('/', async (req, res, next) => {
    try {
      res.json(await communitiesService.listCommunities());
    } catch (error) {
      next(error);
    }
  });

  router.get('/:name/messages', async (req, res, next) => {
    try {
      const name = req.params.name;
      if (!await communitiesService.communityExists(name)) {
        return res.status(404).json({ error: 'Community not found.' });
      }
      res.set('Cache-Control', 'public, max-age=10');
      res.json(await messagesService.getCommunityHistory(name, 20));
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      if (!await sessions.getUserId(getToken(req))) {
        return res.status(401).json({ error: 'Please log in to create a community.' });
      }
      const result = await communitiesService.createCommunity((req.body || {}).name);
      io.emit('community:new', result.name);
      res.status(201).json(result.communities);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:name/tasks', async (req, res, next) => {
    try {
      if (!await requireUser(req, res)) return;
      res.json(await tasksService.listCommunityTasks(req.params.name));
    } catch (error) {
      next(error);
    }
  });

  router.post('/:name/tasks', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const task = await tasksService.createCommunityTask(req.params.name, userId, req.body || {});
      io.to(`community:${req.params.name}`).emit('community:task:new', task);
      res.status(201).json(task);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:name/tasks/:taskId', async (req, res, next) => {
    try {
      if (!await requireUser(req, res)) return;
      const task = await tasksService.updateTaskStatus(
        req.params.name,
        req.params.taskId,
        (req.body || {}).status
      );
      io.to(`community:${req.params.name}`).emit('community:task:updated', task);
      res.json(task);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:name/journeys', async (req, res, next) => {
    try {
      if (!await requireUser(req, res)) return;
      res.json(await journeysService.listBuildJourneys(req.params.name));
    } catch (error) {
      next(error);
    }
  });

  router.post('/:name/journeys', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const journey = await journeysService.createBuildJourney(
        req.params.name,
        userId,
        req.body || {}
      );
      io.to(`community:${req.params.name}`).emit('community:journey:changed', {
        community: req.params.name
      });
      res.status(201).json(journey);
    } catch (error) {
      next(error);
    }
  });

  router.post('/:name/journeys/:journeyId/join', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const journey = await journeysService.joinBuildJourney(
        req.params.name,
        req.params.journeyId,
        userId
      );
      io.to(`community:${req.params.name}`).emit('community:journey:changed', {
        community: req.params.name
      });
      res.json(journey);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:name/journeys/:journeyId/milestones/:milestoneId', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const journey = await journeysService.completeMilestone(
        req.params.name,
        req.params.journeyId,
        req.params.milestoneId,
        userId
      );
      io.to(`community:${req.params.name}`).emit('community:journey:changed', {
        community: req.params.name
      });
      res.json(journey);
    } catch (error) {
      next(error);
    }
  });

  router.post('/:name/journeys/:journeyId/updates', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const journey = await journeysService.addUpdate(
        req.params.name,
        req.params.journeyId,
        userId,
        req.body || {}
      );
      io.to(`community:${req.params.name}`).emit('community:journey:changed', {
        community: req.params.name
      });
      res.status(201).json(journey);
    } catch (error) {
      next(error);
    }
  });

  router.post('/:name/journeys/:journeyId/complete', async (req, res, next) => {
    try {
      const userId = await requireUser(req, res);
      if (!userId) return;
      const journey = await journeysService.completeBuildJourney(
        req.params.name,
        req.params.journeyId,
        userId
      );
      io.to(`community:${req.params.name}`).emit('community:journey:changed', {
        community: req.params.name
      });
      res.json(journey);
    } catch (error) {
      next(error);
    }
  });

  return router;
};
