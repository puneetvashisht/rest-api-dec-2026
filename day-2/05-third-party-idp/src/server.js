const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 2 Step 5 (Third-Party IdP App) listening on http://localhost:${env.port}`);
  console.log(`  - Login with Google: http://localhost:${env.port}/auth/google`);
  console.log(`  - Login with GitHub: http://localhost:${env.port}/auth/github`);
});
