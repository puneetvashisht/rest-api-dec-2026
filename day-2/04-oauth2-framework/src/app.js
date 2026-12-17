const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { createAuthorizationServer } = require('./auth-server/oauthServer');
const { createResourceAuth } = require('./resource-server/scopeMiddleware');

function createApp({
  issuer = env.oauthIssuer,
  signingSecret = env.oauthSigningSecret
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // Role 3: Authorization Server
  app.use('/oauth', createAuthorizationServer({ issuer, signingSecret }));

  // Role 2: Client Application Callback (receives ?code=...&state=...)
  app.get('/client/callback', (req, res) => {
    res.json({
      message: 'Client received Authorization Code callback. Exchange this code via POST /oauth/token with your PKCE code_verifier.',
      code: req.query.code,
      state: req.query.state
    });
  });

  // Role 4: Resource Server (/api/v1/orders protected by Bearer token + scopes)
  const { authenticateToken, requireScopes } = createResourceAuth({ issuer, signingSecret });
  const orders = [
    { id: 123, customerName: 'Aarav Mehta', status: 'CONFIRMED', totalAmount: 240 }
  ];
  let nextId = 124;

  app.get('/api/v1/orders', authenticateToken, requireScopes('orders:read'), (req, res) => {
    res.json({
      status: 'success',
      oauthContext: req.oauth,
      data: orders
    });
  });

  app.post('/api/v1/orders', authenticateToken, requireScopes('orders:write'), (req, res) => {
    const order = {
      id: nextId++,
      customerName: req.body.customerName || 'OAuth Customer',
      status: 'PENDING',
      totalAmount: Number(req.body.totalAmount) || 100
    };
    orders.push(order);
    res.status(201).json({ status: 'success', data: order });
  });

  return app;
}

module.exports = { createApp };
