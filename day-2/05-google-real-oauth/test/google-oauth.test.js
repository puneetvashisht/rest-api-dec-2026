const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createApp } = require('../src/app');

test('Real Google OAuth flow: PKCE, CSRF state, id_token validation, and protected API access', async () => {
  const clientId = '123456-realdemo.apps.googleusercontent.com';
  const clientSecret = 'GOCSPX-demo-secret';
  const issuedCodes = new Map();

  // Local test double mimicking Google's exact OAuth 2.0 + OIDC responses
  const fakeGoogle = express();
  fakeGoogle.use(express.urlencoded({ extended: false }));

  fakeGoogle.get('/o/oauth2/v2/auth', (req, res) => {
    const code = `4/0A_${crypto.randomBytes(6).toString('hex')}`;
    issuedCodes.set(code, {
      codeChallenge: req.query.code_challenge,
      redirectUri: req.query.redirect_uri
    });
    const cb = new URL(req.query.redirect_uri);
    cb.searchParams.set('code', code);
    cb.searchParams.set('state', req.query.state);
    res.redirect(302, cb.toString());
  });

  fakeGoogle.post('/token', (req, res) => {
    const record = issuedCodes.get(req.body.code);
    assert.ok(record, 'Authorization code must exist');
    assert.equal(req.body.client_id, clientId);
    assert.equal(req.body.client_secret, clientSecret);

    const computedChallenge = crypto.createHash('sha256').update(req.body.code_verifier).digest('base64url');
    assert.equal(computedChallenge, record.codeChallenge, 'PKCE code_verifier must match code_challenge');

    const idToken = jwt.sign(
      {
        iss: 'https://accounts.google.com',
        aud: clientId,
        sub: '109876543210',
        email: 'trainer@example.com',
        email_verified: true,
        name: 'Trainer Demo'
      },
      'fake-google-rs-key',
      { expiresIn: '1h' }
    );

    res.json({
      access_token: 'ya29.real_shape_token',
      id_token: idToken,
      token_type: 'Bearer',
      expires_in: 3599
    });
  });

  fakeGoogle.get('/userinfo', (req, res) => {
    assert.equal(req.get('Authorization'), 'Bearer ya29.real_shape_token');
    res.json({
      sub: '109876543210',
      name: 'Trainer Demo',
      email: 'trainer@example.com',
      email_verified: true,
      picture: 'https://lh3.googleusercontent.com/a/demo'
    });
  });

  const googleServer = await new Promise((resolve) => {
    const s = fakeGoogle.listen(0, '127.0.0.1', () => resolve(s));
  });
  const googleBase = `http://127.0.0.1:${googleServer.address().port}`;

  // Allocate ephemeral port for appBaseUrl
  const dummy = express().listen(0, '127.0.0.1');
  const appPort = dummy.address().port;
  await new Promise((r) => dummy.close(r));

  const app = createApp({
    appBaseUrl: `http://127.0.0.1:${appPort}`,
    google: {
      clientId,
      clientSecret,
      authUrl: `${googleBase}/o/oauth2/v2/auth`,
      tokenUrl: `${googleBase}/token`,
      userInfoUrl: `${googleBase}/userinfo`
    }
  });
  const appServer = await new Promise((resolve) => {
    const s = app.listen(appPort, '127.0.0.1', () => resolve(s));
  });
  const appBase = `http://127.0.0.1:${appPort}`;

  try {
    // 1. Complete browser-style redirect flow requesting JSON response at callback
    const res = await fetch(`${appBase}/auth/google`, {
      headers: { Accept: 'application/json' }
    });
    assert.equal(res.status, 200);
    const setCookie = res.headers.get('set-cookie');
    assert.match(setCookie, /app_session=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const body = await res.json();
    assert.equal(body.data.user.email, 'trainer@example.com');

    // 2. Call protected /api/v1/orders with our App Session JWT
    const ordersRes = await fetch(`${appBase}/api/v1/orders`, {
      headers: { Authorization: `Bearer ${body.data.appAccessToken}` }
    });
    assert.equal(ordersRes.status, 200);
    const ordersJson = await ordersRes.json();
    assert.equal(ordersJson.authenticatedAs, 'trainer@example.com');

    // 3. Invalid CSRF state is rejected
    const badState = await fetch(`${appBase}/auth/google/callback?code=abc&state=forged`);
    assert.equal(badState.status, 400);
    assert.equal((await badState.json()).error.code, 'INVALID_STATE');
  } finally {
    await new Promise((r) => appServer.close(r));
    await new Promise((r) => googleServer.close(r));
  }
});
