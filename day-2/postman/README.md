# Day 2 Postman Collection & Environment

Importable Postman assets covering **all 6 Day 2 modules** (`3011`–`3016`).

---

## Files Included

| File | Purpose |
|---|---|
| [`nice-day2-security-apis.postman_collection.json`](./nice-day2-security-apis.postman_collection.json) | 6 folders (one per module) with dynamic Pre-request scripts (PKCE `S256` & HMAC-SHA256 signing) and `pm.test()` assertions |
| [`local-dev.postman_environment.json`](./local-dev.postman_environment.json) | Environment variables (`baseUrlMod1`–`baseUrlMod6`, `adminBootstrapSecret`, `webhookSecret`) |

---

## Quick Setup in Postman

1. Open Postman → **Import** both JSON files from `day-2/postman/`.
2. Select **`Local Dev (Day 2 Security & Webhooks)`** in the top-right environment dropdown.
3. Start the module(s) you want to showcase from the repo root:

| Folder in Collection | Server Command(s) |
|---|---|
| `01 - API Security Fundamentals` | `REQUIRE_HTTPS=true RATE_LIMIT_MAX=5 npm run start:d2:01` |
| `02 - API Key Authentication` | `npm run start:d2:02` |
| `03 - JWT Authentication & Refresh Rotation` | `npm run start:d2:03` |
| `04 - OAuth 2.0 Framework` | `npm run start:d2:04` |
| `05 - Third-Party Identity Providers` | `npm run start:d2:05:idp` *(Terminal 1)* + `npm run start:d2:05` *(Terminal 2)* |
| `06 - Webhooks & Event-Driven Integrations` | `npm run start:d2:06` |

---

## Highlights Built into the Collection

- **Folder 01 (HTTPS & Rate Limiting):** Run `GET Health (HTTPS Proxy Header + RateLimit Check)` repeatedly or in Collection Runner (e.g., 6 iterations) to watch `X-RateLimit-Remaining` count down and trigger `429 Too Many Requests`.
- **Folder 02 & 03 (Chained Variables):** Creating/rotating API keys and logging in/rotating JWT refresh tokens automatically capture IDs & tokens into collection variables for the subsequent test requests.
- **Folder 04 (Live PKCE in Postman):** `GET Authorize with PKCE S256` uses Postman's built-in `CryptoJS` in **Pre-request** to generate a random `pkceVerifier` and `S256` `pkceChallenge` automatically.
- **Folder 06 (Live HMAC-SHA256 Signing in Postman):** `POST Webhook Valid HMAC Signed` computes `X-Hub-Signature-256` and `X-Webhook-Timestamp` over the exact raw JSON string before sending.
