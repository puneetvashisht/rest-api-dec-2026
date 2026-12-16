const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('../../03-crud-validation-errors/src/app');

const collectionPath = path.join(__dirname, '../postman/nice-orders-api.postman_collection.json');
const localEnvPath = path.join(__dirname, '../postman/local-dev.postman_environment.json');
const qaEnvPath = path.join(__dirname, '../postman/qa-staging.postman_environment.json');

test('Postman collection and environment JSON files are valid and structured', () => {
  const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
  const localEnv = JSON.parse(fs.readFileSync(localEnvPath, 'utf8'));
  const qaEnv = JSON.parse(fs.readFileSync(qaEnvPath, 'utf8'));

  assert.equal(collection.info.schema, 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json');
  assert.equal(collection.item.length, 3);
  assert.ok(localEnv.values.some((v) => v.key === 'baseUrl'));
  assert.ok(qaEnv.values.some((v) => v.key === 'baseUrl'));
});

test('Chained Postman CRUD and negative scenarios succeed against Module 3 API', async () => {
  const app = createApp({ enableLogging: false });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Health
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);

    // 2. POST Create Order -> save orderId & itemId
    const createRes = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'postman-local-1' },
      body: JSON.stringify({
        customerName: 'Ananya Sharma',
        customerEmail: 'ananya@example.com',
        items: [{ itemId: 'pm-item-1', name: 'Studio Headphones', quantity: 2, unitPrice: 120 }]
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const orderId = created.data.id;
    const itemId = created.data.items[0].itemId;

    // 3. PUT Replace + PATCH + PUT item + DELETE + 404
    const putRes = await fetch(`${baseUrl}/orders/${orderId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Ananya Sharma',
        customerEmail: 'ananya@example.com',
        status: 'CONFIRMED',
        items: [{ itemId, name: 'Studio Headphones Pro', quantity: 3, unitPrice: 130 }]
      })
    });
    assert.equal(putRes.status, 204);

    const patchRes = await fetch(`${baseUrl}/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'PENDING' })
    });
    assert.equal(patchRes.status, 200);

    const delRes = await fetch(`${baseUrl}/orders/${orderId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 204);

    const getDeleted = await fetch(`${baseUrl}/orders/${orderId}`);
    assert.equal(getDeleted.status, 404);

    // 4. Negative: 409 Conflict on shipped order 125
    const conflict = await fetch(`${baseUrl}/orders/125`, { method: 'DELETE' });
    assert.equal(conflict.status, 409);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
