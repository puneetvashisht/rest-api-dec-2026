const test = require('node:test');
const assert = require('node:assert/strict');
const { handleSupportRequest } = require('../04-async-await-and-errors');

test('async/await lookup + create succeeds for valid customer and catches errors cleanly', async () => {
  const created = await handleSupportRequest(101, 'VPN outage');
  assert.equal(created.caseId, 'CS-202');
  assert.equal(created.priority, 'HIGH');

  const failed = await handleSupportRequest(-1, 'Bad ID');
  assert.equal(failed, null);
});
