module.exports = {
  port: Number(process.env.PORT) || 3014,
  oauthIssuer: process.env.OAUTH_ISSUER || 'http://localhost:3014',
  oauthSigningSecret: process.env.OAUTH_SIGNING_SECRET || 'dev-oauth2-signing-secret-change-me'
};
