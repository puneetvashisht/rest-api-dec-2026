const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const {
  requireHttps,
  createRateLimiter,
  authenticateDemoUser,
  requireRole,
  createSafeLogger
} = require('./middlewares/security');

function seedOrders() {
  return [
    {
      id: 123,
      ownerId: 'user-alice',
      customerName: 'Alice',
      status: 'PENDING',
      totalAmount: 240,
      internalCostCents: 14000, // Sensitive internal field (must NOT leak!)
      shippingNote: 'Leave at reception'
    },
    {
      id: 124,
      ownerId: 'user-bob',
      customerName: 'Bob',
      status: 'CONFIRMED',
      totalAmount: 85,
      internalCostCents: 5200,
      shippingNote: 'Call on arrival'
    }
  ];
}

function toPublicOrderDto(order) {
  return {
    id: order.id,
    ownerId: order.ownerId,
    customerName: order.customerName,
    status: order.status,
    totalAmount: order.totalAmount,
    shippingNote: order.shippingNote
  };
}

function createApp({
  enforceHttps = env.requireHttps,
  rateLimitMax = env.rateLimitMax,
  rateLimitWindowMs = env.rateLimitWindowMs,
  silent = false
} = {}) {
  const app = express();
  const orders = seedOrders();

  // 1. Security Headers (HSTS, X-Content-Type-Options, X-Frame-Options, etc.)
  app.use(helmet());

  // 2. Strict CORS allowlist (never blind wildcard '*' for authenticated APIs)
  app.use(
    cors({
      origin: env.corsAllowedOrigin,
      methods: ['GET', 'POST', 'PATCH', 'DELETE']
    })
  );

  // 3. Enforce HTTPS behind reverse proxy & limit body size to prevent payload DoS
  app.use(requireHttps(enforceHttps));
  app.use(express.json({ limit: '16kb' }));
  app.use(createSafeLogger({ silent }));
  app.use(createRateLimiter({ maxRequests: rateLimitMax, windowMs: rateLimitWindowMs }));

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'security-fundamentals', httpsEnforced: enforceHttps } });
  });

  // Protected collection: customer sees ONLY their own orders; admin sees all
  app.get('/api/v1/orders', authenticateDemoUser, (req, res) => {
    const visible =
      req.user.role === 'admin'
        ? orders
        : orders.filter((o) => o.ownerId === req.user.id);
    res.json({ status: 'success', data: visible.map(toPublicOrderDto) });
  });

  // Mitigates OWASP API1 (BOLA / IDOR) + API3 (Excessive Data Exposure)
  app.get('/api/v1/orders/:orderId', authenticateDemoUser, (req, res) => {
    const order = orders.find((o) => o.id === Number(req.params.orderId));
    if (!order) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }
    if (req.user.role !== 'admin' && order.ownerId !== req.user.id) {
      return res.status(403).json({
        status: 'error',
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied: you do not own this order'
        }
      });
    }
    return res.json({ status: 'success', data: toPublicOrderDto(order) });
  });

  // Mitigates Mass Assignment (OWASP API3): only allowlisted fields can be patched by owner
  app.patch('/api/v1/orders/:orderId', authenticateDemoUser, (req, res) => {
    const order = orders.find((o) => o.id === Number(req.params.orderId));
    if (!order) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }
    if (req.user.role !== 'admin' && order.ownerId !== req.user.id) {
      return res.status(403).json({ status: 'error', error: { code: 'FORBIDDEN', message: 'Ownership required' } });
    }

    // Explicitly pick allowlisted fields; ignore attempts to overwrite totalAmount or status
    if (typeof req.body.shippingNote === 'string') {
      order.shippingNote = req.body.shippingNote.slice(0, 200);
    }

    return res.json({ status: 'success', data: toPublicOrderDto(order) });
  });

  // Admin-only endpoint demonstrating RBAC (401 vs 403)
  app.get('/api/v1/admin/audit-summary', authenticateDemoUser, requireRole('admin'), (req, res) => {
    res.json({
      status: 'success',
      data: {
        totalOrders: orders.length,
        requestedBy: req.user.name
      }
    });
  });

  return app;
}

module.exports = { createApp };
