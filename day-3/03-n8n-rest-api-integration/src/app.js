const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const env = require('./config/env');

function createApp({
  demoApiKey = env.demoApiKey,
  oauthClientId = env.oauthClientId,
  oauthClientSecret = env.oauthClientSecret,
  oauthJwtSecret = env.oauthJwtSecret
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const orders = [
    { id: 123, customerName: 'Aarav Mehta', status: 'CONFIRMED', totalAmount: 240 },
    { id: 124, customerName: 'Priya Nair', status: 'PENDING', totalAmount: 85 }
  ];
  let nextId = 125;

  // OAuth 2.0 Client Credentials token endpoint for n8n OAuth demos
  app.post('/oauth/token', (req, res) => {
    const { grant_type: grantType, client_id: clientId, client_secret: clientSecret } = req.body || {};
    if (grantType !== 'client_credentials' || clientId !== oauthClientId || clientSecret !== oauthClientSecret) {
      return res.status(401).json({ error: 'invalid_client', error_description: 'Invalid OAuth client credentials' });
    }

    const accessToken = jwt.sign(
      { sub: `client:${clientId}`, scope: 'orders:read orders:write' },
      oauthJwtSecret,
      { expiresIn: '15m', issuer: 'nice-day3-orders-api', jwtid: crypto.randomUUID() }
    );

    return res.json({
      token_type: 'Bearer',
      expires_in: 900,
      scope: 'orders:read orders:write',
      access_token: accessToken
    });
  });

  // Accepts EITHER X-API-Key OR OAuth Bearer JWT (bridging Day 2 into n8n)
  function authenticate(req, res, next) {
    const apiKey = req.get('X-API-Key');
    if (apiKey) {
      const a = Buffer.from(apiKey);
      const b = Buffer.from(demoApiKey);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        req.auth = { mode: 'api_key', subject: 'n8n-api-key-client' };
        return next();
      }
      return res.status(403).json({ status: 'error', error: { code: 'INVALID_API_KEY', message: 'Invalid X-API-Key' } });
    }

    const auth = req.get('Authorization') || '';
    const [scheme, token] = auth.split(' ');
    if (scheme === 'Bearer' && token) {
      return jwt.verify(token, oauthJwtSecret, { issuer: 'nice-day3-orders-api' }, (err, claims) => {
        if (err) {
          return res.status(401).json({ status: 'error', error: { code: 'INVALID_TOKEN', message: err.message } });
        }
        req.auth = { mode: 'oauth2', subject: claims.sub, scope: claims.scope };
        return next();
      });
    }

    return res.status(401).json({
      status: 'error',
      error: { code: 'UNAUTHENTICATED', message: 'Provide X-API-Key or Authorization: Bearer <token>' }
    });
  }

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'n8n-rest-api-target' } });
  });

  app.get('/api/v1/orders', authenticate, (req, res) => {
    const statusFilter = req.query.status;
    const filtered = statusFilter
      ? orders.filter((o) => o.status.toUpperCase() === String(statusFilter).toUpperCase())
      : orders;
    res.json({ status: 'success', authMode: req.auth.mode, data: filtered });
  });

  app.get('/api/v1/orders/:id', authenticate, (req, res) => {
    const order = orders.find((o) => o.id === Number(req.params.id));
    if (!order) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: `Order ${req.params.id} not found` } });
    }
    return res.json({ status: 'success', data: order });
  });

  app.post('/api/v1/orders', authenticate, (req, res) => {
    const { customerName, totalAmount, status = 'PENDING' } = req.body || {};
    if (!customerName || typeof totalAmount !== 'number') {
      return res.status(400).json({
        status: 'error',
        error: { code: 'BAD_REQUEST', message: 'customerName (string) and totalAmount (number) are required' }
      });
    }
    const created = { id: nextId++, customerName, status, totalAmount };
    orders.push(created);
    return res.status(201).json({ status: 'success', data: created });
  });

  app.put('/api/v1/orders/:id', authenticate, (req, res) => {
    const idx = orders.findIndex((o) => o.id === Number(req.params.id));
    if (idx === -1) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: `Order ${req.params.id} not found` } });
    }
    const { customerName, status, totalAmount } = req.body || {};
    if (!customerName || !status || typeof totalAmount !== 'number') {
      return res.status(400).json({
        status: 'error',
        error: { code: 'BAD_REQUEST', message: 'PUT requires customerName, status, and totalAmount' }
      });
    }
    orders[idx] = { id: orders[idx].id, customerName, status, totalAmount };
    return res.status(200).json({ status: 'success', data: orders[idx] });
  });

  app.delete('/api/v1/orders/:id', authenticate, (req, res) => {
    const idx = orders.findIndex((o) => o.id === Number(req.params.id));
    if (idx === -1) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: `Order ${req.params.id} not found` } });
    }
    orders.splice(idx, 1);
    return res.sendStatus(204);
  });

  return app;
}

module.exports = { createApp };
