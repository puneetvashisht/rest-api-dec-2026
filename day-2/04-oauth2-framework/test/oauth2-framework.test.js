const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createApp } = require('../src/app');
const { computeS256Challenge } = require('../src/auth-server/oauthServer');

async function withApp(fn) {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Authorization Code + PKCE flow issues scoped tokens and blocks wrong code_verifier', async () => {
  await withApp(async (baseUrl) => {
    const verifier = crypto.randomBytes(24).toString('base64url');
    const challenge = computeS256Challenge(verifier);

    const authUrl = new URL(`${baseUrl}/oauth/authorize`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', 'web-portal-client');
    authUrl.searchParams.set('redirect_uri', 'http://localhost:3014/client/callback');
    authUrl.searchParams.set('scope', 'orders:read');
    authUrl.searchParams.set('state', 'csrf-123');
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('auto_approve', 'true');

    const authRes = await fetch(authUrl, { headers: { Accept: 'application/json' } });
    assert.equal(authRes.status, 200);
    const { code } = await authRes.json();

    // Wrong code_verifier -> rejected
    const badExchange = await fetch(`${baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: 'web-portal-client',
        client_secret: 'portal-secret-xyz',
        redirect_uri: 'http://localhost:3014/client/callback',
        code,
        code_verifier: 'wrong-verifier'
      })
    });
    assert.equal(badExchange.status, 400);

    // Valid code_verifier -> token with ONLY orders:read
    const okExchange = await fetch(`${baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: 'web-portal-client',
        client_secret: 'portal-secret-xyz',
        redirect_uri: 'http://localhost:3014/client/callback',
        code,
        code_verifier: verifier
      })
    });
    assert.equal(okExchange.status, 200);
    const tokens = await okExchange.json();
    assert.equal(tokens.scope, 'orders:read');
    assert.ok(tokens.refresh_token);

    // Resource server: GET succeeds, POST returns 403 insufficient_scope
    const getOrders = await fetch(`${baseUrl}/api/v1/orders`, {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });
    assert.equal(getOrders.status, 200);

    const postOrder = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.access_token}`
      },
      body: JSON.stringify({ customerName: 'Blocked', totalAmount: 10 })
    });
    assert.equal(postOrder.status, 403);
    assert.match(postOrder.headers.get('www-authenticate'), /insufficient_scope/);
  });
});

test('Client Credentials (M2M) flow issues token without refresh_token and passes introspection', async () => {
  await withApp(async (baseUrl) => {
    const tokenRes = await fetch(`${baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        client_id: 'm2m-inventory-worker',
        client_secret: 'worker-secret-999',
        scope: 'orders:read'
      })
    });
    assert.equal(tokenRes.status, 200);
    const tokens = await tokenRes.json();
    assert.equal(tokens.refresh_token, undefined);

    const introspectRes = await fetch(`${baseUrl}/oauth/introspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokens.access_token })
    });
    const introspected = await introspectRes.json();
    assert.equal(introspected.active, true);
    assert.equal(introspected.grant_type, 'client_credentials');
  });
});
