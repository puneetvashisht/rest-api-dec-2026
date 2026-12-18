const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');

function createApp({
  n8nWebhookUrl = env.n8nWebhookUrl,
  webhookSecret = env.webhookSecret,
  silent = false
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  const orders = new Map([
    [123, { id: 123, customerName: 'Aarav Mehta', status: 'CONFIRMED', totalAmount: 240 }]
  ]);
  let nextOrderId = 124;

  const outboundLog = [];
  const auditCallbacks = [];

  async function emitWebhookToN8n(eventType, data) {
    const event = {
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      type: eventType,
      occurredAt: new Date().toISOString(),
      data
    };
    const rawBody = JSON.stringify(event);
    const hmac = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    let deliveryResult;
    try {
      const res = await fetch(n8nWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': webhookSecret,
          'X-Hub-Signature-256': `sha256=${hmac}`,
          'X-Event-Id': event.id
        },
        body: rawBody,
        signal: AbortSignal.timeout(3000)
      });
      const responseText = await res.text();
      deliveryResult = { delivered: res.ok, status: res.status, response: responseText };
    } catch (err) {
      deliveryResult = { delivered: false, status: null, error: err.message };
    }

    const record = { event, targetUrl: n8nWebhookUrl, ...deliveryResult };
    outboundLog.unshift(record);
    if (!silent) {
      console.log(`[EXPRESS -> N8N] ${eventType} (${event.id}) -> delivered=${record.delivered} status=${record.status}`);
    }
    return record;
  }

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'n8n-webhook-producer', n8nWebhookUrl } });
  });

  // 1. Express creates order and fires order.created webhook to n8n
  app.post('/api/v1/orders', async (req, res) => {
    const { customerName, totalAmount } = req.body || {};
    if (!customerName || typeof totalAmount !== 'number') {
      return res.status(400).json({ status: 'error', error: { message: 'customerName and totalAmount required' } });
    }
    const order = { id: nextOrderId++, customerName, status: 'PENDING', totalAmount };
    orders.set(order.id, order);

    const webhookDelivery = await emitWebhookToN8n('order.created', order);
    return res.status(201).json({ status: 'success', data: order, webhookDelivery });
  });

  // 2. Express accepts refund request and fires order.refund_requested webhook to n8n
  app.post('/api/v1/orders/:orderId/refund-request', async (req, res) => {
    const order = orders.get(Number(req.params.orderId));
    if (!order) {
      return res.status(404).json({ status: 'error', error: { message: 'Order not found' } });
    }
    const reason = req.body?.reason || 'Customer requested refund';
    order.status = 'REFUND_REQUESTED';

    const webhookDelivery = await emitWebhookToN8n('order.refund_requested', {
      orderId: order.id,
      customerName: order.customerName,
      totalAmount: order.totalAmount,
      reason
    });
    return res.status(202).json({ status: 'success', data: order, webhookDelivery });
  });

  // 3. Callback endpoint called BY n8n after workflow automation runs
  app.post('/api/v1/notifications/audit', (req, res) => {
    const entry = {
      receivedAt: new Date().toISOString(),
      source: 'n8n-workflow',
      ...req.body
    };
    auditCallbacks.unshift(entry);
    if (!silent) {
      console.log('[N8N -> EXPRESS] Audit callback received:', JSON.stringify(entry));
    }
    res.status(201).json({ status: 'success', data: entry });
  });

  app.get('/api/v1/events/outbound', (req, res) => {
    res.json({ status: 'success', data: outboundLog });
  });

  app.get('/api/v1/notifications/audit', (req, res) => {
    res.json({ status: 'success', data: auditCallbacks });
  });

  // 4. Cognigy notify/inject preview (PDF Page 9): shapes a CRM event for mid-conversation delivery
  app.post('/api/v1/cognigy/notify-preview', (req, res) => {
    const { sessionId = 'sess-demo-101', userId = 'usr-aarav', orderId = 123, status = 'SHIPPED' } = req.body || {};
    const cognigyNotifyPayload = {
      userId,
      sessionId,
      text: `Update from CRM: Order #${orderId} is now ${status}.`,
      data: { orderId, status, source: 'crm-webhook' }
    };
    return res.status(200).json({ status: 'success', cognigyNotifyPayload });
  });

  return app;
}

module.exports = { createApp };
