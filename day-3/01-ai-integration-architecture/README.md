# Day 3 Module 1: AI-Powered Integration Architecture

## Learning Objectives

1. Understand how **REST APIs connect enterprise systems** (Orders DB, CRM, Ticketing) with **LLM services** (`/v1/chat/completions`).
2. Compare three enterprise AI integration patterns:
   - **Synchronous Enrichment:** `POST /api/v1/orders/:orderId/ai-summary`
   - **Structured Classification + Zod Guardrail:** `POST /api/v1/tickets/triage`
   - **Event-Driven AI Automation:** Offloaded to **n8n** workflows (covered in Modules 2–6).
3. Handle non-deterministic LLM failures gracefully (timeouts, rate limits, malformed JSON fallback).

---

## Live Showcase Script (2 Terminals)

**Terminal 1 — Start the Mock OpenAI-Compatible LLM Server (port `4021`):**
```bash
npm --workspace=day-3/01-ai-integration-architecture run start:llm
```

**Terminal 2 — Start the Express AI Gateway API (port `3021`):**
```bash
npm --workspace=day-3/01-ai-integration-architecture start
```

**Terminal 3 — Run Live Demos:**
```bash
# 1. Pattern 1: Synchronous AI Order Summary
curl -s -X POST http://localhost:3021/api/v1/orders/123/ai-summary | jq .

# 2. Pattern 2: Structured JSON Triage
curl -s -X POST -H "Content-Type: application/json" \
  -d '{"orderId":123,"customerMessage":"My keyboard arrived damaged, I need a refund!"}' \
  http://localhost:3021/api/v1/tickets/triage | jq .

# 3. Malformed LLM Output -> Safe Deterministic Fallback
curl -s -X POST -H "Content-Type: application/json" -H "X-Simulate-Mode: malformed_json" \
  -d '{"orderId":123,"customerMessage":"Checking on my order"}' \
  http://localhost:3021/api/v1/tickets/triage | jq .
```

> **Trainer Bridge to Module 2:** Writing custom Express glue code for every trigger, retry, branch, and notification quickly slows teams down. Next, we introduce **n8n**—a visual workflow automation platform built around JSON items, triggers, and API nodes.
