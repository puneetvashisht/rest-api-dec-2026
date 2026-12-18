const { z } = require('zod');

const aiDecisionSchema = z.object({
  category: z.enum(['REFUND_REQUEST', 'SHIPPING_STATUS', 'GENERAL_INQUIRY']),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  sentiment: z.enum(['NEGATIVE', 'NEUTRAL', 'POSITIVE']),
  recommendedAction: z.enum(['AUTO_APPROVE_REFUND', 'SEND_STATUS_UPDATE', 'ESCALATE_HUMAN']),
  customerReply: z.string().min(5)
});

/**
 * Strips common markdown code fences (```json ... ```) before JSON.parse,
 * then enforces strict Zod schema validation with deterministic fallback.
 */
function parseAndValidateAiOutput(rawContent) {
  const cleaned = String(rawContent || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    const validated = aiDecisionSchema.parse(parsed);
    return { valid: true, data: validated };
  } catch (err) {
    return {
      valid: false,
      error: err.message,
      fallback: {
        category: 'GENERAL_INQUIRY',
        priority: 'MEDIUM',
        sentiment: 'NEUTRAL',
        recommendedAction: 'ESCALATE_HUMAN',
        customerReply: 'We have logged your inquiry and a support specialist will follow up shortly.'
      }
    };
  }
}

/**
 * Sanitizes untrusted user input before interpolating into a prompt template.
 */
function sanitizeUserInput(text) {
  return String(text || '')
    .replace(/[<>]/g, '')
    .slice(0, 600)
    .trim();
}


module.exports = { aiDecisionSchema, parseAndValidateAiOutput, sanitizeUserInput };
