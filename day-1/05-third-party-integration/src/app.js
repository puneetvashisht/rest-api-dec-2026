const express = require('express');
const crypto = require('node:crypto');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');
const env = require('./config/env');
const { AppError, BadRequestError, NotFoundError } = require('./errors/AppError');
const { createFxClient } = require('./clients/fxClient');
const { createPaymentClient } = require('./clients/paymentClient');
const { OrderIntegrationService } = require('./services/orderIntegrationService');

const checkoutBodySchema = z.object({
  paymentMethodToken: z.string().min(3).default('tok_visa_demo'),
  simulateMode: z.enum(['ok', 'flaky_503', 'slow', 'declined', 'down']).optional()
});

const createOrderSchema = z.object({
  customerName: z.string().min(2),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        name: z.string().min(2),
        quantity: z.number().int().min(1),
        unitPrice: z.number().positive()
      })
    )
    .min(1)
});

function createApp({
  paymentApiUrl = env.paymentApiUrl,
  paymentApiToken = env.paymentApiToken,
  paymentTimeoutMs = env.paymentTimeoutMs,
  paymentRetries = env.paymentRetries,
  paymentRetryDelayFn,
  fxApiUrl = env.fxApiUrl,
  fxTimeoutMs = env.fxTimeoutMs,
  silent = false
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.use((req, res, next) => {
    req.requestId = req.get('X-Request-ID') || crypto.randomUUID();
    res.set('X-Request-ID', req.requestId);
    next();
  });

  const fxClient = createFxClient({ baseUrl: fxApiUrl, timeoutMs: fxTimeoutMs });
  const paymentClient = createPaymentClient({
    baseURL: paymentApiUrl,
    apiToken: paymentApiToken,
    timeoutMs: paymentTimeoutMs,
    retries: paymentRetries,
    retryDelayFn: paymentRetryDelayFn,
    silent
  });
  const service = new OrderIntegrationService({ fxClient, paymentClient, silent });

  const router = express.Router();

  router.get('/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'orders-integration-api', healthy: true } });
  });

  router.post('/orders', async (req, res, next) => {
    try {
      const parsed = createOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError('Invalid order payload', parsed.error.issues);
      }
      const created = await service.createOrder(parsed.data);
      res.status(201).location(`/api/v1/orders/${created.id}`).json({ status: 'success', data: created });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/orders/:orderId?currency=EUR (uses Native Fetch + graceful fallback)
  router.get('/orders/:orderId', async (req, res, next) => {
    try {
      const order = await service.getOrderWithCurrency(req.params.orderId, {
        currency: req.query.currency,
        simulateDelayMs: req.query.fxDelayMs ? Number(req.query.fxDelayMs) : 0,
        simulateError: req.query.fxError === 'true'
      });
      res.status(200).json({ status: 'success', data: order });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/orders/:orderId/checkout (uses Axios + axios-retry + Idempotency-Key)
  router.post('/orders/:orderId/checkout', async (req, res, next) => {
    try {
      const parsed = checkoutBodySchema.safeParse(req.body || {});
      if (!parsed.success) {
        throw new BadRequestError('Invalid checkout payload', parsed.error.issues);
      }

      const order = await service.checkoutOrder(req.params.orderId, {
        paymentMethodToken: parsed.data.paymentMethodToken,
        idempotencyKey: req.get('Idempotency-Key'),
        requestId: req.requestId,
        simulateMode: req.get('X-Simulate-Mode') || parsed.data.simulateMode
      });
      res.status(200).json({ status: 'success', data: order });
    } catch (err) {
      next(err);
    }
  });

  app.use(env.apiPrefix, router);

  app.use((req, res, next) => {
    next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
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
    if (!silent) console.error(err);
    return res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Unexpected server error',
        requestId: req.requestId
      }
    });
  });

  return app;
}

module.exports = { createApp };
