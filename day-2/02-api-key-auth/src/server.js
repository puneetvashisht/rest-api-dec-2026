const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 2 Step 2 (API Key Auth) listening on http://localhost:${env.port}/api/v1`);
  console.log('Seeded demo keys:');
  console.log('  - Read-Only:  nice_demo_readonly_key_123456');
  console.log('  - Read/Write: nice_demo_readwrite_key_789012');
});
