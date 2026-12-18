# Customer Security Note — CRM AI Agent Integration

> **Purpose:** Concise security summary formatted for sharing with an enterprise customer security review team alongside the Day 3 CRM AI Agent Capstone.

---

## 1. Credential Isolation (Zero Secrets in Prompts)
- CRM API credentials (`X-API-Key` or OAuth 2.0 `client_credentials` `client_id` / `client_secret`) are stored encrypted in **Cognigy Connections** / **n8n Credentials** (never inside system prompts, tool descriptions, or source code).
- The LLM only fills business parameters (`email`, `caseId`, `subject`, `status`); authentication headers are injected strictly at runtime by the HTTP tool layer.

## 2. Transport & Endpoint Security
- All external CRM and webhook traffic uses **TLS 1.2/1.3 (HTTPS)**; private-CA endpoints are validated via the HTTP Request node's **CA Certificate** setting.
- Inbound status-update webhooks validate **HMAC-SHA256 (`X-Hub-Signature-256`)** in constant time (`crypto.timingSafeEqual`) and check timestamps to block replay attacks.

## 3. Least Privilege & Business Guardrails
- OAuth tokens and API keys are scoped strictly to required CRM permissions (e.g., `cases:read`, `cases:write`).
- State-machine rules on the CRM API reject invalid edits/deletions on `CLOSED` cases (`409 Conflict`), and deterministic server-side guardrails cap automated actions before state mutation.

## 4. Logging, PII Hygiene & Observability
- Sensitive headers (`Authorization`, `X-API-Key`) and customer PII (`email`, `phone`) are redacted/masked before logging.
- Troubleshooting uses **Cognigy Logs**, the **Interaction Panel**, and **Node Mocking** without exposing customer secrets.
