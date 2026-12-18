const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { z } = require('zod');
const env = require('./config/env');
const { createLlmClient } = require('./clients/llmClient');

const triageInputSchema = z.object({
  orderId: z.number().int().positive(),
  customerMessage: z.string().min(5).max(1000)
});

const triageOutputSchema = z.object({
  category: z.enum(['REFUND_REQUEST', 'SHIPPING_STATUS', 'GENERAL_INQUIRY']),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  sentiment: z.enum(['NEGATIVE', 'NEUTRAL', 'POSITIVE']),
  recommendedAction: z.enum(['AUTO_APPROVE_REFUND', 'SEND_STATUS_UPDATE', 'ESCALATE_HUMAN']),
  customerReply: z.string().min(5)
});

function createApp({
  llmApiBaseUrl = env.llmApiBaseUrl,
  llmApiKey = env.llmApiKey,
  llmModel = env.llmModel,
  llmTimeoutMs = env.llmTimeoutMs
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  const llm = createLlmClient({
    baseUrl: llmApiBaseUrl,
    apiKey: llmApiKey,
    model: llmModel,
    timeoutMs: llmTimeoutMs
  });

  const orders = new Map([
    [
      123,
      {
        id: 123,
        customerName: 'Aarav Mehta',
        status: 'CONFIRMED',
        totalAmount: 240,
        items: [{ name: 'Mechanical Keyboard', quantity: 2, unitPrice: 120 }]
      }
    ],
    [
      124,
      {
        id: 124,
        customerName: 'Priya Nair',
        status: 'SHIPPED',
        totalAmount: 85,
        items: [{ name: 'USB-C Dock', quantity: 1, unitPrice: 85 }]
      }
    ]
  ]);

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'ai-integration-architecture', llmModel } });
  });

  // Pattern 1: Synchronous Request-Response AI Enrichment
  app.post('/api/v1/orders/:orderId/ai-summary', async (req, res, next) => {
    try {
      const order = orders.get(Number(req.params.orderId));
      if (!order) {
        return res.status(404).json({ status: 'error', error: { message: 'Order not found' } });
      }

      const completion = await llm.chatCompletion({
        systemPrompt: 'You summarize enterprise e-commerce orders concisely for customer support agents.',
        userPrompt: `Order #${order.id} for ${order.customerName}, status ${order.status}, total $${order.totalAmount}.`,
        simulateMode: req.get('X-Simulate-Mode')
      });

      return res.json({
        status: 'success',
        pattern: 'SYNCHRONOUS_ENRICHMENT',
        data: {
          orderId: order.id,
          summary: completion.content,
          model: completion.model,
          usage: completion.usage
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  // Pattern 2: Structured JSON Classification + Schema Validation
  app.post('/api/v1/tickets/triage', async (req, res, next) => {
    try {
      const parsedInput = triageInputSchema.safeParse(req.body);
      if (!parsedInput.success) {
        return res.status(400).json({ status: 'error', error: { code: 'BAD_REQUEST', details: parsedInput.error.issues } });
      }

      const { orderId, customerMessage } = parsedInput.data;
      const order = orders.get(orderId);
      if (!order) {
        return res.status(404).json({ status: 'error', error: { message: `Order ${orderId} not found` } });
      }

      const completion = await llm.chatCompletion({
        systemPrompt:
          'You are an order support triage classifier. Return valid JSON with keys: category, priority, sentiment, recommendedAction, customerReply.',
        userPrompt: `Order #${order.id} ($${order.totalAmount}, status=${order.status}). Customer says: "${customerMessage}"`,
        jsonMode: true,
        simulateMode: req.get('X-Simulate-Mode')
      });

      let parsedAi;
      try {
        parsedAi = triageOutputSchema.parse(JSON.parse(completion.content));
      } catch {
        // Deterministic fallback if LLM returns malformed JSON
        return res.status(200).json({
          status: 'success',
          pattern: 'STRUCTURED_TRIAGE_FALLBACK',
          data: {
            orderId,
            category: 'GENERAL_INQUIRY',
            priority: 'MEDIUM',
            sentiment: 'NEUTRAL',
            recommendedAction: 'ESCALATE_HUMAN',
            customerReply: 'Thank you for contacting support. A specialist will review your request shortly.',
            fallbackUsed: true
          }
        });
      }

      return res.status(200).json({
        status: 'success',
        pattern: 'STRUCTURED_TRIAGE',
        data: {
          orderId,
          ...parsedAi,
          fallbackUsed: false
        }
      });
    } catch (err) {
      return next(err);
    }
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({
      status: 'error',
      error: { message: err.message }
    });
  });

  return app;
}

module.exports = { createApp };
