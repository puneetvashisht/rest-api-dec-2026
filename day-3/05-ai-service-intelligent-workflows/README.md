# Day 3 Module 5: AI Service Integration and Intelligent Workflows

---

## Key Concepts Showcased

1. **Prompt Design & Input Sanitization (`src/services/aiGuardrails.js`):** Separating `systemPrompt` instructions from sanitized user input wrapped in delimiters (`"""..."""`).
2. **Strict AI Output Validation:** Stripping markdown code fences, validating JSON against a **Zod** schema, and falling back deterministically (`ESCALATE_HUMAN`) when an LLM hallucinates or returns invalid JSON.
3. **AI Agent + Tool Grounding (`src/app.js`):** `POST /api/v1/agent/resolve-inquiry` runs `lookupOrderTool(orderId)` to inject real order status & tracking info before calling the LLM.
4. **n8n AI Workflows (`workflows/`):**
   - [`06-ai-ticket-triage-http-llm.json`](./workflows/06-ai-ticket-triage-http-llm.json) — Webhook → HTTP LLM Call → Code JSON Validator → Fallback branch.
   - [`07-n8n-ai-agent-workflow.json`](./workflows/07-n8n-ai-agent-workflow.json) — Manual Trigger → Express AI Agent Tool Pipeline.

---

## Live Showcase Script

Make sure Mock LLM (`port 4021`) is running:
```bash
npm run start:d3:01:llm
npm run start:d3:05
```

Test in Terminal 3:
```bash
# 1. Grounded AI Agent with lookupOrderTool trace
curl -s -X POST -H "Content-Type: application/json" \
  -d '{"message":"Where is my order 124? Did it ship yet?"}' \
  http://localhost:3025/api/v1/agent/resolve-inquiry | jq .

# 2. Malformed LLM JSON -> Zod validation catches it and falls back cleanly
curl -s -X POST -H "Content-Type: application/json" -H "X-Simulate-Mode: malformed_json" \
  -d '{"message":"Need help with order 124"}' \
  http://localhost:3025/api/v1/agent/resolve-inquiry | jq .

# 3. LLM 500 outage -> Graceful escalation without crashing
curl -s -X POST -H "Content-Type: application/json" -H "X-Simulate-Mode: error_500" \
  -d '{"message":"Need help with order 124"}' \
  http://localhost:3025/api/v1/agent/resolve-inquiry | jq .
```

> **Trainer Bridge to Module 6:** Now let's put **all three days together** into one production-style **End-to-End AI Order Resolution Capstone** combining Express REST APIs, API Key Auth, HMAC Webhooks, n8n Orchestration, LLM Classification, Business Guardrails, and Automated Callback Resolution!
