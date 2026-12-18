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

  // Capture rawBody before JSON parsing so HMAC signature verification matches exact bytes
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

  // Day 2: Constant-time API key middleware
  function requireApiKey(req, res, next) {
    const incoming = req.get('X-API-Key') || '';
    if (!incoming) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'MISSING_API_KEY', message: 'X-API-Key header is required' }
      });
    }
    const a = Buffer.from(incoming);
    const b = Buffer.from(apiKey);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({
        status: 'error',
        error: { code: 'INVALID_API_KEY', message: 'Invalid X-API-Key' }
      });
    }
    return next();
  }

  // Day 2 + 3: Emit signed webhook (defaults to loopback /api/v1/webhooks/receiver on same server)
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

  // Public health check
  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'ai-support-capstone-exercise', autoRefundMaxUsd } });
  });

  // Day 1 + 2: Protected customer lookup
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

  // Day 1 + 2 + 3: Create & AI-triage support ticket with $100 guardrail + signed webhook
  app.post('/api/v1/tickets', requireApiKey, async (req, res) => {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        status: 'error',
        error: { code: 'BAD_REQUEST', message: 'Validation failed', details: parsed.error.issues }
      });
    }

    const customer = customers.get(parsed.data.customerId);
    if (!customer) {
      return res.status(404).json({
        status: 'error',
        error: { code: 'NOT_FOUND', message: `Customer ${parsed.data.customerId} not found` }
      });
    }

    const safeMessage = sanitizeUserInput(parsed.data.message);
    let aiDecision;
    let aiOutputValid = false;
    let upstreamFallback = false;

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (req.get('X-Simulate-Mode')) {
        headers['X-Simulate-Mode'] = req.get('X-Simulate-Mode');
      }

      const llmRes = await fetch(llmUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: 'gpt-4o-mini-demo',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are a support triage assistant. Return JSON with category, priority, sentiment, recommendedAction, customerReply.'
            },
            {
              role: 'user',
              content: `Customer ${customer.name} (${customer.tier}), orderTotalUsd=$${parsed.data.orderTotalUsd}. Message: """${safeMessage}"""`
            }
          ]
        }),
        signal: AbortSignal.timeout(3000)
      });

      if (!llmRes.ok) {
        throw new Error(`LLM returned HTTP ${llmRes.status}`);
      }
      const llmJson = await llmRes.json();
      const rawContent = llmJson?.choices?.[0]?.message?.content;
      const checked = parseAiOutput(rawContent);
      aiDecision = checked.data;
      aiOutputValid = checked.valid;
    } catch {
      upstreamFallback = true;
      aiDecision = parseAiOutput('').data;
    }

    // Deterministic Day 3 guardrail: never auto-approve refunds above $100
    let guardrailApplied = false;
    let guardrailReason = null;
    if (aiDecision.recommendedAction === 'AUTO_APPROVE_REFUND' && parsed.data.orderTotalUsd > autoRefundMaxUsd) {
      aiDecision.recommendedAction = 'ESCALATE_HUMAN';
      guardrailApplied = true;
      guardrailReason = `Order total $${parsed.data.orderTotalUsd} exceeds $${autoRefundMaxUsd} auto-refund limit`;
    }

    const ticket = {
      id: nextTicketId++,
      customerId: customer.id,
      customerTier: customer.tier,
      orderTotalUsd: parsed.data.orderTotalUsd,
      message: safeMessage,
      status: aiDecision.recommendedAction === 'AUTO_APPROVE_REFUND' ? 'RESOLVED' : 'OPEN',
      aiOutputValid,
      upstreamFallback,
      guardrailApplied,
      guardrailReason,
      triage: aiDecision,
      createdAt: new Date().toISOString()
    };

    tickets.set(ticket.id, ticket);
    const webhook = await emitTicketWebhook(req, 'ticket.triaged', ticket);

    return res.status(201).json({ status: 'success', data: ticket, webhook });
  });

  // Day 1: State transition + 409 Conflict guard when already CLOSED
  app.patch('/api/v1/tickets/:ticketId/close', requireApiKey, async (req, res) => {
    const ticket = tickets.get(Number(req.params.ticketId));
    if (!ticket) {
      return res.status(404).json({
        status: 'error',
        error: { code: 'NOT_FOUND', message: 'Ticket not found' }
      });
    }
    if (ticket.status === 'CLOSED') {
      return res.status(409).json({
        status: 'error',
        error: { code: 'CONFLICT', message: `Ticket #${ticket.id} is already CLOSED` }
      });
    }
    ticket.status = 'CLOSED';
    ticket.closedAt = new Date().toISOString();
    const webhook = await emitTicketWebhook(req, 'ticket.closed', ticket);
    return res.status(200).json({ status: 'success', data: ticket, webhook });
  });

  // Day 2: Built-in Webhook Receiver verifying HMAC-SHA256 signature
  app.post('/api/v1/webhooks/receiver', (req, res) => {
    const signature = req.get('X-Hub-Signature-256');
    const rawBody = req.rawBody ?? JSON.stringify(req.body || {});
    if (!verifySignature(rawBody, signature, webhookSecret)) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook HMAC signature' }
      });
    }
    webhookAuditLog.unshift({
      receivedAt: new Date().toISOString(),
      verified: true,
      event: req.body
    });
    return res.status(200).json({ status: 'success', received: true });
  });

  // Inspection endpoint to verify received webhooks without needing an external listener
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
