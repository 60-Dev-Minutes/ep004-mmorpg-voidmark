const express = require('express');
const { rateLimit } = require('../middleware/security');
const config = require('../config');
const db = require('../services/dbService');
const news = require('../services/newsService');

function createNewsRouter() {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const limit = rateLimit({ maxRequests: 5 });
  const json = express.json({ limit: '2kb' });
  const unavailable = (res) => res.status(503).json({ error: 'Project news is temporarily unavailable.' });

  function handle(validate, write) {
    return async (req, res) => {
      if (config.pilot && req.headers.origin && req.headers.origin !== config.origin) {
        return res.status(403).json({ error: 'Invalid origin.' });
      }
      if (!req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' });
      const value = validate(req.body);
      if (!value) return res.status(400).json({ error: 'Invalid subscription request.' });
      if (!db.isEnabled()) return unavailable(res);
      try {
        await write(value);
        return res.json({ ok: true });
      } catch {
        return unavailable(res);
      }
    };
  }

  router.post(
    '/subscribe',
    limit,
    json,
    handle((body) => body?.consent === true && news.normalizeEmail(body.email), news.subscribe),
  );
  router.post(
    '/unsubscribe',
    limit,
    json,
    handle(
      (body) => typeof body?.token === 'string' && /^[a-f0-9]{64}$/.test(body.token) && body.token,
      news.unsubscribe,
    ),
  );
  router.use((err, _req, res, _next) => {
    res.status(err.status === 413 ? 413 : 400).json({ error: 'Invalid subscription request.' });
  });
  return router;
}

module.exports = { createNewsRouter };
