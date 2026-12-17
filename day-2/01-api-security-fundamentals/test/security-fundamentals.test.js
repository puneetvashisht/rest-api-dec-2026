const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

async function withApp(options, fn) {
  const app = createApp({ silent: true, ...options });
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

test('AuthN vs AuthZ: missing credential returns 401; non-owner or non-admin returns 403', async () => {
  await withApp({}, async (baseUrl) => {
    // 401 Unauthenticated
    const noAuth = await fetch(`${baseUrl}/orders/123`);
    assert.equal(noAuth.status, 401);

    // 403 BOLA/IDOR prevented: Alice cannot access Bob's order 124
    const idor = await fetch(`${baseUrl}/orders/124`, {
      headers: { 'X-Demo-Credential': 'alice-cred' }
    });
    assert.equal(idor.status, 403);

    // 200 OK for Alice's own order 123, internalCostCents stripped
    const own = await fetch(`${baseUrl}/orders/123`, {
      headers: { 'X-Demo-Credential': 'alice-cred' }
    });
    assert.equal(own.status, 200);
    const ownJson = await own.json();
    assert.equal(ownJson.data.internalCostCents, undefined);

    // 403 RBAC on admin endpoint for customer Alice, 200 for admin
    const adminDenied = await fetch(`${baseUrl}/admin/audit-summary`, {
      headers: { 'X-Demo-Credential': 'alice-cred' }
    });
    assert.equal(adminDenied.status, 403);

    const adminOk = await fetch(`${baseUrl}/admin/audit-summary`, {
      headers: { 'X-Demo-Credential': 'admin-cred' }
    });
    assert.equal(adminOk.status, 200);
  });
});

test('Mass assignment protection ignores unauthorized totalAmount/status tampering', async () => {
  await withApp({}, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/orders/123`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Demo-Credential': 'alice-cred'
      },
      body: JSON.stringify({
        shippingNote: 'Ring doorbell',
        totalAmount: 0,
        status: 'PAID'
      })
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.shippingNote, 'Ring doorbell');
    assert.equal(json.data.totalAmount, 240);
    assert.equal(json.data.status, 'PENDING');
  });
});

test('HTTPS enforcement (426) and Rate Limiting (429) protect API endpoints', async () => {
  await withApp({ enforceHttps: true, rateLimitMax: 2 }, async (baseUrl) => {
    const httpRejected = await fetch(`${baseUrl}/health`, {
      headers: { 'X-Forwarded-Proto': 'http' }
    });
    assert.equal(httpRejected.status, 426);

    const ok1 = await fetch(`${baseUrl}/health`, { headers: { 'X-Forwarded-Proto': 'https' } });
    assert.equal(ok1.status, 200);
    const limited = await fetch(`${baseUrl}/health`, { headers: { 'X-Forwarded-Proto': 'https' } });
    assert.equal(limited.status, 429);
  });
});
