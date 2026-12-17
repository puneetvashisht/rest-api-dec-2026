const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 2 Step 1 (API Security Fundamentals) listening on http://localhost:${env.port}/api/v1`);
});
