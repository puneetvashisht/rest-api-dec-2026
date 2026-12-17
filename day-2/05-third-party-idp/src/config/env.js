module.exports = {
  port: Number(process.env.PORT) || 3015,
  mockIdpPort: Number(process.env.MOCK_IDP_PORT) || 4015,
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:3015',
  appJwtSecret: process.env.APP_JWT_SECRET || 'dev-federated-app-jwt-secret-change-me',
  google: {
    authUrl: process.env.GOOGLE_AUTH_URL || 'http://localhost:4015/google/o/oauth2/v2/auth',
    tokenUrl: process.env.GOOGLE_TOKEN_URL || 'http://localhost:4015/google/token',
    userInfoUrl: process.env.GOOGLE_USERINFO_URL || 'http://localhost:4015/google/userinfo',
    clientId: process.env.GOOGLE_CLIENT_ID || 'demo-google-client-id',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'demo-google-client-secret'
  },
  github: {
    authUrl: process.env.GITHUB_AUTH_URL || 'http://localhost:4015/github/login/oauth/authorize',
    tokenUrl: process.env.GITHUB_TOKEN_URL || 'http://localhost:4015/github/login/oauth/access_token',
    userInfoUrl: process.env.GITHUB_USERINFO_URL || 'http://localhost:4015/github/user',
    clientId: process.env.GITHUB_CLIENT_ID || 'demo-github-client-id',
    clientSecret: process.env.GITHUB_CLIENT_SECRET || 'demo-github-client-secret'
  }
};
