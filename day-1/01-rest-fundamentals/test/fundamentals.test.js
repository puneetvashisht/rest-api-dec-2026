const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');

async function withServer(fn) {
  const server = createServer({ silent: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /api/v1/orders returns JSON with HATEOAS links and supports query filtering', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/orders?status=CONFIRMED`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\/json/);

    const data = await res.json();
    assert.equal(data.count, 1);
    assert.equal(data.orders[0].id, 123);
    assert.equal(data.orders[0]._links.self.href, '/api/v1/orders/123');
  });
});

test('Content negotiation returns text/plain when Accept: text/plain is sent', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/orders`, {
      headers: { Accept: 'text/plain' }
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/plain/);
    const text = await res.text();
    assert.match(text, /Order #123/);
  });
});

test('POST requires application/json (415) and returns 201 + Location when valid', async () => {
  await withServer(async (baseUrl) => {
    const badType = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello'
    });
    assert.equal(badType.status, 415);

    const created = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Rohan Kapoor',
        items: [{ itemId: 'kbd', name: 'Mouse', quantity: 1, unitPrice: 40 }]
      })
    });
    assert.equal(created.status, 201);
    assert.equal(created.headers.get('location'), '/api/v1/orders/125');
    const json = await created.json();
    assert.equal(json.order.id, 125);
  });
});

test('PUT (204), PATCH (200), DELETE (204), and 405 Method Not Allowed follow REST semantics', async () => {
  await withServer(async (baseUrl) => {
    const putRes = await fetch(`${baseUrl}/api/v1/orders/123`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Aarav Mehta',
        status: 'SHIPPED',
        items: [{ itemId: 'abc', name: 'Mechanical Keyboard', quantity: 3, unitPrice: 120 }]
      })
    });
    assert.equal(putRes.status, 204);

    const patchRes = await fetch(`${baseUrl}/api/v1/orders/123`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'DELIVERED' })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.order.status, 'DELIVERED');

    const methodNotAllowed = await fetch(`${baseUrl}/api/v1/orders`, { method: 'DELETE' });
    assert.equal(methodNotAllowed.status, 405);
    assert.equal(methodNotAllowed.headers.get('allow'), 'GET, POST');

    const delRes = await fetch(`${baseUrl}/api/v1/orders/123`, { method: 'DELETE' });
    assert.equal(delRes.status, 204);

    const afterDel = await fetch(`${baseUrl}/api/v1/orders/123`);
    assert.equal(afterDel.status, 404);
  });
});
