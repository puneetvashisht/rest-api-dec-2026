const express = require('express');
const crypto = require('node:crypto');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');
const { AppError } = require('./errors/AppError');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function createStarterData() {
  return {
    customers: [
      { id: 101, name: 'Aarav Mehta', email: 'aarav@acme.com', tier: 'ENTERPRISE' },
      { id: 102, name: 'Priya Nair', email: 'priya@globex.com', tier: 'STANDARD' }
    ],
    cases: [
      {
        id: 1,
        customerId: 101,
        subject: 'SSO login failing',
        description: 'SAML assertion rejected for EU users',
        priority: 'HIGH',
        status: 'OPEN',
        slaHours: 4,
        resolutionNote: null
      },
      {
        id: 2,
        customerId: 102,
        subject: 'Invoice PDF typo',
        description: 'Billing address needs update',
        priority: 'LOW',
        status: 'CLOSED',
        slaHours: 24,
        resolutionNote: 'Updated billing profile'
      }
    ],
    nextCaseId: 3
  };
}

function createApp() {
  const app = express();
  const db = createStarterData();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  // TODO (Task 1): Attach req.requestId and X-Request-ID response header
  app.use((req, res, next) => {
    req.requestId = req.get('X-Request-ID') || crypto.randomUUID();
    res.set('X-Request-ID', req.requestId);
    next();
  });

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'mock-crm-starter' } });
  });

  // TODO (Task 2): Implement GET /api/v1/customers (support ?email= filter) and GET /api/v1/customers/:customerId
  app.get(
    '/api/v1/customers',
    asyncHandler(async (req, res) => {
      await delay(5);
      res.json({ status: 'success', data: db.customers });
    })
  );

  // TODO (Task 3): Implement GET, POST, PATCH, DELETE for /api/v1/cases with Zod validation + 404/409 AppErrors
  // Hint: Check if case.status === 'CLOSED' before PATCH or DELETE!

  // TODO (Task 1): Add 404 fallback + 4-arg centralized error handler (err, req, res, next)
  app.use((req, res) => {
    res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Route not found', requestId: req.requestId } });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err instanceof AppError ? err.statusCode : 500;
    res.status(status).json({
      status: 'error',
      error: { code: err.code || 'INTERNAL_ERROR', message: err.message, requestId: req.requestId }
    });
  });

  return app;
}

module.exports = { createApp, z };
