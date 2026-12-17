const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

async function withApp(options, fn) {
  const app = createApp(options);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('JWT login, Bearer access verification, tamper detection, and RBAC', async () => {
  await withApp({}, async (baseUrl) => {
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'Password123!' })
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);

    const { data } = await loginRes.json();
    assert.ok(data.accessToken.split('.').length === 3);

    // Valid Bearer JWT -> 200 (sees only Alice's order)
    const ordersRes = await fetch(`${baseUrl}/orders`, {
      headers: { Authorization: `Bearer ${data.accessToken}` }
    });
    assert.equal(ordersRes.status, 200);
    const ordersJson = await ordersRes.json();
    assert.equal(ordersJson.data.length, 1);

    // Customer accessing admin route -> 403
    const adminRes = await fetch(`${baseUrl}/admin/reports`, {
      headers: { Authorization: `Bearer ${data.accessToken}` }
    });
    assert.equal(adminRes.status, 403);

    // Tampered JWT signature -> 403 INVALID_TOKEN
    const tampered = `${data.accessToken.slice(0, -4)}XXXX`;
    const tamperedRes = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: `Bearer ${tampered}` }
    });
    assert.equal(tamperedRes.status, 403);
  });
});

test('Expired access token returns 401 TOKEN_EXPIRED and refresh rotation detects reuse', async () => {
  await withApp({ jwtAccessExpiresIn: '1ms' }, async (baseUrl) => {
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'Password123!' })
    });
    const { data } = await loginRes.json();

    await new Promise((r) => setTimeout(r, 25));

    // Expired access token -> 401
    const expiredRes = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: `Bearer ${data.accessToken}` }
    });
    assert.equal(expiredRes.status, 401);
    const expiredJson = await expiredRes.json();
    assert.equal(expiredJson.error.code, 'TOKEN_EXPIRED');

    // Rotate refresh token once -> succeeds, returns refreshToken2
    const refresh1 = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: data.refreshToken })
    });
    assert.equal(refresh1.status, 200);
    const rotated1 = await refresh1.json();

    // Replay old refreshToken1 -> reuse detection revokes entire token family!
    const replay = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: data.refreshToken })
    });
    assert.equal(replay.status, 403);
    const replayJson = await replay.json();
    assert.equal(replayJson.error.code, 'REFRESH_TOKEN_REUSE_DETECTED');

    // Even the newer refreshToken2 from the same family is now revoked!
    const afterRevoke = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rotated1.data.refreshToken })
    });
    assert.equal(afterRevoke.status, 403);
    const afterJson = await afterRevoke.json();
    assert.equal(afterJson.error.code, 'TOKEN_FAMILY_REVOKED');
  });
});
