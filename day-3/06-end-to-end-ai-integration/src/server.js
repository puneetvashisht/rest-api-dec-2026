const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 3 Step 6 (End-to-End AI Integration Capstone) listening on http://localhost:${env.port}/api/v1`);
  console.log(`  API Key: ${env.apiKey}`);
  console.log(`  Target n8n Webhook: ${env.n8nCapstoneWebhookUrl}`);
});
