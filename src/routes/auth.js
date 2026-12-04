const express = require('express');
const { rateLimit } = require('express-rate-limit');
const authService = require('../services/auth');
const sessions = require('../services/sessions');

const router = express.Router();
const signUpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many account creation attempts from this network. Please try again in an hour.' }
});
const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many unsuccessful sign-in attempts. Please wait 15 minutes before trying again.' }
});

router.get('/suggest-id', async (req, res, next) => {
  try {
    res.json({ id: await authService.suggestId() });
  } catch (error) {
    next(error);
  }
});

router.post('/signup', signUpLimiter, async (req, res, next) => {
  try {
    const body = req.body || {};
    const id = body.id;
    const password = typeof body.password === 'string' ? body.password : '';
    res.status(201).json(await authService.signUp(id, password));
  } catch (error) {
    next(error);
  }
});

router.post('/login', signInLimiter, async (req, res, next) => {
  try {
    const body = req.body || {};
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    res.json(await authService.signIn(id, password));
  } catch (error) {
    next(error);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const token = (req.body && req.body.token) || req.get('x-enginet-token');
    await sessions.removeSession(token);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
