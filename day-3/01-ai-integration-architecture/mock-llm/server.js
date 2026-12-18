const express = require('express');
const crypto = require('node:crypto');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Deterministic OpenAI-compatible Mock LLM Server (/v1/chat/completions).
 * Supports plain completions, JSON mode, and OpenAI Tool Calling (tools + tool_calls)
 * so Modules 1, 5, and 6 run reliably offline.
 */
function createMockLlmApp({ silent = false } = {}) {
  const app = express();
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'mock-openai-compatible-llm' });
  });

  app.post('/v1/chat/completions', async (req, res) => {
    const mode = req.get('X-Simulate-Mode') || 'ok';
    const model = req.body?.model || 'gpt-4o-mini-demo';
    const messages = req.body?.messages || [];
    const tools = req.body?.tools || [];
    const lastMsg = messages[messages.length - 1] || {};
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    const systemMsg = messages.find((m) => m.role === 'system')?.content || '';

    if (!silent) {
      console.log(`[MOCK LLM] POST /v1/chat/completions model=${model} mode=${mode} tools=${tools.length}`);
    }

    if (mode === 'slow') {
      await delay(3500);
    }
    if (mode === 'rate_limit_429') {
      return res.status(429).json({
        error: { message: 'Rate limit exceeded on LLM provider', type: 'rate_limit_error' }
      });
    }
    if (mode === 'error_500') {
      return res.status(500).json({
        error: { message: 'Upstream LLM inference engine error' }
      });
    }

    // Tool-calling Step 2: Tool result already came back as role === 'tool'
    if (Array.isArray(tools) && tools.length > 0 && lastMsg.role === 'tool') {
      let toolResult;
      try {
        toolResult = JSON.parse(lastMsg.content);
      } catch {
        toolResult = { raw: lastMsg.content };
      }

      const finalReply = toolResult.error
        ? `I tried running the CRM action, but it returned an error (${toolResult.status || 'failed'}: ${toolResult.message}). How would you like to proceed?`
        : `CRM check complete: ${JSON.stringify(toolResult)}`;

      return res.status(200).json({
        id: `chatcmpl_${crypto.randomBytes(6).toString('hex')}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: finalReply },
            finish_reason: 'stop'
          }
        ],
        usage: { prompt_tokens: 72, completion_tokens: 40, total_tokens: 112 }
      });
    }

    // Tool-calling Step 1: Agent decides which tool to call from user prompt
    if (Array.isArray(tools) && tools.length > 0) {
      const lower = lastUserMsg.toLowerCase();
      const emailMatch = lastUserMsg.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      const idMatch = lastUserMsg.match(/\bcase\s*#?(\d+)\b/i) || lastUserMsg.match(/\b(\d{1,5})\b/);

      let toolName = 'lookup_customer';
      let args = { email: emailMatch ? emailMatch[0] : 'aarav@acme.com' };

      if (lower.includes('delete') || lower.includes('remove')) {
        toolName = 'delete_support_case';
        args = { caseId: idMatch ? Number(idMatch[1]) : 1 };
      } else if (lower.includes('update') || lower.includes('close') || lower.includes('priority')) {
        toolName = 'update_support_case';
        args = {
          caseId: idMatch ? Number(idMatch[1]) : 1,
          status: lower.includes('close') ? 'CLOSED' : 'IN_PROGRESS',
          resolutionNote: 'Updated via AI Agent tool call'
        };
      } else if (lower.includes('create') || lower.includes('open') || lower.includes('issue') || lower.includes('broken')) {
        toolName = 'create_support_case';
        args = {
          customerId: 101,
          subject: 'Customer reported issue',
          description: lastUserMsg.slice(0, 140),
          priority: lower.includes('urgent') || lower.includes('broken') ? 'HIGH' : 'MEDIUM'
        };
      }

      const callId = `call_${crypto.randomBytes(4).toString('hex')}`;
      return res.status(200).json({
        id: `chatcmpl_${crypto.randomBytes(6).toString('hex')}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: callId,
                  type: 'function',
                  function: {
                    name: toolName,
                    arguments: JSON.stringify(args)
                  }
                }
              ]
            },
            finish_reason: 'tool_calls'
          }
        ],
        usage: { prompt_tokens: 64, completion_tokens: 28, total_tokens: 92 }
      });
    }

    let content;
    if (mode === 'malformed_json') {
      content = 'Sure! Here is the JSON:\n```json\n{ "category": "REFUND", broken_json\n```';
    } else if (
      systemMsg.toLowerCase().includes('triage') ||
      systemMsg.toLowerCase().includes('json') ||
      req.body?.response_format?.type === 'json_object'
    ) {
      const lower = lastUserMsg.toLowerCase();
      const isUrgent =
        lower.includes('damaged') ||
        lower.includes('broken') ||
        lower.includes('wrong') ||
        lower.includes('refund') ||
        lower.includes('never arrived');

      const category = lower.includes('refund') || lower.includes('damaged')
        ? 'REFUND_REQUEST'
        : lower.includes('ship') || lower.includes('where')
          ? 'SHIPPING_STATUS'
          : 'GENERAL_INQUIRY';

      const recommendedAction = category === 'REFUND_REQUEST'
        ? 'AUTO_APPROVE_REFUND'
        : category === 'SHIPPING_STATUS'
          ? 'SEND_STATUS_UPDATE'
          : 'ESCALATE_HUMAN';

      content = JSON.stringify({
        category,
        priority: isUrgent ? 'HIGH' : 'MEDIUM',
        sentiment: isUrgent ? 'NEGATIVE' : 'NEUTRAL',
        recommendedAction,
        customerReply: isUrgent
          ? 'We sincerely apologize for the trouble with your order and are prioritizing your resolution right away.'
          : 'Thank you for reaching out! Here is the latest update on your order.'
      });
    } else {
      content = `AI Order Summary: ${lastUserMsg.slice(0, 140)} — All items verified and ready for customer communication.`;
    }

    return res.status(200).json({
      id: `chatcmpl_${crypto.randomBytes(6).toString('hex')}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content },
          finish_reason: 'stop'
        }
      ],
      usage: { prompt_tokens: 48, completion_tokens: 36, total_tokens: 84 }
    });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.MOCK_LLM_PORT) || 4021;
  const app = createMockLlmApp();
  app.listen(port, () => {
    console.log(`Mock OpenAI-Compatible LLM Server listening on http://localhost:${port}/v1`);
    console.log('  Endpoint: POST http://localhost:' + port + '/v1/chat/completions');
  });
}

module.exports = { createMockLlmApp };
