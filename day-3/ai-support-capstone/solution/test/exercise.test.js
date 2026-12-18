const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockLlmApp } = require('../../../../01-ai-integration-architecture/mock-llm/server');
const { createApp } = require('../src/app');

const API_KEY = 'nice_exercise_key_123';

async function startHarness() {
  const llmServer = await new Promise((resolve) => {
    const s = createMockLlmApp({ silent: true }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const llmUrl = `http://127.0.0.1:${llmServer.address().port}/v1/chat/completions`;

  const app = createApp({ apiKey: API_KEY, llmUrl, autoRefundMaxUsd: 100 });
  const appServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${appServer.address().port}`;

  return {
    baseUrl,
    close: async () => {
      await new Promise((r) => appServer.close(r));
      await new Promise((r) => llmServer.close(r));
    }
  };
}

test('Task 1: API key middleware blocks missing (401) and wrong (403) keys', async () => {
  const h = await startHarness();
  try {
    const noKey = await fetch(`${h.baseUrl}/api/v1/customers/101`);
    assert.equal(noKey.status, 401);

    const badKey = await fetch(`${h.baseUrl}/api/v1/customers/101`, {
      headers: { 'X-API-Key': 'wrong_key' }
    });
    assert.equal(badKey.status, 403);

    const ok = await fetch(`${h.baseUrl}/api/v1/customers/101`, {
      headers: { 'X-API-Key': API_KEY }
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.data.tier, 'ENTERPRISE');
  } finally {
    await h.close();
  }
});

test('Task 2 & 3: Zod validation (400), missing customer (404), <=$100 auto-refund, >$100 guardrail escalation, and LLM error fallback', async () => {
  const h = await startHarness();
  try {
    // 400 validation error
    const badReq = await fetch(`${h.baseUrl}/api/v1/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      body: JSON.stringify({ customerId: 101, orderTotalUsd: -10, message: 'hi' })
    });
    assert.equal(badReq.status, 400);

    // 404 missing customer
    const missingCust = await fetch(`${h.baseUrl}/api/v1/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      body: JSON.stringify({ customerId: 999, orderTotalUsd: 50, message: 'My item arrived broken, refund please.' })
    });
    assert.equal(missingCust.status, 404);

    // <= $100 -> auto-approves refund & emits signed webhook
    const smallRefund = await fetch(`${h.baseUrl}/api/v1/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      body: JSON.stringify({ customerId: 102, orderTotalUsd: 50, message: 'My cable is damaged, please refund.' })
    });
    assert.equal(smallRefund.status, 201);
    const j1 = await smallRefund.json();
    assert.equal(j1.data.triage.recommendedAction, 'AUTO_APPROVE_REFUND');
    assert.equal(j1.data.guardrailApplied, false);
    assert.equal(j1.webhook.delivered, true);

    // > $100 -> guardrail overrides AUTO_APPROVE_REFUND to ESCALATE_HUMAN
    const bigRefund = await fetch(`${h.baseUrl}/api/v1/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      body: JSON.stringify({ customerId: 101, orderTotalUsd: 250, message: 'Monitor arrived broken, refund please.' })
    });
    assert.equal(bigRefund.status, 201);
    const j2 = await bigRefund.json();
    assert.equal(j2.data.triage.recommendedAction, 'ESCALATE_HUMAN');
    assert.equal(j2.data.guardrailApplied, true);

    // Simulated LLM malformed JSON -> safe fallback without crashing
    const malformed = await fetch(`${h.baseUrl}/api/v1/tickets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
        'X-Simulate-Mode': 'malformed_json'
      },
      body: JSON.stringify({ customerId: 101, orderTotalUsd: 40, message: 'Where is my order?' })
    });
    assert.equal(malformed.status, 201);
    const j3 = await malformed.json();
    assert.equal(j3.data.aiOutputValid, false);
    assert.equal(j3.data.triage.recommendedAction, 'ESCALATE_HUMAN');
  } finally {
    await h.close();
  }
});

test('Task 4: PATCH close returns 409 on CLOSED ticket and webhook receiver enforces HMAC-SHA256', async () => {
  const h = await startHarness();
  try {
    const created = await fetch(`${h.baseUrl}/api/v1/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      body: JSON.stringify({ customerId: 101, orderTotalUsd: 250, message: 'Keyboard broken, need help.' })
    });
    const { data: ticket } = await created.json();

    const firstClose = await fetch(`${h.baseUrl}/api/v1/tickets/${ticket.id}/close`, {
      method: 'PATCH',
      headers: { 'X-API-Key': API_KEY }
    });
    assert.equal(firstClose.status, 200);

    const secondClose = await fetch(`${h.baseUrl}/api/v1/tickets/${ticket.id}/close`, {
      method: 'PATCH',
      headers: { 'X-API-Key': API_KEY }
    });
    assert.equal(secondClose.status, 409);

    // Forged webhook signature rejected with 401
    const forgedHook = await fetch(`${h.baseUrl}/api/v1/webhooks/receiver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=deadbeef' },
      body: JSON.stringify({ type: 'ticket.fake' })
    });
    assert.equal(forgedHook.status, 401);

    // Audit log contains verified webhooks
    const auditRes = await fetch(`${h.baseUrl}/api/v1/webhooks/audit`, {
      headers: { 'X-API-Key': API_KEY }
    });
    const auditJson = await auditRes.json();
    assert.ok(auditJson.data.length >= 2);
    assert.equal(auditJson.data[0].verified, true);
  } finally {
    await h.close();
  }
});
