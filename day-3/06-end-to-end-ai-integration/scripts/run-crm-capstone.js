const express = require('express');
const { createMockLlmApp } = require('../../01-ai-integration-architecture/mock-llm/server');
const { createLlmClient } = require('../../01-ai-integration-architecture/src/clients/llmClient');
const { createCrmToolExecutor, runCrmAgentTurn } = require('../../05-ai-service-intelligent-workflows/src/services/crmAgentRunner');
const { createApp } = require('../src/app');

/**
 * Runs the PDF Page 10 CRM Capstone end-to-end:
 * AI Agent -> CRM HTTP Tools (hidden X-API-Key Connection) -> Authenticated CRM API
 * -> Status-Update Webhook -> Tool Error Handling (409 on CLOSED Case #2).
 */
async function main() {
  const llmServer = await new Promise((r) => {
    const s = createMockLlmApp({ silent: true }).listen(0, '127.0.0.1', () => r(s));
  });
  const llmUrl = `http://127.0.0.1:${llmServer.address().port}/v1`;
  const llmClient = createLlmClient({ baseUrl: llmUrl, apiKey: 'demo-llm-key', model: 'gpt-4o-mini-demo' });

  const receivedWebhooks = [];
  const webhookSecret = 'whsec_capstone_secret';
  const apiKey = 'nice_capstone_key_123';

  const webhookTarget = express();
  webhookTarget.use(express.json());
  webhookTarget.post('/webhook-test/capstone-inquiry', (req, res) => {
    if (req.get('X-Webhook-Secret') !== webhookSecret) return res.sendStatus(401);
    receivedWebhooks.push(req.body);
    return res.json({ received: true });
  });
  const hookServer = await new Promise((r) => {
    const s = webhookTarget.listen(0, '127.0.0.1', () => r(s));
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
  const crmBaseUrl = `http://127.0.0.1:${crmServer.address().port}/api/v1/crm`;

  const executeTool = createCrmToolExecutor({
    crmConnection: { baseUrl: crmBaseUrl, apiKey }
  });

  try {
    console.log('1) AI Agent looks up customer aarav@acme.com:');
    console.log(await runCrmAgentTurn({ llmClient, executeTool, userMessage: 'Lookup customer aarav@acme.com' }));

    console.log('\n2) AI Agent creates a support case (and CRM emits status webhook):');
    console.log(await runCrmAgentTurn({ llmClient, executeTool, userMessage: 'Create urgent case: VPN broken for EU team' }));

    console.log('\n3) AI Agent updates CLOSED Case #2 -> receives 409 error cleanly and continues:');
    console.log(await runCrmAgentTurn({ llmClient, executeTool, userMessage: 'Update case #2 status to IN_PROGRESS' }));

    console.log('\n4) Status webhooks received by listener:', receivedWebhooks.map((e) => e.type));
  } finally {
    await new Promise((r) => crmServer.close(r));
    await new Promise((r) => hookServer.close(r));
    await new Promise((r) => llmServer.close(r));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
