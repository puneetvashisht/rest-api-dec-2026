const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 3 Step 1 (AI Integration Architecture) listening on http://localhost:${env.port}/api/v1`);
  console.log(`  Using LLM API: ${env.llmApiBaseUrl}`);
});
