const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createMockLlmApp } = require('../../01-ai-integration-architecture/mock-llm/server');
const { createApp } = require('../src/app');
const { parseAndValidateAiOutput } = require('../src/services/aiGuardrails');

test('parseAndValidateAiOutput strips markdown fences and falls back on malformed JSON', () => {
  const validFenced = parseAndValidateAiOutput(
    '```json\n{"category":"SHIPPING_STATUS","priority":"MEDIUM","sentiment":"NEUTRAL","recommendedAction":"SEND_STATUS_UPDATE","customerReply":"Your order shipped!"}\n```'
  );
  assert.equal(validFenced.valid, true);
  assert.equal(validFenced.data.recommendedAction, 'SEND_STATUS_UPDATE');

  const broken = parseAndValidateAiOutput('not json at all');
  assert.equal(broken.valid, false);
  assert.equal(broken.fallback.recommendedAction, 'ESCALATE_HUMAN');
});

test('Agent tool-calling workflow looks up order 124 and falls back safely on LLM 500', async () => {
  const llmApp = createMockLlmApp({ silent: true });
  const llmServer = await new Promise((resolve) => {
    const s = llmApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const llmPort = llmServer.address().port;

  const app = createApp({ llmApiBaseUrl: `http://127.0.0.1:${llmPort}/v1` });
  const apiServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${apiServer.address().port}/api/v1`;

  try {
    const okRes = await fetch(`${baseUrl}/agent/resolve-inquiry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Where is my order 124? Has it shipped yet?' })
    });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.data.orderId, 124);
    assert.equal(okJson.data.toolTrace[0].tool, 'lookupOrderTool');
    assert.equal(okJson.data.toolTrace[0].output.status, 'SHIPPED');
    assert.equal(okJson.data.aiOutputValid, true);

    // Upstream 500 -> graceful escalation fallback
    const failRes = await fetch(`${baseUrl}/agent/resolve-inquiry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Simulate-Mode': 'error_500' },
      body: JSON.stringify({ message: 'Order 124 damaged!' })
    });
    assert.equal(failRes.status, 200);
    const failJson = await failRes.json();
    assert.equal(failJson.data.upstreamFallback, true);
    assert.equal(failJson.data.recommendedAction, 'ESCALATE_HUMAN');

    // Validate multi-tool CRM Copilot: lookup, create, and 409 CLOSED case failure recovery
    const lookupRes = await fetch(`${baseUrl}/agent/crm-copilot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Please look up customer aarav@acme.com' })
    });
    assert.equal(lookupRes.status, 200);
    const lookupJson = await lookupRes.json();
    assert.equal(lookupJson.data.toolTrace[0].tool, 'lookup_customer');
    assert.equal(lookupJson.data.toolTrace[0].result.tier, 'ENTERPRISE');
    assert.ok(!JSON.stringify(lookupJson).includes('conn_secret_never_seen_by_llm'));

    // Tool failure (409 on CLOSED Case #2) returns error text back to Agent to continue conversation
    const conflictRes = await fetch(`${baseUrl}/agent/crm-copilot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Update case #2 status to IN_PROGRESS' })
    });
    assert.equal(conflictRes.status, 200);
    const conflictJson = await conflictRes.json();
    assert.equal(conflictJson.data.toolTrace[0].tool, 'update_support_case');
    assert.equal(conflictJson.data.toolTrace[0].result.status, 409);
    assert.match(conflictJson.data.reply, /409/);

    // Validate workflow JSON files
    for (const f of ['06-ai-ticket-triage-http-llm.json', '07-n8n-ai-agent-workflow.json', '07b-n8n-langchain-ai-agent.json']) {
      JSON.parse(fs.readFileSync(path.join(__dirname, '../workflows', f), 'utf8'));
    }
  } finally {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => llmServer.close(resolve));
  }
});
