# Participant Mini-Capstone Exercise: AI Support & Refund Triage Service

> **Estimated Time:** `2 – 2.5 hours` (`4` progressive tasks + optional n8n stretch goal)  
> **Port:** `3029` (requires only the local Mock LLM on `4021` — **no Docker or external keys required!**)  
> **Covers All 3 Days:** REST APIs, Zod Validation, `400/404/409` Errors (Day 1) · Constant-Time API Key Auth & HMAC-SHA256 Webhooks (Day 2) · Grounded LLM Triage, Output Guardrails & Policy Caps (Day 3)

---

## Scenario Overview

You are building a mini **AI Support & Refund Triage Service** like a simplified version of Day 3 Module 6.  
Instead of writing multiple servers or managing Docker first, **everything runs in one compact Express service** with a built-in signed webhook receiver so you can build, test with `curl`/Postman, and pass the automated tests in a couple of hours.

```text
Client / Postman ──(X-API-Key)──▶ POST /api/v1/tickets (port 3029)
                                    │
                                    ├─ 1. Validate body w/ Zod (400) & Customer lookup (404)
                                    ├─ 2. Async fetch() to Mock LLM (4021) w/ 3s timeout + fallback
                                    ├─ 3. Enforce $100 Auto-Refund Guardrail (> $100 -> ESCALATE_HUMAN)
                                    └─ 4. Sign & POST HMAC-SHA256 webhook ─▶ /api/v1/webhooks/receiver
                                                                                └─ timingSafeEqual -> /webhooks/audit
```

---

## All-Days Concept & Cognigy Mapping

| Day | Concept Practiced in This Exercise | Equivalent in **Cognigy / Enterprise** |
|---|---|---|
| **Day 1** | Zod input validation (`400`), missing customer (`404`), closed-ticket state guard (`409`), `fetch` + `AbortSignal.timeout(3000)` | Flow validation, HTTP status branching, 8s/3s timeouts |
| **Day 2** | Constant-time `X-API-Key` check (`401`/`403`) + HMAC-SHA256 webhook signing & verification (`X-Hub-Signature-256`) | **Cognigy Connections** keeping secrets out of prompts + Endpoint webhook security |
| **Day 3** | Grounded LLM JSON prompt, markdown-fence stripping, Zod AI output fallback, deterministic **`$100` business guardrail** | **AI Agent + HTTP Tool**, schema guardrails, and backend policy enforcement |

---

## Setup (2 Minutes)

Open **two terminals** at the repo root:

```bash
# Terminal 1: Start the offline OpenAI-compatible Mock LLM (port 4021)
npm run start:d3:01:llm

# Terminal 2: Start your Starter workspace (port 3029)
npm --workspace=day-3/exercises/ai-support-capstone/starter start
```

Check health in Terminal 3:
```bash
curl -s http://localhost:3029/api/v1/health | jq .
```

You can also run the automated test suite anytime while working in [`starter/src/app.js`](./starter/src/app.js):
```bash
npm --workspace=day-3/exercises/ai-support-capstone/starter test
```

---

## Your 4 Tasks (~30 Min Each)

Open [`starter/src/app.js`](./starter/src/app.js). All helper functions (`createTicketSchema`, `parseAiOutput`, `createSignature`, `verifySignature`, `emitTicketWebhook`) are already provided so you can focus purely on the core API, security, and AI guardrail logic.

### Task 1 — Constant-Time API Key Middleware (`requireApiKey`, ~20 min)
Implement `requireApiKey(req, res, next)`:
1. Read `req.get('X-API-Key') || ''`. If missing, return HTTP `401` `{ status: 'error', error: { code: 'MISSING_API_KEY', message: '...' } }`.
2. Compare `Buffer.from(incoming)` and `Buffer.from(apiKey)` using `crypto.timingSafeEqual` (check lengths first!). If mismatched, return HTTP `403` `INVALID_API_KEY`.
- **Verify:**
  ```bash
  curl -i http://localhost:3029/api/v1/customers/101
  curl -s -H "X-API-Key: nice_exercise_key_123" http://localhost:3029/api/v1/customers/101 | jq .
  ```

### Task 2 — Input Validation, Customer Grounding & Async LLM Triage (`POST /api/v1/tickets`, ~40 min)
Implement the first half of `POST /api/v1/tickets`:
1. Validate `req.body` using `createTicketSchema.safeParse(req.body)` → return `400` `BAD_REQUEST` on failure.
2. Look up `customers.get(parsed.data.customerId)` → return `404` `NOT_FOUND` if missing.
3. Sanitize `parsed.data.message` with `sanitizeUserInput(...)` and `fetch(llmUrl, ...)` with `AbortSignal.timeout(3000)`:
   - Include customer `name`, `tier`, and `orderTotalUsd` in the user prompt.
   - Forward optional `X-Simulate-Mode` header so you can test `malformed_json` and `error_500`.
4. Parse the reply via `parseAiOutput(rawContent)` and fall back safely (`upstreamFallback = true`) if `fetch` throws or returns non-2xx.

### Task 3 — Deterministic `$100` Guardrail + Signed Webhook Emission (~30 min)
Finish `POST /api/v1/tickets`:
1. If `aiDecision.recommendedAction === 'AUTO_APPROVE_REFUND'` **AND** `parsed.data.orderTotalUsd > autoRefundMaxUsd` (`$100`):
   - Override `recommendedAction` to `'ESCALATE_HUMAN'`.
   - Set `guardrailApplied = true` and a clear `guardrailReason`.
2. Save the ticket in `tickets` (`status: 'RESOLVED'` if auto-approved, else `'OPEN'`), call `await emitTicketWebhook(req, 'ticket.triaged', ticket)`, and return `201 Created` with `{ status: 'success', data: ticket, webhook }`.
- **Verify both cases:**
  ```bash
  # Case A ($50 <= $100) -> AUTO_APPROVE_REFUND
  curl -s -X POST http://localhost:3029/api/v1/tickets \
    -H "Content-Type: application/json" -H "X-API-Key: nice_exercise_key_123" \
    -d '{"customerId":102,"orderTotalUsd":50,"message":"My cable is damaged, please refund."}' | jq .

  # Case B ($250 > $100) -> ESCALATE_HUMAN (guardrailApplied: true)
  curl -s -X POST http://localhost:3029/api/v1/tickets \
    -H "Content-Type: application/json" -H "X-API-Key: nice_exercise_key_123" \
    -d '{"customerId":101,"orderTotalUsd":250,"message":"Monitor arrived broken, refund please."}' | jq .
  ```

### Task 4 — Ticket State Guard (`409`) & HMAC Webhook Verification (~30 min)
1. **`PATCH /api/v1/tickets/:ticketId/close`:**
   - `404` if ticket not found; `409 CONFLICT` if `ticket.status === 'CLOSED'`; otherwise mark `CLOSED`, emit `'ticket.closed'` webhook, and return `200`.
2. **`POST /api/v1/webhooks/receiver`:**
   - Verify `req.get('X-Hub-Signature-256')` against `req.rawBody` via `verifySignature(...)`.
   - Return `401 INVALID_SIGNATURE` if invalid; otherwise push `{ receivedAt, verified: true, event: req.body }` onto `webhookAuditLog` and return `200 { status: 'success', received: true }`.
- **Verify:**
  ```bash
  # Close ticket #2 twice (created in Task 3 Case B) -> first 200, second 409!
  curl -s -X PATCH -H "X-API-Key: nice_exercise_key_123" http://localhost:3029/api/v1/tickets/2/close | jq .
  curl -s -X PATCH -H "X-API-Key: nice_exercise_key_123" http://localhost:3029/api/v1/tickets/2/close | jq .

  # Check verified webhooks captured by your receiver
  curl -s -H "X-API-Key: nice_exercise_key_123" http://localhost:3029/api/v1/webhooks/audit | jq .
  ```

---

## Run Automated Grading Tests

Once all 4 tasks are done, run:
```bash
npm --workspace=day-3/exercises/ai-support-capstone/starter test
```
All 3 test groups (`Task 1`, `Task 2 & 3`, `Task 4`) should pass!

---

## Optional Stretch Goal (If You Finish Early — 20 Min)
- **Postman:** Create a 5-request Postman folder targeting `http://localhost:3029/api/v1` with `pm.test()` assertions for `401`, `$50` auto-refund, `$250` guardrail escalation, `malformed_json` fallback, and `409` on double-close.
- **n8n Integration:** Start n8n (`5678`), import a Webhook Trigger (`POST /webhook-test/support-events`), and set `WEBHOOK_TARGET_URL=http://localhost:5678/webhook-test/support-events` before starting your Express server so real n8n receives your HMAC-signed events!

---

## Reference Solution (For Trainer Walkthrough)

```bash
# Run reference solution server (port 3029)
npm --workspace=day-3/exercises/ai-support-capstone/solution start

# Verify solution tests pass
npm --workspace=day-3/exercises/ai-support-capstone/solution test
```
