const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');

const createTicketSchema = z.object({
  customerId: z.number().int().positive(),
  orderTotalUsd: z.number().nonnegative(),
  message: z.string().trim().min(5).max(600)
});

const aiDecisionSchema = z.object({
  category: z.enum(['REFUND_REQUEST', 'SHIPPING_STATUS', 'GENERAL_INQUIRY']),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  sentiment: z.enum(['NEGATIVE', 'NEUTRAL', 'POSITIVE']),
  recommendedAction: z.enum(['AUTO_APPROVE_REFUND', 'SEND_STATUS_UPDATE', 'ESCALATE_HUMAN']),
  customerReply: z.string().min(5)
});

function sanitizeUserInput(text) {
  return String(text || '').replace(/[<>]/g, '').slice(0, 600).trim();
}

function parseAiOutput(rawContent) {
  const cleaned = String(rawContent || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    return { valid: true, data: aiDecisionSchema.parse(parsed) };
  } catch (err) {
    return {
      valid: false,
      error: err.message,
      data: {
        category: 'GENERAL_INQUIRY',
        priority: 'HIGH',
        sentiment: 'NEUTRAL',
        recommendedAction: 'ESCALATE_HUMAN',
        customerReply: 'We have logged your request and escalated it to a support specialist.'
      }
    };
  }
}

function createSignature(rawBody, secret) {
  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

function verifySignature(rawBody, incomingHeader, secret) {
  if (!incomingHeader || typeof incomingHeader !== 'string') return false;
  const expected = createSignature(rawBody, secret);
  const a = Buffer.from(incomingHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createApp({
  apiKey = process.env.EXERCISE_API_KEY || 'nice_exercise_key_123',
  webhookSecret = process.env.WEBHOOK_SECRET || 'whsec_exercise_secret',
  llmUrl = process.env.LLM_URL || 'http://localhost:4021/v1/chat/completions',
  webhookTargetUrl,
  autoRefundMaxUsd = 100
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());

  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      }
    })
  );

  // Seeded CRM customers
  const customers = new Map([
    [101, { id: 101, name: 'Aarav Mehta', email: 'aarav@acme.com', tier: 'ENTERPRISE' }],
    [102, { id: 102, name: 'Priya Nair', email: 'priya@globex.com', tier: 'STANDARD' }]
  ]);

  const tickets = new Map();
  let nextTicketId = 1;
  const webhookAuditLog = [];

  /**
   * TODO (Task 1 - Day 2 Security):
   * Reject missing X-API-Key with HTTP 401 (MISSING_API_KEY).
   * Compare incoming key vs apiKey with crypto.timingSafeEqual (HTTP 403 INVALID_API_KEY if mismatch).
   */
  function requireApiKey(req, res, next) {
    return next();
  }

  // Provided helper: signs and delivers an event to /api/v1/webhooks/receiver (or n8n if configured)
  async function emitTicketWebhook(req, eventType, ticket) {
    const target =
      webhookTargetUrl ||
      `${req.protocol}://${req.get('host')}/api/v1/webhooks/receiver`;

    const event = {
      id: `evt_${crypto.randomBytes(5).toString('hex')}`,
      type: eventType,
      occurredAt: new Date().toISOString(),
      data: ticket
    };
    const rawBody = JSON.stringify(event);
    const signature = createSignature(rawBody, webhookSecret);

    try {
      const resp = await fetch(target, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Hub-Signature-256': signature
        },
        body: rawBody,
        signal: AbortSignal.timeout(2500)
      });
      return { eventId: event.id, delivered: resp.ok, status: resp.status };
    } catch (err) {
      return { eventId: event.id, delivered: false, error: err.message };
    }
  }

  // Health check (already complete)
  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'ai-support-capstone-exercise', autoRefundMaxUsd } });
  });

  // Customer lookup (already wired; protected once Task 1 is implemented)
  app.get('/api/v1/customers/:customerId', requireApiKey, (req, res) => {
    const customer = customers.get(Number(req.params.customerId));
    if (!customer) {
      return res.status(404).json({
        status: 'error',
        error: { code: 'NOT_FOUND', message: 'Customer not found' }
      });
    }
    return res.json({ status: 'success', data: customer });
  });

  /**
   * TODO (Task 2 - Day 1 + Day 3 AI Triage):
   * 1. Validate req.body with createTicketSchema (400 BAD_REQUEST if invalid).
   * 2. Lookup customerId in `customers` (404 NOT_FOUND if missing).
   * 3. Call `llmUrl` using fetch + AbortSignal.timeout(3000) with sanitized message & customer context.
   *    Pass through optional `X-Simulate-Mode` header so you can test `malformed_json` and `error_500`.
   * 4. Parse & validate LLM JSON with `parseAiOutput(...)` (fallback cleanly on error).
   *
   * TODO (Task 3 - Day 3 Business Guardrail):
   * 5. If recommendedAction === 'AUTO_APPROVE_REFUND' AND orderTotalUsd > autoRefundMaxUsd ($100):
   *    override recommendedAction to 'ESCALATE_HUMAN' and set guardrailApplied = true + guardrailReason.
   * 6. Save ticket in `tickets`, call `emitTicketWebhook(req, 'ticket.triaged', ticket)`, return 201.
   */
  app.post('/api/v1/tickets', requireApiKey, async (req, res) => {
    return res.status(501).json({
      status: 'error',
      error: { code: 'NOT_IMPLEMENTED', message: 'Implement Tasks 2 & 3 in starter/src/app.js' }
    });
  });

  /**
   * TODO (Task 4a - Day 1 State Machine):
   * Return 404 if ticket missing; return 409 CONFLICT if ticket.status === 'CLOSED'.
   * Otherwise set status = 'CLOSED', emit 'ticket.closed' webhook, return 200.
   */
  app.patch('/api/v1/tickets/:ticketId/close', requireApiKey, async (req, res) => {
    return res.status(501).json({
      status: 'error',
      error: { code: 'NOT_IMPLEMENTED', message: 'Implement Task 4a in starter/src/app.js' }
    });
  });

  /**
   * TODO (Task 4b - Day 2 Webhook HMAC Verification):
   * Verify req.get('X-Hub-Signature-256') against req.rawBody using `verifySignature(...)`.
   * Return 401 INVALID_SIGNATURE if invalid; otherwise push `{ receivedAt, verified: true, event: req.body }`
   * onto `webhookAuditLog` and return 200 `{ status: 'success', received: true }`.
   */
  app.post('/api/v1/webhooks/receiver', (req, res) => {
    return res.status(501).json({
      status: 'error',
      error: { code: 'NOT_IMPLEMENTED', message: 'Implement Task 4b in starter/src/app.js' }
    });
  });

  app.get('/api/v1/webhooks/audit', requireApiKey, (req, res) => {
    res.json({ status: 'success', data: webhookAuditLog });
  });

  return app;
}

module.exports = {
  createApp,
  createSignature,
  verifySignature,
  parseAiOutput
};
