# Day 2 Module 6: Webhooks and Event-Driven Integrations

> **Reference Slides:** Slides 28–30 (`Webhooks vs. Traditional REST Polling`, `Signature Verification & Express Endpoints`)

---

## Key Concepts Showcased

1. **Pull Polling vs. Push Webhooks (Slide 28):** Eliminates wasted polling cycles and delivers real-time events via HTTP `POST`.
2. **Raw Body Buffer (`src/app.js`):** Mounts `express.raw({ type: 'application/json' })` **before** `express.json()` so HMAC-SHA256 runs over the exact wire bytes.
3. **HMAC-SHA256 + Constant-Time Check (`src/services/webhookVerifier.js`):** Verifies `X-Hub-Signature-256` with `crypto.timingSafeEqual()` and checks `X-Webhook-Timestamp` to block replay attacks.
4. **Idempotency & Fast `200 ACK` (`src/services/eventQueue.js`):** Deduplicates repeated `event.id` deliveries, responds `200 OK` immediately, and processes order updates asynchronously.
5. **Debugging & Local Tunneling:** Inspect deliveries via `GET /api/v1/webhooks/deliveries` or expose port `3016` to real providers using `ngrok http 3016`.

---

## Live Showcase Script

**Terminal 1 — Start the Webhook Receiver & Orders API:**
```bash
npm --workspace=day-2/06-webhooks-events start
```

**Terminal 2 — Trigger Simulated Provider Deliveries:**
```bash
# 1. Inspect initial order state (PENDING_PAYMENT)
curl -s http://localhost:3016/api/v1/orders | jq .

# 2. Send tampered signature -> 401 INVALID_SIGNATURE
npm --workspace=day-2/06-webhooks-events run send:tampered

# 3. Send expired timestamp -> 401 TIMESTAMP_OUT_OF_WINDOW
npm --workspace=day-2/06-webhooks-events run send:expired

# 4. Send valid signed payment.succeeded webhook -> 200 queued -> Order 123 becomes PAID!
npm --workspace=day-2/06-webhooks-events run send:valid
curl -s http://localhost:3016/api/v1/orders/123 | jq .

# 5. Send duplicate event.id twice -> second returns { received: true, deduplicated: true }
npm --workspace=day-2/06-webhooks-events run send:duplicate

# 6. Inspect webhook delivery & troubleshooting audit log
curl -s http://localhost:3016/api/v1/webhooks/deliveries | jq .
```
