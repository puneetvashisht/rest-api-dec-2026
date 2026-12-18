const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 3 Step 3 (n8n REST Target API) listening on http://localhost:${env.port}/api/v1`);
  console.log(`  API Key: ${env.demoApiKey}`);
  console.log(`  OAuth Client: ${env.oauthClientId} / ${env.oauthClientSecret}`);
});
