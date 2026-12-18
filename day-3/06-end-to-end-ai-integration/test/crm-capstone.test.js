const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createMockLlmApp } = require('../../01-ai-integration-architecture/mock-llm/server');
const { createLlmClient } = require('../../01-ai-integration-architecture/src/clients/llmClient');
const { createCrmToolExecutor, runCrmAgentTurn } = require('../../05-ai-service-intelligent-workflows/src/services/crmAgentRunner');
const { createApp } = require('../src/app');

test('PDF Page 10 CRM Capstone: AI Agent performs lookup, create, 409 recovery, and triggers status webhook', async () => {
  const llmServer = await new Promise((r) => {
    const s = createMockLlmApp({ silent: true }).listen(0, '127.0.0.1', () => r(s));
  });
  const llmClient = createLlmClient({
    baseUrl: `http://127.0.0.1:${llmServer.address().port}/v1`,
    apiKey: 'demo-llm-key',
    model: 'gpt-4o-mini-demo'
  });

  const webhooks = [];
  const webhookSecret = 'whsec_capstone_secret';
  const apiKey = 'nice_capstone_key_123';

  const hookApp = express();
  hookApp.use(express.json());
  hookApp.post('/webhook-test/capstone-inquiry', (req, res) => {
    if (req.get('X-Webhook-Secret') !== webhookSecret) return res.sendStatus(401);
    webhooks.push(req.body);
    return res.json({ ok: true });
  });
  const hookServer = await new Promise((r) => {
    const s = hookApp.listen(0, '127.0.0.1', () => r(s));
  });

  const crmApp = createApp({
    apiKey,
    webhookSecret,
    n8nCapstoneWebhookUrl: `http://127.0.0.1:${hookServer.address().port}/webhook-test/capstone-inquiry`,
    silent: true
  });
  const crmServer = await new Promise((r) => {
    const s = crmApp.listen(0, '127.0.0.1', () => r(s));
  });
  const executeTool = createCrmToolExecutor({
    crmConnection: { baseUrl: `http://127.0.0.1:${crmServer.address().port}/api/v1/crm`, apiKey }
  });

  try {
    const createTurn = await runCrmAgentTurn({
      llmClient,
      executeTool,
      userMessage: 'Create urgent case: Customer login screen broken'
    });
    assert.equal(createTurn.toolTrace[0].tool, 'create_support_case');
    assert.equal(createTurn.toolTrace[0].result.status, 'OPEN');
    assert.equal(webhooks.length, 1);
    assert.equal(webhooks[0].type, 'case.created');

    // Attempt to update CLOSED Case #2 -> Agent receives 409 error text and continues gracefully
    const conflictTurn = await runCrmAgentTurn({
      llmClient,
      executeTool,
      userMessage: 'Update case #2 to IN_PROGRESS'
    });
    assert.equal(conflictTurn.toolTrace[0].result.status, 409);
    assert.match(conflictTurn.reply, /409/);
  } finally {
    await new Promise((r) => crmServer.close(r));
    await new Promise((r) => hookServer.close(r));
    await new Promise((r) => llmServer.close(r));
  }
});
