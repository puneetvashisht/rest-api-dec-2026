module.exports = {
  port: Number(process.env.PORT) || 3023,
  demoApiKey: process.env.DEMO_API_KEY || 'nice_n8n_demo_key_123',
  oauthClientId: process.env.OAUTH_CLIENT_ID || 'n8n-workflow-client',
  oauthClientSecret: process.env.OAUTH_CLIENT_SECRET || 'n8n-secret-456',
  oauthJwtSecret: process.env.OAUTH_JWT_SECRET || 'dev-day3-oauth-secret-change-me'
};
