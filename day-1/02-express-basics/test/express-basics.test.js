const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

async function withApp(fn) {
  const app = createApp({ enableLogging: false });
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

test('Health check and DTO transformation hide internal fields and compute totals', async () => {
  await withApp(async (baseUrl) => {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);

    const res = await fetch(`${baseUrl}/orders/123`);
    assert.equal(res.status, 200);
    const { order } = await res.json();

    // Derived DTO fields
    assert.equal(order.totalAmount, 240);
    assert.equal(order.itemCount, 2);
    assert.equal(order.items[0].lineTotal, 240);
    // Internal fields stripped
    assert.equal(order.warehouseCode, undefined);
    assert.equal(order.internalMarginPct, undefined);
  });
});

test('POST creates resource with Location header and PUT nested item combines params, query, and body', async () => {
  await withApp(async (baseUrl) => {
    const createdRes = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Kiran Rao',
        items: [{ itemId: 'mouse1', name: 'Ergonomic Mouse', quantity: 2, unitPrice: 50 }]
      })
    });
    assert.equal(createdRes.status, 201);
    assert.equal(createdRes.headers.get('location'), '/api/v1/orders/125');

    const itemUpdate = await fetch(`${baseUrl}/orders/125/items/mouse1?notify=true`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: 4, unitPrice: 50 })
    });
    assert.equal(itemUpdate.status, 204);
    assert.equal(itemUpdate.headers.get('x-notification-sent'), 'true');

    const updated = await (await fetch(`${baseUrl}/orders/125`)).json();
    assert.equal(updated.order.totalAmount, 200);
    assert.equal(updated.order.itemCount, 4);
  });
});
