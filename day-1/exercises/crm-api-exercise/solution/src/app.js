const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');
const { AppError, BadRequestError, NotFoundError, ConflictError } = require('./errors/AppError');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const createCaseSchema = z.object({
  customerId: z.number().int().positive(),
  subject: z.string().trim().min(3),
  description: z.string().trim().min(5),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM')
});

const patchCaseSchema = z
  .object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']).optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    resolutionNote: z.string().trim().min(2).optional()
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' });

function seedCrmDatabase() {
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
  const db = seedCrmDatabase();

  app.use(helmet());
  app.use(cors());
  app.use((req, res, next) => {
    req.requestId = req.get('X-Request-ID') || crypto.randomUUID();
    res.set('X-Request-ID', req.requestId);
    next();
  });
  app.use(express.json());

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'mock-crm-solution' } });
  });

  // Customers Lookup
  app.get(
    '/api/v1/customers',
    asyncHandler(async (req, res) => {
      await delay(5);
      const { email } = req.query;
      const results = email
        ? db.customers.filter((c) => c.email.toLowerCase() === String(email).toLowerCase())
        : db.customers;
      res.json({ status: 'success', data: results });
    })
  );

  app.get(
    '/api/v1/customers/:customerId',
    asyncHandler(async (req, res) => {
      await delay(5);
      const customer = db.customers.find((c) => c.id === Number(req.params.customerId));
      if (!customer) throw new NotFoundError(`Customer ${req.params.customerId} not found`);
      res.json({ status: 'success', data: customer });
    })
  );

  // Support Cases CRUD
  app.get(
    '/api/v1/cases',
    asyncHandler(async (req, res) => {
      await delay(5);
      let results = db.cases;
      if (req.query.customerId) {
        results = results.filter((c) => c.customerId === Number(req.query.customerId));
      }
      if (req.query.status) {
        results = results.filter((c) => c.status === String(req.query.status).toUpperCase());
      }
      res.json({ status: 'success', data: results });
    })
  );

  app.get(
    '/api/v1/cases/:caseId',
    asyncHandler(async (req, res) => {
      await delay(5);
      const item = db.cases.find((c) => c.id === Number(req.params.caseId));
      if (!item) throw new NotFoundError(`Case ${req.params.caseId} not found`);
      res.json({ status: 'success', data: item });
    })
  );

  app.post(
    '/api/v1/cases',
    asyncHandler(async (req, res) => {
      await delay(5);
      const parsed = createCaseSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError('Invalid case payload', parsed.error.issues);
      }

      const customer = db.customers.find((c) => c.id === parsed.data.customerId);
      if (!customer) {
        throw new NotFoundError(`Customer ${parsed.data.customerId} not found`);
      }

      const created = {
        id: db.nextCaseId++,
        ...parsed.data,
        status: 'OPEN',
        slaHours: customer.tier === 'ENTERPRISE' ? 4 : 24,
        resolutionNote: null
      };
      db.cases.push(created);

      res.status(201).location(`/api/v1/cases/${created.id}`).json({ status: 'success', data: created });
    })
  );

  app.patch(
    '/api/v1/cases/:caseId',
    asyncHandler(async (req, res) => {
      await delay(5);
      const idx = db.cases.findIndex((c) => c.id === Number(req.params.caseId));
      if (idx === -1) throw new NotFoundError(`Case ${req.params.caseId} not found`);

      if (db.cases[idx].status === 'CLOSED') {
        throw new ConflictError(`Case ${req.params.caseId} is already CLOSED and cannot be modified`);
      }

      const parsed = patchCaseSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError('Invalid patch payload', parsed.error.issues);
      }

      db.cases[idx] = { ...db.cases[idx], ...parsed.data };
      res.status(200).json({ status: 'success', data: db.cases[idx] });
    })
  );

  app.delete(
    '/api/v1/cases/:caseId',
    asyncHandler(async (req, res) => {
      await delay(5);
      const idx = db.cases.findIndex((c) => c.id === Number(req.params.caseId));
      if (idx === -1) throw new NotFoundError(`Case ${req.params.caseId} not found`);

      if (db.cases[idx].status === 'CLOSED') {
        throw new ConflictError(`Closed case ${req.params.caseId} cannot be deleted`);
      }

      db.cases.splice(idx, 1);
      res.sendStatus(204);
    })
  );

  app.use((req, res, next) => {
    next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        status: 'error',
        error: { code: 'INVALID_JSON', message: 'Malformed JSON body', requestId: req.requestId }
      });
    }

    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        status: 'error',
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          requestId: req.requestId
        }
      });
    }

    return res.status(500).json({
      status: 'error',
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'Unexpected server error', requestId: req.requestId }
    });
  });

  return app;
}

module.exports = { createApp };
