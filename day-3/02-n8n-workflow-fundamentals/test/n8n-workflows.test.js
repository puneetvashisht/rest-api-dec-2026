const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runSimulatedPipeline } = require('../scripts/simulate-n8n-items');

test('n8n workflow JSONs are valid and contain nodes + connections', () => {
  for (const file of ['01-manual-order-transform.json', '02-scheduled-order-digest.json']) {
    const wf = JSON.parse(fs.readFileSync(path.join(__dirname, '../workflows', file), 'utf8'));
    assert.ok(wf.name);
    assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 2);
    assert.ok(typeof wf.connections === 'object');
  }
});

test('Simulated n8n item pipeline routes VIP vs Standard orders cleanly', () => {
  const { vipOutput, standardOutput } = runSimulatedPipeline();
  assert.equal(vipOutput.length, 1);
  assert.equal(vipOutput[0].json.handlingTier, 'VIP_PRIORITY');
  assert.equal(standardOutput.length, 1);
  assert.equal(standardOutput[0].json.handlingTier, 'STANDARD');
});
