const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('../src/app');

test('n8n webhook workflow JSON contains webhook trigger and respondToWebhook', () => {
  const wf = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../workflows/05-order-event-webhook-automation.json'), 'utf8')
  );
  assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.webhook'));
  assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.respondToWebhook'));
});

test('Express order creation emits signed webhook and receives callback audit', async () => {
  // Spin up simulated n8n webhook receiver
  const receivedEvents = [];
  const mockN8n = express();
  mockN8n.use(express.json());
  let expressBaseUrl = '';

  mockN8n.post('/webhook-test/order-events', async (req, res) => {
    receivedEvents.push({ headers: req.headers, body: req.body });
    await fetch(`${expressBaseUrl}/api/v1/notifications/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId: req.body.id, action: 'SEND_ORDER_CONFIRMATION' })
    });
    res.json({ acknowledged: true });
  });

  const n8nServer = await new Promise((resolve) => {
    const s = mockN8n.listen(0, '127.0.0.1', () => resolve(s));
  });
  const n8nPort = n8nServer.address().port;

  const app = createApp({
    n8nWebhookUrl: `http://127.0.0.1:${n8nPort}/webhook-test/order-events`,
    webhookSecret: 'test_secret',
    silent: true
  });
  const appServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  expressBaseUrl = `http://127.0.0.1:${appServer.address().port}`;

  try {
    const createRes = await fetch(`${expressBaseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: 'Meera Iyer', totalAmount: 310 })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.webhookDelivery.delivered, true);

    assert.equal(receivedEvents.length, 1);
    assert.equal(receivedEvents[0].headers['x-webhook-secret'], 'test_secret');
    assert.match(receivedEvents[0].headers['x-hub-signature-256'], /^sha256=/);

    const auditRes = await fetch(`${expressBaseUrl}/api/v1/notifications/audit`);
    const auditJson = await auditRes.json();
    assert.equal(auditJson.data.length, 1);
    assert.equal(auditJson.data[0].action, 'SEND_ORDER_CONFIRMATION');
  } finally {
    await new Promise((resolve) => appServer.close(resolve));
    await new Promise((resolve) => n8nServer.close(resolve));
  }
});
