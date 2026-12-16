const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockProvidersApp } = require('../mock-providers/server');
const { createApp } = require('../src/app');

async function withIntegrationServers(fn) {
  const mockApp = createMockProvidersApp({ silent: true });
  const mockServer = await new Promise((resolve) => {
    const s = mockApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const mockPort = mockServer.address().port;

  const app = createApp({
    paymentApiUrl: `http://127.0.0.1:${mockPort}/payments`,
    fxApiUrl: `http://127.0.0.1:${mockPort}/fx`,
    paymentTimeoutMs: 400,
    fxTimeoutMs: 250,
    paymentRetries: 3,
    paymentRetryDelayFn: () => 20, // fast deterministic backoff for unit tests
    silent: true
  });
  const apiServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const apiBaseUrl = `http://127.0.0.1:${apiServer.address().port}/api/v1`;

  try {
    await fn(apiBaseUrl);
  } finally {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => mockServer.close(resolve));
  }
}

test('Fetch FX client enriches order currency and degrades gracefully on timeout or 503', async () => {
  await withIntegrationServers(async (apiBaseUrl) => {
    // Happy path EUR conversion
    const eurRes = await fetch(`${apiBaseUrl}/orders/123?currency=EUR`);
    assert.equal(eurRes.status, 200);
    const eurJson = await eurRes.json();
    assert.equal(eurJson.data.displayPricing.currency, 'EUR');
    assert.equal(eurJson.data.displayPricing.convertedTotal, 220.8);
    assert.equal(eurJson.data.displayPricing.fxFallback, false);

    // Slow upstream -> AbortSignal.timeout() -> graceful fallback to USD
    const slowRes = await fetch(`${apiBaseUrl}/orders/123?currency=EUR&fxDelayMs=600`);
    assert.equal(slowRes.status, 200);
    const slowJson = await slowRes.json();
    assert.equal(slowJson.data.displayPricing.fxFallback, true);
    assert.equal(slowJson.data.displayPricing.currency, 'USD');

    // Upstream 503 -> !res.ok -> graceful fallback to USD
    const errRes = await fetch(`${apiBaseUrl}/orders/123?currency=EUR&fxError=true`);
    assert.equal(errRes.status, 200);
    const errJson = await errRes.json();
    assert.equal(errJson.data.displayPricing.fxFallback, true);
  });
});

test('Axios payment client recovers from transient 503 via retries and captures order', async () => {
  await withIntegrationServers(async (apiBaseUrl) => {
    const res = await fetch(`${apiBaseUrl}/orders/123/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'idem-flaky-123'
      },
      body: JSON.stringify({
        paymentMethodToken: 'tok_visa_4242',
        simulateMode: 'flaky_503'
      })
    });

    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.status, 'PAID');
    assert.equal(json.data.payment.status, 'CAPTURED');
    assert.equal(json.data.payment.amountCharged, 240);
  });
});

test('Axios payment client maps timeouts to 504 and card declines to 402 without retrying', async () => {
  await withIntegrationServers(async (apiBaseUrl) => {
    // Timeout -> 504 Gateway Timeout
    const timeoutRes = await fetch(`${apiBaseUrl}/orders/124/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulateMode: 'slow' })
    });
    assert.equal(timeoutRes.status, 504);
    const timeoutJson = await timeoutRes.json();
    assert.equal(timeoutJson.error.code, 'GATEWAY_TIMEOUT');

    // Card declined -> 402 Payment Required
    const declineRes = await fetch(`${apiBaseUrl}/orders/124/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulateMode: 'declined' })
    });
    assert.equal(declineRes.status, 402);
    const declineJson = await declineRes.json();
    assert.equal(declineJson.error.code, 'PAYMENT_DECLINED');
  });
});
