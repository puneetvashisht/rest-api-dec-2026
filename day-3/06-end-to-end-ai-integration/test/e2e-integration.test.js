const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { createMockLlmApp } = require('../../01-ai-integration-architecture/mock-llm/server');
const { createApp } = require('../src/app');

test('Capstone n8n workflow JSON is valid', () => {
  const wf = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../workflows/08-end-to-end-ai-order-resolution.json'), 'utf8')
  );
  assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.webhook'));
  assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.code'));
  assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.respondToWebhook'));
});

test('End-to-end flow: $85 refund auto-approves while $240 refund escalates via business guardrail', async () => {
  const llmServer = await new Promise((resolve) => {
    const s = createMockLlmApp({ silent: true }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const llmUrl = `http://127.0.0.1:${llmServer.address().port}/v1/chat/completions`;

  const apiKey = 'nice_capstone_key_123';
  const webhookSecret = 'whsec_capstone_secret';
  let baseUrl = '';

  const mockN8n = express();
  mockN8n.use(express.json());
  mockN8n.post('/webhook-test/capstone-inquiry', async (req, res) => {
    if (req.get('X-Webhook-Secret') !== webhookSecret) return res.sendStatus(401);
    const inquiry = req.body.data;

    const orderJson = await (
      await fetch(`${baseUrl}/api/v1/orders/${inquiry.orderId}`, { headers: { 'X-API-Key': apiKey } })
    ).json();

    const llmJson = await (
      await fetch(llmUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-4o-mini-demo',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'Return JSON triage.' },
            { role: 'user', content: inquiry.message }
          ]
        })
      })
    ).json();

    const decision = JSON.parse(llmJson.choices[0].message.content);
    await fetch(`${baseUrl}/api/v1/support/inquiries/${inquiry.id}/resolution`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        category: decision.category,
        priority: decision.priority,
        recommendedAction: decision.recommendedAction,
        customerReply: decision.customerReply
      })
    });
    return res.json({ ok: true, orderTotal: orderJson.data.totalAmount });
  });

  const n8nServer = await new Promise((resolve) => {
    const s = mockN8n.listen(0, '127.0.0.1', () => resolve(s));
  });
  const app = createApp({
    apiKey,
    webhookSecret,
    n8nCapstoneWebhookUrl: `http://127.0.0.1:${n8nServer.address().port}/webhook-test/capstone-inquiry`,
    autoRefundMaxUsd: 200,
    silent: true
  });
  const appServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${appServer.address().port}`;

  try {
    // Order 124 ($85 <= $200) -> RESOLVED_AUTOMATED & Order status REFUND_APPROVED
    const res1 = await fetch(`${baseUrl}/api/v1/support/inquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        orderId: 124,
        customerEmail: 'priya@example.com',
        message: 'Damaged item, requesting refund please.'
      })
    });
    assert.equal(res1.status, 201);
    const inq1 = (await res1.json()).data;

    const finalInq1 = await (
      await fetch(`${baseUrl}/api/v1/support/inquiries/${inq1.id}`, { headers: { 'X-API-Key': apiKey } })
    ).json();
    assert.equal(finalInq1.data.status, 'RESOLVED_AUTOMATED');
    assert.equal(finalInq1.data.resolution.recommendedAction, 'AUTO_APPROVE_REFUND');

    const order124 = await (
      await fetch(`${baseUrl}/api/v1/orders/124`, { headers: { 'X-API-Key': apiKey } })
    ).json();
    assert.equal(order124.data.status, 'REFUND_APPROVED');

    // Order 123 ($240 > $200) -> Guardrail overrides AUTO_APPROVE_REFUND to ESCALATE_HUMAN
    const res2 = await fetch(`${baseUrl}/api/v1/support/inquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        orderId: 123,
        customerEmail: 'aarav@example.com',
        message: 'Damaged keyboard, requesting refund please.'
      })
    });
    assert.equal(res2.status, 201);
    const inq2 = (await res2.json()).data;

    const finalInq2 = await (
      await fetch(`${baseUrl}/api/v1/support/inquiries/${inq2.id}`, { headers: { 'X-API-Key': apiKey } })
    ).json();
    assert.equal(finalInq2.data.status, 'ESCALATED_HUMAN');
    assert.equal(finalInq2.data.resolution.guardrailApplied, true);
  } finally {
    await new Promise((r) => appServer.close(r));
    await new Promise((r) => n8nServer.close(r));
    await new Promise((r) => llmServer.close(r));
  }
});
