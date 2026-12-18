const { createMockLlmApp } = require('../mock-llm/server');
const { createLlmClient } = require('../src/clients/llmClient');

/**
 * Demonstrates PDF Day 3 Topic 1:
 * "How an AI agent decides to call an API (tool calling) and uses the result"
 * (Mirrors Cognigy AI Agent -> Tool execution -> result returned to Agent as text).
 */
async function main() {
  const llmServer = await new Promise((resolve) => {
    const s = createMockLlmApp({ silent: true }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${llmServer.address().port}/v1`;
  const llm = createLlmClient({ baseUrl, apiKey: 'demo-llm-key', model: 'gpt-4o-mini-demo' });

  const tools = [
    {
      type: 'function',
      function: {
        name: 'lookup_customer',
        description: 'Look up a CRM customer profile by email address.',
        parameters: {
          type: 'object',
          properties: { email: { type: 'string' } },
          required: ['email']
        }
      }
    }
  ];

  try {
    const messages = [
      { role: 'system', content: 'You are a CRM assistant. Use tools when needed.' },
      { role: 'user', content: 'Can you look up customer aarav@acme.com in our CRM?' }
    ];

    // Turn 1: LLM decides to invoke lookup_customer
    const step1 = await llm.chatWithTools({ messages, tools });
    console.log('1) LLM decided to call tool:', JSON.stringify(step1.message.tool_calls, null, 2));

    // Turn 2: App executes the API call (using Connection secret, hidden from LLM) and returns text
    const toolCall = step1.message.tool_calls[0];
    const crmResult = { id: 101, name: 'Aarav Mehta', email: 'aarav@acme.com', tier: 'ENTERPRISE' };
    messages.push(step1.message);
    messages.push({ role: 'tool', tool_call_id: toolCall.id, content: JSON.stringify(crmResult) });

    // Turn 3: LLM reads the tool result as text and writes the final response
    const step2 = await llm.chatWithTools({ messages, tools });
    console.log('\n2) Final AI Agent answer using tool output:\n', step2.message.content);
  } finally {
    await new Promise((r) => llmServer.close(r));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
