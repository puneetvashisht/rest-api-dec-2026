const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');
const env = require('./config/env');

const createInquirySchema = z.object({
  orderId: z.number().int().positive(),
  customerEmail: z.string().email(),
  message: z.string().min(5).max(1000)
});

const resolutionSchema = z.object({
  category: z.string().min(2),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  recommendedAction: z.enum(['AUTO_APPROVE_REFUND', 'SEND_STATUS_UPDATE', 'ESCALATE_HUMAN']),
  customerReply: z.string().min(5),
  guardrailApplied: z.boolean().optional(),
  guardrailReason: z.string().nullable().optional()
});

function createApp({
  apiKey = env.apiKey,
  webhookSecret = env.webhookSecret,
  n8nCapstoneWebhookUrl = env.n8nCapstoneWebhookUrl,
  autoRefundMaxUsd = env.autoRefundMaxUsd,
  silent = false
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  const orders = new Map([
    [123, { id: 123, customerName: 'Aarav Mehta', status: 'DELIVERED', totalAmount: 240 }],
    [124, { id: 124, customerName: 'Priya Nair', status: 'DELIVERED', totalAmount: 85 }]
  ]);

  const inquiries = new Map();
  let nextInquiryId = 5001;

  function requireApiKey(req, res, next) {
    const incoming = req.get('X-API-Key') || '';
    const a = Buffer.from(incoming);
    const b = Buffer.from(apiKey);
    if (!incoming) {
      return res.status(401).json({ status: 'error', error: { code: 'MISSING_API_KEY', message: 'X-API-Key required' } });
    }
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ status: 'error', error: { code: 'INVALID_API_KEY', message: 'Invalid X-API-Key' } });
    }
    return next();
  }

  async function emitInquiryWebhook(inquiry) {
    const event = {
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      type: 'support.inquiry_created',
      occurredAt: new Date().toISOString(),
      data: inquiry
    };
    const rawBody = JSON.stringify(event);
    const sig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    try {
      const res = await fetch(n8nCapstoneWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': webhookSecret,
          'X-Hub-Signature-256': `sha256=${sig}`
        },
        body: rawBody,
        signal: AbortSignal.timeout(4000)
      });
      return { delivered: res.ok, status: res.status };
    } catch (err) {
      return { delivered: false, status: null, error: err.message };
    }
  }

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'end-to-end-ai-capstone', autoRefundMaxUsd } });
  });

  // 1. Protected Order Context API (called by n8n to enrich AI prompt)
  app.get('/api/v1/orders/:orderId', requireApiKey, (req, res) => {
    const order = orders.get(Number(req.params.orderId));
    if (!order) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }
    return res.json({ status: 'success', data: order });
  });

  // 2. Customer Inquiry Submission -> triggers n8n Webhook
  app.post('/api/v1/support/inquiries', requireApiKey, async (req, res) => {
    const parsed = createInquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', error: { code: 'BAD_REQUEST', details: parsed.error.issues } });
    }

    const order = orders.get(parsed.data.orderId);
    if (!order) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Referenced order not found' } });
    }

    const inquiry = {
      id: nextInquiryId++,
      ...parsed.data,
      status: 'OPEN',
      resolution: null,
      timeline: [{ step: 'INQUIRY_CREATED', at: new Date().toISOString() }]
    };
    inquiries.set(inquiry.id, inquiry);

    const webhookDelivery = await emitInquiryWebhook(inquiry);
    inquiry.timeline.push({
      step: 'WEBHOOK_EMITTED_TO_N8N',
      delivered: webhookDelivery.delivered,
      status: webhookDelivery.status,
      at: new Date().toISOString()
    });

    if (!silent) {
      console.log(`[CAPSTONE] Inquiry #${inquiry.id} created -> webhook delivered=${webhookDelivery.delivered}`);
    }
    return res.status(201).json({ status: 'success', data: inquiry, webhookDelivery });
  });

  // 3. Resolution Callback API (called by n8n after LLM triage & guardrails)
  app.patch('/api/v1/support/inquiries/:inquiryId/resolution', requireApiKey, (req, res) => {
    const inquiry = inquiries.get(Number(req.params.inquiryId));
    if (!inquiry) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Inquiry not found' } });
    }

    const parsed = resolutionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', error: { code: 'BAD_REQUEST', details: parsed.error.issues } });
    }

    const order = orders.get(inquiry.orderId);
    const decision = { ...parsed.data };

    // Defense-in-depth server-side business guardrail: never auto-refund orders > autoRefundMaxUsd
    if (decision.recommendedAction === 'AUTO_APPROVE_REFUND' && order.totalAmount > autoRefundMaxUsd) {
      decision.recommendedAction = 'ESCALATE_HUMAN';
      decision.guardrailApplied = true;
      decision.guardrailReason = `Order total $${order.totalAmount} exceeds auto-refund threshold ($${autoRefundMaxUsd})`;
    }

    if (decision.recommendedAction === 'AUTO_APPROVE_REFUND') {
      order.status = 'REFUND_APPROVED';
      inquiry.status = 'RESOLVED_AUTOMATED';
    } else if (decision.recommendedAction === 'SEND_STATUS_UPDATE') {
      inquiry.status = 'RESOLVED_AUTOMATED';
    } else {
      inquiry.status = 'ESCALATED_HUMAN';
    }

    inquiry.resolution = decision;
    inquiry.timeline.push({
      step: 'N8N_RESOLUTION_APPLIED',
      finalAction: decision.recommendedAction,
      guardrailApplied: Boolean(decision.guardrailApplied),
      at: new Date().toISOString()
    });

    if (!silent) {
      console.log(`[CAPSTONE] Inquiry #${inquiry.id} -> ${inquiry.status} (${decision.recommendedAction})`);
    }
    return res.status(200).json({ status: 'success', data: { inquiry, order } });
  });

  app.get('/api/v1/support/inquiries', requireApiKey, (req, res) => {
    res.json({ status: 'success', data: Array.from(inquiries.values()) });
  });

  app.get('/api/v1/support/inquiries/:inquiryId', requireApiKey, (req, res) => {
    const inquiry = inquiries.get(Number(req.params.inquiryId));
    if (!inquiry) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: 'Inquiry not found' } });
    }
    return res.json({ status: 'success', data: inquiry });
  });

  // --- PDF Page 10 CRM Capstone API (Customers & Support Cases + Status Webhook) ---
  const crmCustomers = [
    { id: 101, name: 'Aarav Mehta', email: 'aarav@acme.com', tier: 'ENTERPRISE' },
    { id: 102, name: 'Priya Nair', email: 'priya@globex.com', tier: 'STANDARD' }
  ];
  const crmCases = [
    { id: 1, customerId: 101, subject: 'SSO login failing', description: 'SAML error in EU', priority: 'HIGH', status: 'OPEN', resolutionNote: null },
    { id: 2, customerId: 102, subject: 'Invoice PDF typo', description: 'Old billing zip', priority: 'LOW', status: 'CLOSED', resolutionNote: 'Fixed' }
  ];
  let nextCrmCaseId = 3;
  const crmWebhookLog = [];

  async function emitCrmStatusWebhook(eventType, casePayload) {
    const event = {
      id: `crm_evt_${crypto.randomBytes(5).toString('hex')}`,
      type: eventType,
      occurredAt: new Date().toISOString(),
      data: casePayload
    };
    const raw = JSON.stringify(event);
    const sig = crypto.createHmac('sha256', webhookSecret).update(raw).digest('hex');

    let delivered = false;
    try {
      const r = await fetch(n8nCapstoneWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': webhookSecret,
          'X-Hub-Signature-256': `sha256=${sig}`
        },
        body: raw,
        signal: AbortSignal.timeout(2500)
      });
      delivered = r.ok;
    } catch {
      delivered = false;
    }
    crmWebhookLog.unshift({ event, delivered });
    return { eventId: event.id, delivered };
  }

  app.get('/api/v1/crm/customers', requireApiKey, (req, res) => {
    const { email } = req.query;
    const matches = email
      ? crmCustomers.filter((c) => c.email.toLowerCase() === String(email).toLowerCase())
      : crmCustomers;
    res.json({ status: 'success', data: matches });
  });

  app.get('/api/v1/crm/cases', requireApiKey, (req, res) => {
    res.json({ status: 'success', data: crmCases });
  });

  app.post('/api/v1/crm/cases', requireApiKey, async (req, res) => {
    const { customerId, subject, description, priority = 'MEDIUM' } = req.body || {};
    const customer = crmCustomers.find((c) => c.id === Number(customerId));
    if (!customer) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: `Customer ${customerId} not found` } });
    }
    if (!subject || !description) {
      return res.status(400).json({ status: 'error', error: { code: 'BAD_REQUEST', message: 'subject and description required' } });
    }
    const created = { id: nextCrmCaseId++, customerId: customer.id, subject, description, priority, status: 'OPEN', resolutionNote: null };
    crmCases.push(created);
    const webhook = await emitCrmStatusWebhook('case.created', created);
    return res.status(201).json({ status: 'success', data: created, webhook });
  });

  app.patch('/api/v1/crm/cases/:caseId', requireApiKey, async (req, res) => {
    const item = crmCases.find((c) => c.id === Number(req.params.caseId));
    if (!item) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: `Case #${req.params.caseId} not found` } });
    }
    if (item.status === 'CLOSED') {
      return res.status(409).json({ status: 'error', error: { code: 'CONFLICT', message: `Case #${req.params.caseId} is already CLOSED` } });
    }
    if (req.body?.status) item.status = req.body.status;
    if (req.body?.resolutionNote) item.resolutionNote = req.body.resolutionNote;
    const webhook = await emitCrmStatusWebhook('case.updated', item);
    return res.status(200).json({ status: 'success', data: item, webhook });
  });

  app.delete('/api/v1/crm/cases/:caseId', requireApiKey, async (req, res) => {
    const idx = crmCases.findIndex((c) => c.id === Number(req.params.caseId));
    if (idx === -1) {
      return res.status(404).json({ status: 'error', error: { code: 'NOT_FOUND', message: `Case #${req.params.caseId} not found` } });
    }
    if (crmCases[idx].status === 'CLOSED') {
      return res.status(409).json({ status: 'error', error: { code: 'CONFLICT', message: `Closed Case #${req.params.caseId} cannot be deleted` } });
    }
    const [removed] = crmCases.splice(idx, 1);
    await emitCrmStatusWebhook('case.deleted', { caseId: removed.id });
    return res.sendStatus(204);
  });

  app.get('/api/v1/crm/webhooks', requireApiKey, (req, res) => {
    res.json({ status: 'success', data: crmWebhookLog });
  });

  return app;
}

module.exports = { createApp };
