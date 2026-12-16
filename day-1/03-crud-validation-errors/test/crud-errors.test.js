const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

async function withApp(options, fn) {
  const app = createApp({ enableLogging: false, ...options });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Zod validation returns 400 with field-level details and X-Request-ID header', async () => {
  await withApp({}, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': 'trace-demo-42'
      },
      body: JSON.stringify({
        customerName: 'A',
        items: [{ itemId: 'k1', name: 'X', quantity: 0, unitPrice: -10 }]
      })
    });

    assert.equal(res.status, 400);
    assert.equal(res.headers.get('x-request-id'), 'trace-demo-42');
    const body = await res.json();
    assert.equal(body.status, 'error');
    assert.equal(body.error.code, 'BAD_REQUEST');
    assert.equal(body.error.requestId, 'trace-demo-42');
    assert.ok(Array.isArray(body.error.details) && body.error.details.length >= 3);
  });
});

test('Malformed JSON body is caught by centralized error handler as 400 INVALID_JSON', async () => {
  await withApp({}, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"customerName": "Broken"'
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, 'INVALID_JSON');
  });
});

test('Async CRUD lifecycle and 409 Conflict on SHIPPED order', async () => {
  await withApp({}, async (baseUrl) => {
    // Pagination & metadata
    const listRes = await fetch(`${baseUrl}/orders?page=1&limit=2`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.status, 'success');
    assert.equal(listJson.data.length, 2);
    assert.equal(listJson.meta.total, 3);

    // 409 Conflict when trying to delete SHIPPED order 125
    const conflictRes = await fetch(`${baseUrl}/orders/125`, { method: 'DELETE' });
    assert.equal(conflictRes.status, 409);
    const conflictJson = await conflictRes.json();
    assert.equal(conflictJson.error.code, 'CONFLICT');

    // Create -> Patch -> Delete -> 404
    const createRes = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Meera Iyer',
        customerEmail: 'meera@example.com',
        items: [{ itemId: 'm1', name: 'Laptop Stand', quantity: 1, unitPrice: 60 }]
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const id = created.data.id;

    const patchRes = await fetch(`${baseUrl}/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'CONFIRMED' })
    });
    assert.equal(patchRes.status, 200);

    const delRes = await fetch(`${baseUrl}/orders/${id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 204);

    const missingRes = await fetch(`${baseUrl}/orders/${id}`);
    assert.equal(missingRes.status, 404);
  });
});

test('Production mode sanitizes unexpected 500 internal error messages', async () => {
  await withApp({ nodeEnv: 'production' }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/debug/boom`);
    assert.equal(res.status, 500);
    const body = await res.json();
    assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR');
    assert.equal(body.error.message, 'An unexpected error occurred');
    assert.ok(!JSON.stringify(body).includes('db_pass_123'));
  });
});
