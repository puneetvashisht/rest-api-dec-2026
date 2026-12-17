module.exports = {
  port: Number(process.env.PORT) || 3018,
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:3018',
  appJwtSecret: process.env.APP_JWT_SECRET || 'dev-google-oauth-session-secret-change-me',
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    authUrl: process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    userInfoUrl: process.env.GOOGLE_USERINFO_URL || 'https://openidconnect.googleapis.com/v1/userinfo'
  }
};
