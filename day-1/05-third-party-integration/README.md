# Module 5: Third-Party API Integration

> **Reference Slides:** Slides 17–18 (`Consuming Third-Party REST APIs`, `Timeouts, Retries & External Service Clients`)

---

## Key Concepts Showcased

1. **Native Fetch vs. Axios (`src/clients/fxClient.js` vs `src/clients/paymentClient.js`):**
   - **Fetch:** Zero dependencies, Web standard `fetch()`, `AbortSignal.timeout()`, and explicit `if (!res.ok)` error checking.
   - **Axios:** Pre-configured client (`axios.create()`), request/response interceptors, automatic `4xx/5xx` rejection, and `axios-retry` with exponential backoff + jitter.
2. **External Payload Mapping:** Translates vendor snake_case fields (`transaction_id`, `authorized_amount_cents`, `conversion_rate`) into clean internal DTOs.
3. **Resilience & Enterprise Failure Modes:**
   - **Transient `503` / `429`:** Automatically retried (up to 3 times) with `Idempotency-Key` to prevent duplicate charges.
   - **Non-retryable `402`:** Card declined fails immediately (no wasted retries).
   - **Strict Timeouts:** Slow payment upstream aborts and maps to `504 Gateway Timeout`.
   - **Graceful Degradation:** Non-critical FX currency conversion falls back cleanly to `USD` (`fxFallback: true`) if the FX API is slow or down.

---

## Live Showcase Script (2 Terminals)

**Terminal 1 — Start the Mock External Providers (Payment Gateway + FX API):**
```bash
npm --workspace=day-1/05-third-party-integration run start:mock
```

**Terminal 2 — Start Our Orders Integration API:**
```bash
npm --workspace=day-1/05-third-party-integration start
```

**Terminal 3 — Showcase Scenarios Live:**

```bash
# 1. Native Fetch: Happy-path currency conversion (USD -> EUR)
curl -s "http://localhost:3005/api/v1/orders/123?currency=EUR" | jq .

# 2. Native Fetch: Timeout / Graceful Fallback (FX API sleeps 1200ms > 800ms timeout)
curl -s "http://localhost:3005/api/v1/orders/123?currency=EUR&fxDelayMs=1200" | jq .

# 3. Axios + axios-retry: Flaky Payment Gateway (fails 503 twice, succeeds on 3rd try!)
# Watch Terminal 1 & Terminal 2 logs to see the automatic exponential backoff retries!
curl -i -X POST -H "Content-Type: application/json" -H "Idempotency-Key: demo-pay-123" \
  -d '{"paymentMethodToken":"tok_visa_4242","simulateMode":"flaky_503"}' \
  http://localhost:3005/api/v1/orders/123/checkout

# 4. Payment Declined (402 — NOT retried)
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"simulateMode":"declined"}' \
  http://localhost:3005/api/v1/orders/124/checkout

# 5. Slow Payment Gateway -> Strict Timeout -> 504 Gateway Timeout
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"simulateMode":"slow"}' \
  http://localhost:3005/api/v1/orders/124/checkout
```
