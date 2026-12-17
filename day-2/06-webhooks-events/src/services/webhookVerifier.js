const crypto = require('node:crypto');

/**
 * Computes HMAC-SHA256 signature over raw Buffer bytes (Slide 29).
 */
function signWebhookPayload(rawBuffer, secret) {
  const hmac = crypto.createHmac('sha256', secret).update(rawBuffer).digest('hex');
  return `sha256=${hmac}`;
}

/**
 * Constant-time signature & timestamp replay verification.
 */
function verifyWebhookRequest({ rawBody, signatureHeader, timestampHeader, secret, toleranceSeconds = 300 }) {
  if (!Buffer.isBuffer(rawBody)) {
    return { valid: false, status: 400, code: 'RAW_BODY_REQUIRED', message: 'Expected raw Buffer body' };
  }

  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return { valid: false, status: 401, code: 'MISSING_SIGNATURE', message: 'Missing or malformed X-Hub-Signature-256' };
  }

  // Optional replay-window verification via X-Webhook-Timestamp (Unix seconds)
  if (timestampHeader !== undefined) {
    const ts = Number(timestampHeader);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > toleranceSeconds) {
      return {
        valid: false,
        status: 401,
        code: 'TIMESTAMP_OUT_OF_WINDOW',
        message: 'Webhook timestamp expired or invalid (possible replay attack)'
      };
    }
  }

  const expected = signWebhookPayload(rawBody, secret);
  const actualBuf = Buffer.from(signatureHeader, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false, status: 401, code: 'INVALID_SIGNATURE', message: 'Webhook HMAC signature verification failed' };
  }

  return { valid: true };
}

module.exports = { signWebhookPayload, verifyWebhookRequest };
