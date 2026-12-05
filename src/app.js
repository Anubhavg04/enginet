const path = require('path');
const express = require('express');
const authRoutes = require('./routes/auth');
const createAdminRouter = require('./routes/admin');
const createCommunitiesRouter = require('./routes/communities');
const createSocialRouter = require('./routes/social');
const storage = require('./config/storage');

function createApp(io, userSockets) {
  const app = express();
  const configuredProxyHops = process.env.TRUST_PROXY_HOPS;
  if (configuredProxyHops === undefined) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('TRUST_PROXY_HOPS is required in production so client IP rate limits can be applied safely.');
    }
  } else {
    if (!/^(0|[1-9]\d*)$/.test(configuredProxyHops)) {
      throw new Error('TRUST_PROXY_HOPS must be a non-negative integer matching the hosting provider proxy chain.');
    }
    const proxyHops = Number(configuredProxyHops);
    if (!Number.isSafeInteger(proxyHops)) {
      throw new Error('TRUST_PROXY_HOPS must be a safe non-negative integer.');
    }
    app.set('trust proxy', proxyHops);
  }
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  const clarityProjectId = process.env.CLARITY_PROJECT_ID || '';
  if (clarityProjectId && !/^[A-Za-z0-9]{1,64}$/.test(clarityProjectId)) {
    throw new Error('CLARITY_PROJECT_ID must contain only letters and numbers.');
  }
  app.get('/clarity-config.js', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.type('application/javascript').send(
      `window.ENGINET_CLARITY_PROJECT_ID = ${JSON.stringify(clarityProjectId || null)};`
    );
  });
  app.use(express.static(path.join(__dirname, '..', 'public'), {
    etag: true,
    maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
  }));

  app.get('/health', async (req, res, next) => {
    try {
      const storageMode = await storage.healthCheck();
      res.json({ status: 'ok', storage: storageMode });
    } catch (error) {
      next(error);
    }
  });
  app.use('/api', authRoutes);
  app.use('/api/admin', createAdminRouter());
  app.use('/api/communities', createCommunitiesRouter(io));
  app.use('/api', createSocialRouter(io, userSockets));

  app.use((error, req, res, next) => {
    if (!error.status || error.status >= 500) console.error('Request failed:', error);
    if (res.headersSent) return next(error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : 'An unexpected server error occurred.'
    });
  });

  return app;
}

module.exports = createApp;
