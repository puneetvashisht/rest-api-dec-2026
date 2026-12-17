const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { ApiKeyStore } = require('./services/apiKeyStore');
const {
  createApiKeyAuthMiddleware,
  requireScope,
  requireAdminBootstrap
} = require('./middlewares/apiKeyAuth');

function createApp({ adminBootstrapSecret = env.adminBootstrapSecret } = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  const apiKeyStore = new ApiKeyStore();
  const apiKeyAuth = createApiKeyAuthMiddleware(apiKeyStore);
  const adminGuard = requireAdminBootstrap(adminBootstrapSecret);

  const orders = [
    { id: 123, customerName: 'Aarav Mehta', status: 'CONFIRMED', totalAmount: 240 },
    { id: 124, customerName: 'Priya Nair', status: 'PENDING', totalAmount: 85 }
  ];
  let nextOrderId = 125;

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'api-key-auth-orders' } });
  });

  // Key Management Endpoints (Admin)
  app.get('/api/v1/admin/api-keys', adminGuard, (req, res) => {
    res.json({ status: 'success', data: apiKeyStore.listPublicMetadata() });
  });

  app.post('/api/v1/admin/api-keys', adminGuard, (req, res) => {
    const { clientName, scopes, rateLimitPerMin } = req.body || {};
    if (!clientName) {
      return res.status(400).json({ status: 'error', error: { message: 'clientName is required' } });
    }
    const created = apiKeyStore.createKey({ clientName, scopes, rateLimitPerMin });
    return res.status(201).json({
      status: 'success',
      warning: 'Store plaintextKey securely now; it will never be shown again.',
      data: created
    });
  });

  app.post('/api/v1/admin/api-keys/:keyId/rotate', adminGuard, (req, res) => {
    const rotated = apiKeyStore.rotateKey(req.params.keyId);
    if (!rotated) {
      return res.status(404).json({ status: 'error', error: { message: 'API key not found' } });
    }
    return res.status(200).json({ status: 'success', data: rotated });
  });

  app.delete('/api/v1/admin/api-keys/:keyId', adminGuard, (req, res) => {
    const revoked = apiKeyStore.revokeKey(req.params.keyId);
    if (!revoked) {
      return res.status(404).json({ status: 'error', error: { message: 'API key not found' } });
    }
    return res.sendStatus(204);
  });

  // Business Endpoints protected by X-API-Key + Scopes
  app.get('/api/v1/orders', apiKeyAuth, requireScope('orders:read'), (req, res) => {
    res.json({
      status: 'success',
      authenticatedClient: req.client.clientName,
      data: orders
    });
  });

  app.post('/api/v1/orders', apiKeyAuth, requireScope('orders:write'), (req, res) => {
    const { customerName, totalAmount } = req.body || {};
    if (!customerName || typeof totalAmount !== 'number') {
      return res.status(400).json({ status: 'error', error: { message: 'customerName and totalAmount required' } });
    }
    const order = { id: nextOrderId++, customerName, status: 'PENDING', totalAmount };
    orders.push(order);
    return res.status(201).json({ status: 'success', data: order });
  });

  return app;
}

module.exports = { createApp };
