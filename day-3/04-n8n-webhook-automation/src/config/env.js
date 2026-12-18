module.exports = {
  port: Number(process.env.PORT) || 3024,
  n8nWebhookUrl: process.env.N8N_WEBHOOK_URL || 'http://localhost:5678/webhook-test/order-events',
  webhookSecret: process.env.WEBHOOK_SECRET || 'whsec_n8n_demo_secret'
};
