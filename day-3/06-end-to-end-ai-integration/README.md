# Day 3 Module 6: End-to-End AI Integration Implementation (Capstone)

---

## End-to-End Architecture

```text
Customer POST /api/v1/support/inquiries (X-API-Key)
   │
   ▼
Express Capstone API (3026) ──[Signed Webhook]──▶ n8n Webhook Trigger
   ▲                                                    │
   │                                                    ▼
   ├─── GET /api/v1/orders/:id (X-API-Key) ◀────────────┤ Enrich Order Context
   │                                                    ▼
   │                                            LLM /v1/chat/completions (4021)
   │                                                    ▼
   │                                            Code Node: Zod + $200 Guardrail
   │                                                    ▼
   └─── PATCH /support/inquiries/:id/resolution ◀───────┘ Persist & Respond 200
```

---

## Live Showcase Script

### Option A: With Live n8n (`http://localhost:5678`)
1. Start Mock LLM (`4021`) + Capstone API (`3026`):
   ```bash
   npm run start:d3:01:llm
   npm run start:d3:06
   ```
2. Import [`08-end-to-end-ai-order-resolution.json`](./workflows/08-end-to-end-ai-order-resolution.json) in n8n and click **Listen for Test Event**.
3. Submit two inquiries to demonstrate **Auto-Approval (`$85`)** vs **Policy Guardrail Escalation (`$240`)**:
   ```bash
   # Case 1 ($85 <= $200) -> RESOLVED_AUTOMATED
   curl -s -X POST -H "Content-Type: application/json" -H "X-API-Key: nice_capstone_key_123" \
     -d '{"orderId":124,"customerEmail":"priya@example.com","message":"My USB-C dock arrived damaged, please refund."}' \
     http://localhost:3026/api/v1/support/inquiries | jq .

   # Case 2 ($240 > $200) -> ESCALATED_HUMAN (guardrailApplied: true)
   curl -s -X POST -H "Content-Type: application/json" -H "X-API-Key: nice_capstone_key_123" \
     -d '{"orderId":123,"customerEmail":"aarav@example.com","message":"Keyboard broken, please refund."}' \
     http://localhost:3026/api/v1/support/inquiries | jq .
   ```
4. Inspect full timeline & final order statuses:
   ```bash
   curl -s -H "X-API-Key: nice_capstone_key_123" http://localhost:3026/api/v1/support/inquiries | jq .
   ```

### Option B: Self-Contained Terminal Demo (No Docker/n8n needed)
```bash
npm --workspace=day-3/06-end-to-end-ai-integration run demo:e2e
```
