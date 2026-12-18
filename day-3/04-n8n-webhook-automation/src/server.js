const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 3 Step 4 (Express <-> n8n Webhook Automation) listening on http://localhost:${env.port}`);
  console.log(`  Emitting webhooks to: ${env.n8nWebhookUrl}`);
});
