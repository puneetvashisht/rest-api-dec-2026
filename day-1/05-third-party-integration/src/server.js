const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Step 5 (Third-Party Integration API) listening on http://localhost:${env.port}${env.apiPrefix}`);
  console.log(`  Using Payment Gateway: ${env.paymentApiUrl}`);
  console.log(`  Using FX Rate Service: ${env.fxApiUrl}`);
});
