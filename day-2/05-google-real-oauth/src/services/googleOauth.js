const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

function generatePkcePair() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

function isGoogleConfigured(googleConfig) {
  return (
    Boolean(googleConfig.clientId) &&
    Boolean(googleConfig.clientSecret) &&
    !googleConfig.clientId.startsWith('your-google-client-id') &&
    !googleConfig.clientSecret.startsWith('your-google-client-secret')
  );
}

/**
 * Builds the Google OAuth 2.0 / OIDC authorization URL with PKCE + CSRF state.
 */
function buildGoogleAuthUrl({ googleConfig, redirectUri, state, codeChallenge }) {
  const url = new URL(googleConfig.authUrl);
  url.searchParams.set('client_id', googleConfig.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  // Forces Google to show account chooser & consent screen during live demos
  url.searchParams.set('prompt', 'select_account consent');
  return url.toString();
}

/**
 * Back-channel POST to Google's token endpoint exchanging code + PKCE verifier.
 */
async function exchangeCodeForGoogleTokens({ googleConfig, code, codeVerifier, redirectUri }) {
  const res = await fetch(googleConfig.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: googleConfig.clientId,
      client_secret: googleConfig.clientSecret,
      code,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    })
  });

  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error_description || data.error || `Google token exchange failed (${res.status})`);
    err.statusCode = 502;
    throw err;
  }

  return data;
}

/**
 * Validates key OIDC claims (issuer & audience) on the ID token returned directly over TLS.
 */
function inspectAndValidateIdToken(idToken, expectedClientId) {
  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || !decoded.payload) {
    throw new Error('Google response did not include a valid OIDC id_token');
  }

  const { iss, aud } = decoded.payload;
  const validIssuers = ['https://accounts.google.com', 'accounts.google.com'];
  if (!validIssuers.includes(iss)) {
    throw new Error(`Unexpected ID token issuer: ${iss}`);
  }
  if (aud !== expectedClientId) {
    throw new Error(`ID token audience mismatch: expected ${expectedClientId}, got ${aud}`);
  }

  return {
    header: decoded.header,
    claims: decoded.payload
  };
}

/**
 * Fetches Google OpenID Connect UserInfo using the Google Access Token.
 */
async function fetchGoogleUserInfo({ googleConfig, accessToken }) {
  const res = await fetch(googleConfig.userInfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const profile = await res.json();
  if (!res.ok) {
    const err = new Error(profile.error_description || 'Failed to fetch Google userinfo');
    err.statusCode = 502;
    throw err;
  }
  return profile;
}

module.exports = {
  generatePkcePair,
  isGoogleConfigured,
  buildGoogleAuthUrl,
  exchangeCodeForGoogleTokens,
  inspectAndValidateIdToken,
  fetchGoogleUserInfo
};
