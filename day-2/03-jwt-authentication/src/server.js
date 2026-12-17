const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Day 2 Step 3 (JWT Auth & Refresh Rotation) listening on http://localhost:${env.port}/api/v1`);
  console.log('Demo accounts:');
  console.log('  - alice@example.com / Password123! (role: customer)');
  console.log('  - admin@example.com / AdminPass123! (role: admin)');
});
