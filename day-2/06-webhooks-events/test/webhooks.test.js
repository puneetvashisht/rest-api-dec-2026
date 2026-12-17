const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { signWebhookPayload } = require('../src/services/webhookVerifier');

const TEST_SECRET = 'test_whsec_secret';

async function withApp(fn) {
  const app = createApp({ webhookSecret: TEST_SECRET, toleranceSeconds: 300, silent: true });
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

test('Valid HMAC-SHA256 webhook acknowledges 200 immediately and updates order asynchronously', async () => {
  await withApp(async (baseUrl) => {
    const raw = Buffer.from(
      JSON.stringify({
        id: 'evt_1001',
        type: 'payment.succeeded',
        data: { orderId: 123, transactionId: 'txn_abc123', amountUsd: 240 }
      })
    );
    const sig = signWebhookPayload(raw, TEST_SECRET);
    const ts = String(Math.floor(Date.now() / 1000));

    const res = await fetch(`${baseUrl}/webhooks/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': sig,
        'X-Webhook-Timestamp': ts
      },
      body: raw
    });
    assert.equal(res.status, 200);
    const ack = await res.json();
    assert.equal(ack.queued, true);

    // Allow setImmediate async worker to process
    await new Promise((r) => setTimeout(r, 20));

    const orderRes = await fetch(`${baseUrl}/api/v1/orders/123`);
    const orderJson = await orderRes.json();
    assert.equal(orderJson.data.status, 'PAID');
    assert.equal(orderJson.data.transactionId, 'txn_abc123');

    // Duplicate delivery -> 200 deduplicated: true
    const dupRes = await fetch(`${baseUrl}/webhooks/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': sig,
        'X-Webhook-Timestamp': ts
      },
      body: raw
    });
    assert.equal(dupRes.status, 200);
    const dupJson = await dupRes.json();
    assert.equal(dupJson.deduplicated, true);
  });
});

test('Tampered signature and expired timestamp are rejected with 401', async () => {
  await withApp(async (baseUrl) => {
    const raw = Buffer.from(
      JSON.stringify({
        id: 'evt_bad',
        type: 'payment.succeeded',
        data: { orderId: 123, transactionId: 'txn_bad' }
      })
    );

    const badSig = await fetch(`${baseUrl}/webhooks/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': 'sha256=' + '0'.repeat(64),
        'X-Webhook-Timestamp': String(Math.floor(Date.now() / 1000))
      },
      body: raw
    });
    assert.equal(badSig.status, 401);
    assert.equal((await badSig.json()).error.code, 'INVALID_SIGNATURE');

    const expiredTs = await fetch(`${baseUrl}/webhooks/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': signWebhookPayload(raw, TEST_SECRET),
        'X-Webhook-Timestamp': String(Math.floor(Date.now() / 1000) - 1000)
      },
      body: raw
    });
    assert.equal(expiredTs.status, 401);
    assert.equal((await expiredTs.json()).error.code, 'TIMESTAMP_OUT_OF_WINDOW');
  });
});
