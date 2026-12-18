const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { createLlmClient } = require('../../01-ai-integration-architecture/src/clients/llmClient');
const { parseAndValidateAiOutput, sanitizeUserInput } = require('./services/aiGuardrails');
const { createCrmToolExecutor, runCrmAgentTurn } = require('./services/crmAgentRunner');

function createApp({
  llmApiBaseUrl = env.llmApiBaseUrl,
  llmApiKey = env.llmApiKey,
  llmModel = env.llmModel
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  const llm = createLlmClient({
    baseUrl: llmApiBaseUrl,
    apiKey: llmApiKey,
    model: llmModel,
    timeoutMs: 3000
  });

  // Simulated Connection secret (kept out of LLM prompts & tool schemas!)
  const executeCrmTool = createCrmToolExecutor({
    crmConnection: { apiKey: 'conn_secret_never_seen_by_llm' }
  });

  const orders = new Map([
    [123, { id: 123, customerName: 'Aarav Mehta', status: 'CONFIRMED', totalAmount: 240, trackingId: null }],
    [124, { id: 124, customerName: 'Priya Nair', status: 'SHIPPED', totalAmount: 85, trackingId: 'TRK-IN-99421' }]
  ]);

  // Tool function invoked by the AI Agent workflow to ground LLM answers in real data
  function lookupOrderTool(orderId) {
    return orders.get(Number(orderId)) || null;
  }

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'ai-intelligent-workflows' } });
  });

  // Agent / Tool-Calling Endpoint: extracts orderId, runs lookupOrderTool, prompts LLM, validates output
  app.post('/api/v1/agent/resolve-inquiry', async (req, res) => {
    const rawMessage = req.body?.message;
    if (!rawMessage || typeof rawMessage !== 'string') {
      return res.status(400).json({ status: 'error', error: { message: 'message string is required' } });
    }

    const safeMessage = sanitizeUserInput(rawMessage);
    const idMatch = safeMessage.match(/\b(\d{3,6})\b/);
    const orderId = req.body?.orderId ? Number(req.body.orderId) : idMatch ? Number(idMatch[1]) : null;

    const toolTrace = [];
    let orderContext = null;
    if (orderId) {
      orderContext = lookupOrderTool(orderId);
      toolTrace.push({
        tool: 'lookupOrderTool',
        input: { orderId },
        output: orderContext ? { found: true, status: orderContext.status, trackingId: orderContext.trackingId } : { found: false }
      });
    }

    const systemPrompt =
      'You are an intelligent customer support triage agent. Return strict JSON with keys: category, priority, sentiment, recommendedAction, customerReply.';
    const userPrompt = [
      `Customer Message: """${safeMessage}"""`,
      orderContext
        ? `Tool Context (lookupOrderTool): Order #${orderContext.id}, status=${orderContext.status}, total=$${orderContext.totalAmount}, tracking=${orderContext.trackingId || 'none'}.`
        : 'Tool Context: No matching order found.'
    ].join('\n');

    try {
      const completion = await llm.chatCompletion({
        systemPrompt,
        userPrompt,
        jsonMode: true,
        simulateMode: req.get('X-Simulate-Mode')
      });

      const validation = parseAndValidateAiOutput(completion.content);
      return res.status(200).json({
        status: 'success',
        data: {
          orderId,
          toolTrace,
          aiOutputValid: validation.valid,
          ...(validation.valid ? validation.data : { ...validation.fallback, validationError: validation.error })
        }
      });
    } catch (err) {
      // Resilient workflow fallback if LLM times out or returns 429/500
      return res.status(200).json({
        status: 'success',
        data: {
          orderId,
          toolTrace,
          aiOutputValid: false,
          upstreamFallback: true,
          upstreamError: err.message,
          category: 'GENERAL_INQUIRY',
          priority: 'HIGH',
          recommendedAction: 'ESCALATE_HUMAN',
          customerReply: 'Our automated assistant is temporarily busy; your ticket has been escalated to a support agent.'
        }
      });
    }
  });

  // Multi-tool CRM Copilot (PDF Pages 9–10): Agent selects tool, Connection injects secret, tool errors continue conversation
  app.post('/api/v1/agent/crm-copilot', async (req, res) => {
    const rawMessage = req.body?.message;
    if (!rawMessage || typeof rawMessage !== 'string') {
      return res.status(400).json({ status: 'error', error: { message: 'message string is required' } });
    }
    try {
      const outcome = await runCrmAgentTurn({
        llmClient: llm,
        executeTool: executeCrmTool,
        userMessage: sanitizeUserInput(rawMessage),
        simulateMode: req.get('X-Simulate-Mode')
      });
      return res.status(200).json({ status: 'success', data: outcome });
    } catch (err) {
      return res.status(200).json({
        status: 'success',
        data: {
          upstreamFallback: true,
          reply: `Temporary AI error (${err.message}). Escalating your CRM request to an agent.`,
          toolTrace: []
        }
      });
    }
  });

  return app;
}

module.exports = { createApp };
