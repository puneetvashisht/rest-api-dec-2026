const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { AuthService } = require('./services/authService');
const { createVerifyJwtMiddleware, requireRole } = require('./middlewares/jwtAuth');

function setRefreshCookie(res, refreshToken, maxAgeMs, isProd) {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProd, // Set true in HTTPS production (Slide 24)
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: maxAgeMs
  });
}

function createApp({
  jwtAccessSecret = env.jwtAccessSecret,
  jwtIssuer = env.jwtIssuer,
  jwtAccessExpiresIn = env.jwtAccessExpiresIn,
  refreshTtlMs = env.refreshTtlMs,
  nodeEnv = env.nodeEnv
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  const authService = new AuthService({
    jwtAccessSecret,
    jwtIssuer,
    jwtAccessExpiresIn,
    refreshTtlMs
  });
  const verifyJwt = createVerifyJwtMiddleware({ jwtAccessSecret, jwtIssuer });
  const isProd = nodeEnv === 'production';

  const orders = [
    { id: 123, ownerId: 'usr_alice', customerName: 'Alice', status: 'CONFIRMED', totalAmount: 240 },
    { id: 124, ownerId: 'usr_other', customerName: 'Other', status: 'PENDING', totalAmount: 85 }
  ];

  // Auth Endpoints
  app.post('/api/v1/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const result = authService.login(email, password);
    if (!result) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' }
      });
    }

    setRefreshCookie(res, result.refreshToken, refreshTtlMs, isProd);
    return res.status(200).json({
      status: 'success',
      data: {
        user: result.user,
        tokenType: 'Bearer',
        accessToken: result.accessToken,
        // Returned in JSON as well as HttpOnly cookie to simplify Postman/curl labs
        refreshToken: result.refreshToken
      }
    });
  });

  app.post('/api/v1/auth/refresh', (req, res) => {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!incomingToken) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'MISSING_REFRESH_TOKEN', message: 'Refresh token cookie or body required' }
      });
    }

    const rotated = authService.rotateRefreshToken(incomingToken);
    if (!rotated.ok) {
      res.clearCookie('refreshToken', { path: '/api/v1/auth' });
      return res.status(403).json({
        status: 'error',
        error: { code: rotated.code, message: rotated.message }
      });
    }

    setRefreshCookie(res, rotated.refreshToken, refreshTtlMs, isProd);
    return res.status(200).json({
      status: 'success',
      data: {
        tokenType: 'Bearer',
        accessToken: rotated.accessToken,
        refreshToken: rotated.refreshToken
      }
    });
  });

  app.post('/api/v1/auth/logout', (req, res) => {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (incomingToken) {
      authService.revokeByRefreshToken(incomingToken);
    }
    res.clearCookie('refreshToken', { path: '/api/v1/auth' });
    return res.sendStatus(204);
  });

  // Educational endpoint: inspect decoded Base64Url Header & Payload (never put secrets in JWT!)
  app.post('/api/v1/auth/inspect', (req, res) => {
    const { token } = req.body || {};
    const decoded = token ? authService.decodeWithoutVerifying(token) : null;
    if (!decoded) {
      return res.status(400).json({ status: 'error', error: { message: 'Valid JWT string required' } });
    }
    return res.json({ status: 'success', data: decoded });
  });

  // Protected Resource Endpoints
  app.get('/api/v1/me', verifyJwt, (req, res) => {
    res.json({ status: 'success', data: { claims: req.user } });
  });

  app.get('/api/v1/orders', verifyJwt, (req, res) => {
    const visible = req.user.role === 'admin'
      ? orders
      : orders.filter((o) => o.ownerId === req.user.sub);
    res.json({ status: 'success', data: visible });
  });

  app.get('/api/v1/admin/reports', verifyJwt, requireRole('admin'), (req, res) => {
    res.json({
      status: 'success',
      data: { totalOrders: orders.length, generatedBy: req.user.email }
    });
  });

  return app;
}

module.exports = { createApp };
