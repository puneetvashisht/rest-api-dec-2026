const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockLlmApp } = require('../mock-llm/server');
const { createApp } = require('../src/app');

async function withServers(fn) {
  const llmApp = createMockLlmApp({ silent: true });
  const llmServer = await new Promise((resolve) => {
    const s = llmApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const llmPort = llmServer.address().port;

  const app = createApp({
    llmApiBaseUrl: `http://127.0.0.1:${llmPort}/v1`,
    llmTimeoutMs: 500
  });
  const apiServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${apiServer.address().port}/api/v1`;

  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => llmServer.close(resolve));
  }
}

test('Pattern 1: Synchronous AI order summary enrichment succeeds', async () => {
  await withServers(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/orders/123/ai-summary`, { method: 'POST' });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.pattern, 'SYNCHRONOUS_ENRICHMENT');
    assert.match(json.data.summary, /Order #123/);
  });
});

test('Pattern 2: Structured AI ticket triage validates JSON and falls back cleanly on malformed LLM output', async () => {
  await withServers(async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/tickets/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: 123,
        customerMessage: 'My keyboard arrived damaged, please process a refund.'
      })
    });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.data.category, 'REFUND_REQUEST');
    assert.equal(okJson.data.priority, 'HIGH');
    assert.equal(okJson.data.fallbackUsed, false);

    // Malformed LLM output -> safe Zod fallback to ESCALATE_HUMAN
    const badRes = await fetch(`${baseUrl}/tickets/triage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Simulate-Mode': 'malformed_json'
      },
      body: JSON.stringify({
        orderId: 123,
        customerMessage: 'Need help with my order please.'
      })
    });
    assert.equal(badRes.status, 200);
    const badJson = await badRes.json();
    assert.equal(badJson.data.fallbackUsed, true);
    assert.equal(badJson.data.recommendedAction, 'ESCALATE_HUMAN');
  });
});
