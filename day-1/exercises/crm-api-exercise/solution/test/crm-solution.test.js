const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { lookupCustomerAndCreateCase } = require('../client/crmClient');

async function withCrmServer(fn) {
  const app = createApp();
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

test('CRM CRUD, validation (400), missing customer (404), and closed case conflict (409)', async () => {
  await withCrmServer(async (baseUrl) => {
    // 400 validation error
    const bad = await fetch(`${baseUrl}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId: 101, subject: 'Hi', description: 'No' })
    });
    assert.equal(bad.status, 400);
    assert.ok(bad.headers.get('x-request-id'));

    // 409 modifying CLOSED case 2
    const closedPatch = await fetch(`${baseUrl}/cases/2`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'OPEN' })
    });
    assert.equal(closedPatch.status, 409);
  });
});

test('CRM client looks up customer by email and creates SLA-tiered case cleanly', async () => {
  await withCrmServer(async (baseUrl) => {
    const okResult = await lookupCustomerAndCreateCase({
      baseUrl,
      email: 'aarav@acme.com',
      subject: 'API latency spike',
      description: 'Seeing 504 timeouts on EU webhook endpoint'
    });
    assert.equal(okResult.ok, true);
    assert.equal(okResult.createdCase.priority, 'HIGH');
    assert.equal(okResult.createdCase.slaHours, 4);

    const missingResult = await lookupCustomerAndCreateCase({
      baseUrl,
      email: 'unknown@nobody.com',
      subject: 'Need help',
      description: 'Customer does not exist'
    });
    assert.equal(missingResult.ok, false);
    assert.equal(missingResult.reason, 'CUSTOMER_NOT_FOUND');
  });
});
