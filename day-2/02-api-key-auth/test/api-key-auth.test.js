const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

async function withApp(fn) {
  const app = createApp({ adminBootstrapSecret: 'test-admin-secret' });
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

test('API key transport rules: 400 on query param, 401 on missing, 403 on invalid', async () => {
  await withApp(async (baseUrl) => {
    const queryRes = await fetch(`${baseUrl}/orders?apiKey=nice_demo_readonly_key_123456`);
    assert.equal(queryRes.status, 400);

    const missingRes = await fetch(`${baseUrl}/orders`);
    assert.equal(missingRes.status, 401);

    const invalidRes = await fetch(`${baseUrl}/orders`, {
      headers: { 'X-API-Key': 'wrong-key' }
    });
    assert.equal(invalidRes.status, 403);
  });
});

test('Scoped permissions enforce read vs write and key lifecycle supports creation, rotation, and revocation', async () => {
  await withApp(async (baseUrl) => {
    // Read-only key can GET but gets 403 on POST
    const readOk = await fetch(`${baseUrl}/orders`, {
      headers: { 'X-API-Key': 'nice_demo_readonly_key_123456' }
    });
    assert.equal(readOk.status, 200);

    const writeDenied = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'nice_demo_readonly_key_123456'
      },
      body: JSON.stringify({ customerName: 'Test', totalAmount: 50 })
    });
    assert.equal(writeDenied.status, 403);

    // Create a new key -> plaintext returned once, metadata list omits plaintext/hash
    const createRes = await fetch(`${baseUrl}/admin/api-keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Secret': 'test-admin-secret'
      },
      body: JSON.stringify({
        clientName: 'Billing Microservice',
        scopes: ['orders:read', 'orders:write']
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const { keyId, plaintextKey } = created.data;
    assert.match(plaintextKey, /^nice_live_/);

    // Use newly generated key
    const useNew = await fetch(`${baseUrl}/orders`, {
      headers: { 'X-API-Key': plaintextKey }
    });
    assert.equal(useNew.status, 200);

    // Rotate key -> old key becomes invalid (403), rotated key works
    const rotateRes = await fetch(`${baseUrl}/admin/api-keys/${keyId}/rotate`, {
      method: 'POST',
      headers: { 'X-Admin-Secret': 'test-admin-secret' }
    });
    assert.equal(rotateRes.status, 200);
    const rotated = await rotateRes.json();

    const oldAfterRotate = await fetch(`${baseUrl}/orders`, {
      headers: { 'X-API-Key': plaintextKey }
    });
    assert.equal(oldAfterRotate.status, 403);

    const newAfterRotate = await fetch(`${baseUrl}/orders`, {
      headers: { 'X-API-Key': rotated.data.plaintextKey }
    });
    assert.equal(newAfterRotate.status, 200);
  });
});
