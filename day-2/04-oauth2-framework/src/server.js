const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 2 Step 4 (OAuth 2.0 Framework) listening on http://localhost:${env.port}`);
  console.log('  - Authorization Server: /oauth/authorize, /oauth/token, /oauth/introspect');
  console.log('  - Resource Server:      /api/v1/orders (scopes: orders:read, orders:write)');
});
