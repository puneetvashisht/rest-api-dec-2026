const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Real Google OAuth 2.0 + OIDC App listening on ${env.appBaseUrl}`);
  console.log(`  Open in browser: ${env.appBaseUrl}`);
  console.log(`  Redirect URI:    ${env.appBaseUrl}/auth/google/callback`);
});
