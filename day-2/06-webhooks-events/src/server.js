const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 2 Step 6 (Webhooks & Event-Driven API) listening on http://localhost:${env.port}`);
  console.log('  - Webhook receiver: POST http://localhost:' + env.port + '/webhooks/payments');
  console.log('  - Delivery audit:   GET  http://localhost:' + env.port + '/api/v1/webhooks/deliveries');
});
