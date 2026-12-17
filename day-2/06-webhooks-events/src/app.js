const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');
const env = require('./config/env');
const { verifyWebhookRequest } = require('./services/webhookVerifier');
const { EventQueue } = require('./services/eventQueue');

const webhookEventSchema = z.object({
  id: z.string().min(3),
  type: z.enum(['payment.succeeded', 'payment.failed', 'payment.refunded']),
  data: z.object({
    orderId: z.number().int().positive(),
    transactionId: z.string().min(3),
    amountUsd: z.number().positive().optional()
  })
});

function createApp({
  webhookSecret = env.webhookSecret,
  toleranceSeconds = env.toleranceSeconds,
  silent = false
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());

  const orders = new Map([
    [123, { id: 123, customerName: 'Aarav Mehta', status: 'PENDING_PAYMENT', totalAmount: 240, transactionId: null }],
    [124, { id: 124, customerName: 'Priya Nair', status: 'PENDING_PAYMENT', totalAmount: 85, transactionId: null }]
  ]);

  const eventQueue = new EventQueue(
    async (event) => {
      const order = orders.get(event.data.orderId);
      if (!order) {
        throw new Error(`Order ${event.data.orderId} not found`);
      }

      if (event.type === 'payment.succeeded') {
        order.status = 'PAID';
        order.transactionId = event.data.transactionId;
      } else if (event.type === 'payment.failed') {
        order.status = 'PAYMENT_FAILED';
      } else if (event.type === 'payment.refunded') {
        order.status = 'REFUNDED';
      }
    },
    { silent }
  );

  // IMPORTANT: Mount webhook route with express.raw() BEFORE global express.json()!
  // Re-serializing parsed JSON can alter whitespace/key order and break HMAC verification.
  app.post(
    '/webhooks/payments',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      const check = verifyWebhookRequest({
        rawBody: req.body,
        signatureHeader: req.get('X-Hub-Signature-256'),
        timestampHeader: req.get('X-Webhook-Timestamp'),
        secret: webhookSecret,
        toleranceSeconds
      });

      if (!check.valid) {
        eventQueue.recordDelivery({
          eventId: 'unverified',
          type: 'rejected',
          status: check.code
        });
        return res.status(check.status).json({
          status: 'error',
          error: { code: check.code, message: check.message }
        });
      }

      let parsedJson;
      try {
        parsedJson = JSON.parse(req.body.toString('utf8'));
      } catch {
        return res.status(400).json({ status: 'error', error: { code: 'INVALID_JSON', message: 'Malformed JSON body' } });
      }

      const validated = webhookEventSchema.safeParse(parsedJson);
      if (!validated.success) {
        return res.status(400).json({
          status: 'error',
          error: { code: 'INVALID_EVENT_PAYLOAD', details: validated.error.issues }
        });
      }

      const event = validated.data;

      // Idempotency check: providers retry on network blips; never process same event.id twice
      if (eventQueue.hasProcessed(event.id)) {
        eventQueue.recordDelivery({
          eventId: event.id,
          type: event.type,
          status: 'DEDUPLICATED'
        });
        return res.status(200).json({ received: true, deduplicated: true });
      }

      // Fast 200 ACK; offload actual processing to async queue (Slide 29)
      eventQueue.enqueue(event);
      return res.status(200).json({ received: true, queued: true, eventId: event.id });
    }
  );

  // Standard JSON middleware for regular REST API endpoints
  app.use(express.json());

  app.get('/api/v1/orders', (req, res) => {
    res.json({ status: 'success', data: Array.from(orders.values()) });
  });

  app.get('/api/v1/orders/:orderId', (req, res) => {
    const order = orders.get(Number(req.params.orderId));
    if (!order) return res.status(404).json({ status: 'error', error: { message: 'Order not found' } });
    return res.json({ status: 'success', data: order });
  });

  // Debugging & troubleshooting endpoint for classroom inspection
  app.get('/api/v1/webhooks/deliveries', (req, res) => {
    res.json({ status: 'success', data: eventQueue.deliveries });
  });

  return app;
}

module.exports = { createApp };
