const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('../src/app');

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

test('n8n REST workflows JSON files are valid', () => {
  for (const f of ['03-orders-crud-http-nodes.json', '04-oauth2-client-credentials-n8n.json']) {
    const wf = JSON.parse(fs.readFileSync(path.join(__dirname, '../workflows', f), 'utf8'));
    assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.httpRequest'));
  }
});

test('Target Orders API supports both API Key CRUD and OAuth 2.0 Client Credentials', async () => {
  await withApp(async (baseUrl) => {
    // 1. Unauthenticated -> 401
    const unauth = await fetch(`${baseUrl}/api/v1/orders`);
    assert.equal(unauth.status, 401);

    // 2. API Key CRUD lifecycle
    const createRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': 'nice_n8n_demo_key_123' },
      body: JSON.stringify({ customerName: 'n8n Tester', totalAmount: 150 })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();

    const putRes = await fetch(`${baseUrl}/api/v1/orders/${created.data.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': 'nice_n8n_demo_key_123' },
      body: JSON.stringify({ customerName: 'n8n Tester', status: 'CONFIRMED', totalAmount: 175 })
    });
    assert.equal(putRes.status, 200);

    const delRes = await fetch(`${baseUrl}/api/v1/orders/${created.data.id}`, {
      method: 'DELETE',
      headers: { 'X-API-Key': 'nice_n8n_demo_key_123' }
    });
    assert.equal(delRes.status, 204);

    // 3. OAuth 2.0 Client Credentials flow
    const tokenRes = await fetch(`${baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        client_id: 'n8n-workflow-client',
        client_secret: 'n8n-secret-456'
      })
    });
    assert.equal(tokenRes.status, 200);
    const { access_token: token } = await tokenRes.json();

    const listRes = await fetch(`${baseUrl}/api/v1/orders`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.authMode, 'oauth2');
  });
});
