const express = require('express');
const crypto = require('node:crypto');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const FX_RATES_FROM_USD = {
  USD: 1.0,
  EUR: 0.92,
  GBP: 0.79,
  INR: 84.5,
  JPY: 151.2
};

/**
 * Deterministic mock external services (Payment Gateway + FX Rate API)
 * so classroom demos of retries, timeouts, and declines never depend on external Wi-Fi.
 */
function createMockProvidersApp({ silent = false } = {}) {
  const app = express();
  app.use(express.json());

  // Tracks flaky attempts per Idempotency-Key so retries succeed predictably on attempt #3
  const flakyAttemptCounts = new Map();
  const settledByIdempotencyKey = new Map();

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'mock-external-providers' });
  });

  // External FX Rate API (consumed by our Fetch client)
  app.get('/fx/rates', async (req, res) => {
    const base = (req.query.base || 'USD').toUpperCase();
    const target = (req.query.target || 'EUR').toUpperCase();
    const delayMs = Number(req.query.simulateDelayMs || 0);
    const shouldFail = req.query.simulateError === 'true';

    if (!silent) {
      console.log(`[MOCK FX] GET /fx/rates?base=${base}&target=${target} delay=${delayMs}ms fail=${shouldFail}`);
    }

    if (delayMs > 0) {
      await delay(delayMs);
    }

    if (shouldFail) {
      return res.status(503).json({ error: 'FX upstream temporarily unavailable' });
    }

    const rate = FX_RATES_FROM_USD[target];
    if (base !== 'USD' || !rate) {
      return res.status(400).json({ error: `Unsupported currency pair ${base}->${target}` });
    }

    return res.status(200).json({
      provider: 'MockOpenFX',
      base_currency: base,
      quote_currency: target,
      conversion_rate: rate,
      quoted_at: new Date().toISOString()
    });
  });

  // External Payment Gateway API (consumed by our Axios + axios-retry client)
  app.post('/payments/charges', async (req, res) => {
    const idempotencyKey = req.get('Idempotency-Key') || crypto.randomUUID();
    const mode = req.get('X-Simulate-Mode') || req.body.simulateMode || 'ok';

    if (!silent) {
      console.log(`[MOCK PAY] POST /payments/charges key=${idempotencyKey} mode=${mode}`);
    }

    // Idempotent replay protection
    if (settledByIdempotencyKey.has(idempotencyKey)) {
      return res.status(200).json(settledByIdempotencyKey.get(idempotencyKey));
    }

    if (mode === 'slow') {
      await delay(3500);
      return res.status(200).json({ transaction_id: `txn_slow_${Date.now()}`, charge_status: 'CAPTURED' });
    }

    if (mode === 'declined') {
      return res.status(402).json({
        error_code: 'CARD_DECLINED',
        message: 'Insufficient funds on payment instrument'
      });
    }

    if (mode === 'down') {
      return res.status(500).json({
        error_code: 'GATEWAY_FAULT',
        message: 'Payment processor internal outage'
      });
    }

    if (mode === 'flaky_503') {
      const attempt = (flakyAttemptCounts.get(idempotencyKey) || 0) + 1;
      flakyAttemptCounts.set(idempotencyKey, attempt);
      if (attempt < 3) {
        return res.status(503).json({
          error_code: 'TEMPORARY_UNAVAILABLE',
          message: `Transient gateway overload (attempt ${attempt}/3)`
        });
      }
    }

    const chargeResponse = {
      transaction_id: `txn_${crypto.randomBytes(6).toString('hex')}`,
      charge_status: 'CAPTURED',
      authorized_amount_cents: req.body.amount_cents,
      settled_currency: req.body.currency || 'USD',
      processed_at: new Date().toISOString()
    };

    settledByIdempotencyKey.set(idempotencyKey, chargeResponse);
    return res.status(200).json(chargeResponse);
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.MOCK_PROVIDER_PORT) || 4005;
  const app = createMockProvidersApp();
  app.listen(port, () => {
    console.log(`Mock External Providers listening on http://localhost:${port}`);
    console.log('  - FX API:      GET  http://localhost:' + port + '/fx/rates?base=USD&target=EUR');
    console.log('  - Payment API: POST http://localhost:' + port + '/payments/charges');
  });
}

module.exports = { createMockProvidersApp };
