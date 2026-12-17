const crypto = require('node:crypto');

const BASE_URL = process.env.OAUTH_BASE_URL || 'http://localhost:3014';

async function main() {
  // 1. Client generates PKCE code_verifier & S256 code_challenge + CSRF state
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const state = crypto.randomBytes(12).toString('hex');

  console.log('1) Generated PKCE pair + CSRF state:');
  console.log({ codeVerifier, codeChallenge, state });

  // 2. Authorization Code request (simulates user clicking Approve)
  const authUrl = new URL(`${BASE_URL}/oauth/authorize`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', 'web-portal-client');
  authUrl.searchParams.set('redirect_uri', 'http://localhost:3014/client/callback');
  authUrl.searchParams.set('scope', 'orders:read orders:write');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('auto_approve', 'true');

  const authRes = await fetch(authUrl, { headers: { Accept: 'application/json' } });
  const { code, state: returnedState } = await authRes.json();
  if (returnedState !== state) throw new Error('CSRF state mismatch!');
  console.log('\n2) Received single-use Authorization Code:', code);

  // 3. Back-channel exchange code + code_verifier for tokens
  const tokenRes = await fetch(`${BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: 'web-portal-client',
      client_secret: 'portal-secret-xyz',
      redirect_uri: 'http://localhost:3014/client/callback',
      code,
      code_verifier: codeVerifier
    })
  });
  const tokens = await tokenRes.json();
  console.log('\n3) Exchanged code for Access + Refresh tokens:', tokens);

  // 4. Call Resource Server with Bearer access_token
  const ordersRes = await fetch(`${BASE_URL}/api/v1/orders`, {
    headers: { Authorization: `Bearer ${tokens.access_token}` }
  });
  console.log('\n4) Protected GET /api/v1/orders response:', await ordersRes.json());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
