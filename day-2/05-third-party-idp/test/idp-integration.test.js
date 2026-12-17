const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockIdpApp } = require('../mock-idp/server');
const { createApp } = require('../src/app');

async function withIdpAndApp(fn) {
  const idpApp = createMockIdpApp({ silent: true });
  const idpServer = await new Promise((resolve) => {
    const s = idpApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const idpBase = `http://127.0.0.1:${idpServer.address().port}`;

  // Start app once we know its own port for redirect_uri
  let appBase = '';
  const app = createApp({
    appBaseUrl: 'http://127.0.0.1:0', // replaced dynamically below via dynamic router? Let's bind first or pass helper
    google: {
      authUrl: `${idpBase}/google/o/oauth2/v2/auth`,
      tokenUrl: `${idpBase}/google/token`,
      userInfoUrl: `${idpBase}/google/userinfo`,
      clientId: 'demo-google-client-id',
      clientSecret: 'demo-google-client-secret'
    },
    github: {
      authUrl: `${idpBase}/github/login/oauth/authorize`,
      tokenUrl: `${idpBase}/github/login/oauth/access_token`,
      userInfoUrl: `${idpBase}/github/user`,
      clientId: 'demo-github-client-id',
      clientSecret: 'demo-github-client-secret'
    }
  });
  // Actually let's listen first to get port, or create app with known port? Let's allocate port via appServer:
  const appServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  appBase = `http://127.0.0.1:${appServer.address().port}`;

  // Recreate listener? No, even cleaner: close and re-create? No, we can bind a dummy server to grab an ephemeral port or let's rewrite this cleanly!
  await new Promise((resolve) => appServer.close(resolve));

  const configuredApp = createApp({
    appBaseUrl: appBase,
    google: {
      authUrl: `${idpBase}/google/o/oauth2/v2/auth`,
      tokenUrl: `${idpBase}/google/token`,
      userInfoUrl: `${idpBase}/google/userinfo`,
      clientId: 'demo-google-client-id',
      clientSecret: 'demo-google-client-secret'
    },
    github: {
      authUrl: `${idpBase}/github/login/oauth/authorize`,
      tokenUrl: `${idpBase}/github/login/oauth/access_token`,
      userInfoUrl: `${idpBase}/github/user`,
      clientId: 'demo-github-client-id',
      clientSecret: 'demo-github-client-secret'
    }
  });
  const finalServer = await new Promise((resolve) => {
    const s = configuredApp.listen(Number(new URL(appBase).port), '127.0.0.1', () => resolve(s));
  });

  try {
    await fn(appBase);
  } finally {
    await new Promise((resolve) => finalServer.close(resolve));
    await new Promise((resolve) => idpServer.close(resolve));
  }
}

test('Google OAuth 2.0 / OIDC login exchanges code, fetches profile, and issues app JWT', async () => {
  await withIdpAndApp(async (appBase) => {
    const loginRes = await fetch(`${appBase}/auth/google?auto_approve=true`);
    assert.equal(loginRes.status, 200);
    const body = await loginRes.json();
    assert.equal(body.data.user.provider, 'google');
    assert.equal(body.data.user.email, 'aarav.google@example.com');

    const meRes = await fetch(`${appBase}/api/v1/me`, {
      headers: { Authorization: `Bearer ${body.data.appAccessToken}` }
    });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.data.provider, 'google');
  });
});

test('GitHub OAuth 2.0 login exchanges code, fetches user profile, and blocks invalid CSRF state', async () => {
  await withIdpAndApp(async (appBase) => {
    const loginRes = await fetch(`${appBase}/auth/github?auto_approve=true`);
    assert.equal(loginRes.status, 200);
    const body = await loginRes.json();
    assert.equal(body.data.user.provider, 'github');
    assert.equal(body.data.user.email, 'priya.github@example.com');

    // Invalid CSRF state -> 400 INVALID_STATE
    const csrfFail = await fetch(`${appBase}/auth/github/callback?code=fake&state=tampered-state`);
    assert.equal(csrfFail.status, 400);
    const csrfJson = await csrfFail.json();
    assert.equal(csrfJson.error.code, 'INVALID_STATE');
  });
});
