const path = require('path');
const express = require('express');
const config = require('../config');
const security = require('../middleware/security');
const { state } = require('../services/store');
const { createNewsRouter } = require('./news');

function createApp(getLastSaveAt) {
  const app = express();
  if (config.pilot) app.set('trust proxy', 'loopback');
  app.use(security.securityHeaders);
  app.use('/api/news', createNewsRouter());
  app.use(express.json({ limit: '256kb' }));
  app.get('/classic', (_req, res) => res.sendFile(path.join(__dirname, '../../client/index.html')));
  app.get('/news', (_req, res) => res.sendFile(path.join(__dirname, '../../dist/news.html')));
  app.use(express.static(path.join(__dirname, '../../dist')));
  app.use(express.static(path.join(__dirname, '../../client')));

  // Apply rate limiting to all /api/* routes (60 req/min per IP per endpoint)
  app.use('/api', security.apiRateLimit);

  app.get('/api/health', (_req, res) => {
    const now = Date.now();
    const lastSaveAt = getLastSaveAt();
    const ok =
      !config.pilot || (lastSaveAt > 0 && now - lastSaveAt < Math.max(20000, config.snapshotSaveMs * 4));
    res.status(ok ? 200 : 503).json({
      ok,
      now,
      inviteOnly: config.pilot,
      subscriberUrl: config.subscriberUrl,
      ...(config.pilot && { capacity: config.maxPlayers, online: state.activeConnections.size, lastSaveAt }),
    });
  });

  app.use('/api', require('./accounts'));
  app.use('/api', require('./social'));
  app.use('/api', require('./flight'));
  app.use('/api', require('./economy'));
  app.use('/api', require('./missions'));
  return app;
}
module.exports = { createApp };
