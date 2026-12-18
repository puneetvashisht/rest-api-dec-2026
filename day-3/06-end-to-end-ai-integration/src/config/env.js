module.exports = {
  port: Number(process.env.PORT) || 3026,
  apiKey: process.env.API_KEY || 'nice_capstone_key_123',
  webhookSecret: process.env.WEBHOOK_SECRET || 'whsec_capstone_secret',
  n8nCapstoneWebhookUrl:
    process.env.N8N_CAPSTONE_WEBHOOK_URL || 'http://localhost:5678/webhook-test/capstone-inquiry',
  autoRefundMaxUsd: Number(process.env.AUTO_REFUND_MAX_USD) || 200
};
