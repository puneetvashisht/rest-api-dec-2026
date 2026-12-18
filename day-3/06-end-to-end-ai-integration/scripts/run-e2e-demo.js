const express = require('express');
const { createMockLlmApp } = require('../../01-ai-integration-architecture/mock-llm/server');
const { createApp } = require('../src/app');

/**
 * Self-contained End-to-End Demo Runner:
 * Spins up Mock LLM + simulated n8n workflow engine + Capstone Express API
 * and runs two inquiries ($85 auto-approved refund vs $240 guardrail escalation).
 */
async function main() {
  const llmServer = await new Promise((resolve) => {
    const s = createMockLlmApp({ silent: true }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const llmUrl = `http://127.0.0.1:${llmServer.address().port}/v1/chat/completions`;

  const apiKey = 'nice_capstone_key_123';
  const webhookSecret = 'whsec_capstone_secret';
  let capstoneBaseUrl = '';

  // Simulates n8n Workflow 08 executing upon webhook trigger
  const simN8n = express();
  simN8n.use(express.json());
  simN8n.post('/webhook-test/capstone-inquiry', async (req, res) => {
    if (req.get('X-Webhook-Secret') !== webhookSecret) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const inquiry = req.body.data;

    // 1. Enrich order context via authenticated GET
    const orderRes = await fetch(`${capstoneBaseUrl}/api/v1/orders/${inquiry.orderId}`, {
      headers: { 'X-API-Key': apiKey }
    });
    const { data: order } = await orderRes.json();

    // 2. Call LLM
    const llmRes = await fetch(llmUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini-demo',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Return JSON triage.' },
          { role: 'user', content: `Order #${order.id} ($${order.totalAmount}). Message: ${inquiry.message}` }
        ]
      })
    });
    const llmJson = await llmRes.json();
    const decision = JSON.parse(llmJson.choices[0].message.content);

    // 3. Apply $200 policy guardrail
    let guardrailApplied = false;
    let guardrailReason = null;
    if (decision.recommendedAction === 'AUTO_APPROVE_REFUND' && order.totalAmount > 200) {
      decision.recommendedAction = 'ESCALATE_HUMAN';
      guardrailApplied = true;
      guardrailReason = `Order $${order.totalAmount} exceeds $200 auto-refund threshold`;
    }

    // 4. Persist resolution back to Express
    await fetch(`${capstoneBaseUrl}/api/v1/support/inquiries/${inquiry.id}/resolution`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({ ...decision, guardrailApplied, guardrailReason })
    });

    return res.json({ processed: true });
  });

  const n8nServer = await new Promise((resolve) => {
    const s = simN8n.listen(0, '127.0.0.1', () => resolve(s));
  });
  const n8nWebhookUrl = `http://127.0.0.1:${n8nServer.address().port}/webhook-test/capstone-inquiry`;

  const capstoneApp = createApp({ apiKey, webhookSecret, n8nCapstoneWebhookUrl: n8nWebhookUrl, silent: true });
  const capstoneServer = await new Promise((resolve) => {
    const s = capstoneApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  capstoneBaseUrl = `http://127.0.0.1:${capstoneServer.address().port}`;

  try {
    console.log('--- Case 1: $85 damaged item -> Auto-Approved Refund ---');
    const c1 = await fetch(`${capstoneBaseUrl}/api/v1/support/inquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        orderId: 124,
        customerEmail: 'priya@example.com',
        message: 'My USB-C Dock arrived damaged, please issue a refund.'
      })
    });
    const j1 = await c1.json();
    const final1 = await (await fetch(`${capstoneBaseUrl}/api/v1/support/inquiries/${j1.data.id}`, {
      headers: { 'X-API-Key': apiKey }
    })).json();
    console.log(JSON.stringify(final1.data, null, 2));

    console.log('\n--- Case 2: $240 damaged item -> Guardrail Escalates to Human ---');
    const c2 = await fetch(`${capstoneBaseUrl}/api/v1/support/inquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        orderId: 123,
        customerEmail: 'aarav@example.com',
        message: 'My Mechanical Keyboard is broken, please refund.'
      })
    });
    const j2 = await c2.json();
    const final2 = await (await fetch(`${capstoneBaseUrl}/api/v1/support/inquiries/${j2.data.id}`, {
      headers: { 'X-API-Key': apiKey }
    })).json();
    console.log(JSON.stringify(final2.data, null, 2));
  } finally {
    await new Promise((r) => capstoneServer.close(r));
    await new Promise((r) => n8nServer.close(r));
    await new Promise((r) => llmServer.close(r));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
