const { signWebhookPayload } = require('../src/services/webhookVerifier');

const TARGET = process.env.WEBHOOK_URL || 'http://localhost:3016/webhooks/payments';
const SECRET = process.env.WEBHOOK_SECRET || 'whsec_demo_secret_change_me';

const modeArg = process.argv.find((a) => a.startsWith('--mode='));
const mode = modeArg ? modeArg.split('=')[1] : 'valid';

async function send({ eventId, type, orderId, tamper = false, expired = false }) {
  const payload = JSON.stringify({
    id: eventId,
    type,
    data: {
      orderId,
      transactionId: `txn_${eventId}`,
      amountUsd: 240
    }
  });
  const rawBuffer = Buffer.from(payload, 'utf8');
  const signature = tamper
    ? 'sha256=0000000000000000000000000000000000000000000000000000000000000000'
    : signWebhookPayload(rawBuffer, SECRET);
  const timestamp = expired
    ? String(Math.floor(Date.now() / 1000) - 900) // 15 minutes old
    : String(Math.floor(Date.now() / 1000));

  const res = await fetch(TARGET, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Hub-Signature-256': signature,
      'X-Webhook-Timestamp': timestamp
    },
    body: rawBuffer
  });
  console.log(`[${mode}] HTTP ${res.status}:`, await res.json());
}

async function main() {
  if (mode === 'valid') {
    await send({ eventId: `evt_${Date.now()}`, type: 'payment.succeeded', orderId: 123 });
  } else if (mode === 'tampered') {
    await send({ eventId: `evt_tampered_${Date.now()}`, type: 'payment.succeeded', orderId: 123, tamper: true });
  } else if (mode === 'expired') {
    await send({ eventId: `evt_expired_${Date.now()}`, type: 'payment.succeeded', orderId: 123, expired: true });
  } else if (mode === 'duplicate') {
    const fixedId = 'evt_fixed_idempotency_demo';
    await send({ eventId: fixedId, type: 'payment.succeeded', orderId: 124 });
    await send({ eventId: fixedId, type: 'payment.succeeded', orderId: 124 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
