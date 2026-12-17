# Day 2 End-of-Day Revision Cards, PDF Mapping & Closing Q&A

> **Scope:** API Security Fundamentals, API Keys & Basic Auth, JWT & Refresh Rotation, OAuth 2.0 (`client_credentials` & `authorization_code` + PKCE), Google/GitHub IdPs, Webhooks, and **NiCE IE / Cognigy Requirements** (Training Plan PDF, Pages 5–7).

---

## 1. "Just Remember" Learning Cards (Day 2)

### Card 1 — AuthN vs. AuthZ & Customer Security Expectations
- **`401 Unauthorized` (AuthN):** Missing, expired, or invalid credentials (*"Who are you?"*).
- **`403 Forbidden` (AuthZ):** Valid identity, but blocked by role (`requireRole`) or ownership (`order.ownerId !== req.user.id` → prevents **BOLA/IDOR**).
- **Data Hygiene:** Never log raw `Authorization`/`X-API-Key` headers; mask PII (`maskEmail`, `maskPhone` in [`01-api-security-fundamentals/src/middlewares/security.js`](./01-api-security-fundamentals/src/middlewares/security.js)).
- **Private CA TLS:** When calling a customer API signed by an internal/private Certificate Authority:
  - In Node.js: configure `NODE_EXTRA_CA_CERTS=/path/to/ca.pem` or pass `ca` on an `https.Agent`.
  - In Cognigy: paste the CA cert into the **HTTP Request node → Security Settings → CA Certificate** field.

### Card 2 — API Keys & Basic Auth (`02-api-key-auth`)
- Generate with `crypto.randomBytes(32)` + prefix (`nice_live_...`); show plaintext **once**; store only its **SHA-256 hash**.
- Transport via **`X-API-Key`** or **`Authorization: ApiKey <key>`** (both accepted in [`apiKeyAuth.js`](./02-api-key-auth/src/middlewares/apiKeyAuth.js))—**never** in URL query strings (`?apiKey=`).
- Compare digests using **`crypto.timingSafeEqual()`**; support key rotation and revocation.
- **Basic Auth (PDF Gap-Fill):** Sends `Authorization: Basic <base64(username:password)>` over HTTPS. In a Cognigy Code node (when not using the built-in Basic Auth Connection):
  ```js
  const encoded = Buffer.from(`${username}:${password}`).toString('base64');
  // Header: Authorization: `Basic ${encoded}`
  ```

### Card 3 — JWT & Refresh Token Lifecycle (`03-jwt-authentication`)
- **`Header.Payload.Signature`:** Header & Payload are **Base64Url-encoded** (readable by anyone without the secret—never put passwords or secrets inside!). Signature proves integrity.
- Pass access tokens in `Authorization: Bearer <token>`.
- Keep Access JWTs short-lived (`15m`). Store Refresh Tokens in `HttpOnly; Secure; SameSite=Strict` cookies (note: use `SameSite=Lax` when returning from cross-site OAuth redirects like Google).
- **Refresh Token Rotation + Reuse Detection:** If an already-used refresh token is replayed, **revoke the entire token family immediately**.

### Card 4 — OAuth 2.0: Four Roles & Two Main Flows (`04-oauth2-framework`)
- **4 Roles:** **Resource Owner** (user), **Client** (app/AI agent), **Authorization Server** (`/oauth/authorize`, `/oauth/token`), **Resource Server** (`/api/v1/orders`).
- **Client Credentials Flow (Primary for AI Agents → CRM):** Server-to-server; exchanges `client_id` + `client_secret` directly at `/oauth/token`; **no browser redirect, no user consent, and no `refresh_token`**. Reuse cached token until expiry (`401`), then request a fresh one.
- **Authorization Code + PKCE + `state`:** User-delegated access via browser redirect (`S256` `code_challenge` stops code interception; `state` blocks CSRF; strict `redirect_uri` allowlist prevents open redirects).

### Card 5 — Third-Party IdPs (`05-third-party-idp` & `05-google-real-oauth`)
- **End-to-End Flow:** User clicks Login → Redirect to Google/GitHub consent screen → Callback with `?code=...&state=...` → Back-channel `POST /token` (with `client_secret` + PKCE `code_verifier`) → Fetch profile (`/userinfo` or `api.github.com/user`) → Mint **our own** internal app JWT.
- **What to Ask a Customer When Configuring Cognigy OAuth2:**
  1. `Client ID`
  2. `Client Secret`
  3. `Token URL` (and Auth URL for Authorization Code)
  4. Required `Scopes` (least privilege, e.g., `api`, `openid email profile`)

### Card 6 — Webhooks & Event-Driven Integrations (`06-webhooks-events`)
- **Pull Polling vs Push Webhooks:** Provider sends `POST` to your URL the instant an event occurs.
- **5 Golden Rules:**
  1. Mount **`express.raw({ type: 'application/json' })`** *before* `express.json()` so HMAC runs over exact wire bytes.
  2. Verify **`X-Hub-Signature-256`** with **`crypto.timingSafeEqual()`**.
  3. Reject stale timestamps (`X-Webhook-Timestamp > 300s`) against **replay attacks**.
  4. Deduplicate **`event.id`** (**idempotency**) because providers retry (*at-least-once* delivery).
  5. Return **`200 OK` fast** and process heavy work in an **async queue**.

### Card 7 — Customer Security Review Checklist (PDF Page 5 Gap-Fill)
When a customer security team reviews a Cognigy / Node.js integration, document these 6 items:
1. **Authentication & Least-Privilege Scopes:** OAuth 2.0 `client_credentials` or scoped API keys (read-only vs write).
2. **Transport Security:** TLS 1.2/1.3 everywhere + Private CA certificate handling where applicable.
3. **Credential Vaulting & Rotation:** Secrets stored encrypted in **Cognigy Connections** / KMS / `.env` (never hardcoded or in Git), with rotation schedule.
4. **PII & Token Redaction:** Mask PII (`a***@acme.com`) and redact `Authorization` / `X-API-Key` headers from logs.
5. **Inbound Webhook Hardening:** Shared secret / HMAC signature verification + timestamp replay check + schema validation.
6. **Abuse & Failure Controls:** Rate limiting (`429`), strict payload size limits, and safe error responses (no stack traces).

---

## 2. PDF Requirements (Pages 5–7) → Repo & Cognigy Mapping (With Gap-Fills)

| PDF Topic & Requirement (Pages 5–7) | Repo Implementation | Cognigy Equivalent & Gap-Fill |
|---|---|---|
| **1. Security Fundamentals:** Least privilege, secret rotation, PII/token log redaction, **data masking**, **private CA TLS**, **security review docs** | [`01-api-security-fundamentals`](./01-api-security-fundamentals/src/middlewares/security.js) (`createSafeLogger`, `maskEmail`, `maskPhone`, `requireHttps`, `createRateLimiter`) | Encrypted **Cognigy Connections**; HTTP Request node **Security → CA Certificate** field for private CAs; Customer Security Review Checklist (Card 7 above) |
| **2. API Keys & Basic Auth:** Header transport (`X-API-Key`, `Authorization: ApiKey`), **Basic Auth**, Cognigy API/Webhook auth | [`02-api-key-auth`](./02-api-key-auth/src/middlewares/apiKeyAuth.js) (supports both `X-API-Key` & `Authorization: ApiKey`; SHA-256 + `timingSafeEqual`) | HTTP Request node supports **Basic Auth**, **API Key (`Authorization: ApiKey` / `X-API-Key`)**, **OAuth2** via Connection; Code node Base64 snippet (Card 2); Cognigy **Webhook endpoint** & **Cognigy API** use API keys |
| **3. JWT:** Token structure, expiry, Bearer header, **`401` expired-token refresh branch** | [`03-jwt-authentication`](./03-jwt-authentication/src/app.js) (`/auth/login`, `/auth/inspect`, `/auth/refresh` rotation + reuse detection) | Pass bearer token from **`Context`** into HTTP Request headers; branch on **`401`** response to request a new token & retry |
| **4. OAuth 2.0:** Emphasis on **Client Credentials** (CRM / Salesforce Connected App example + token reuse/refresh) & Auth Code | [`04-oauth2-framework`](./04-oauth2-framework/src/auth-server/oauthServer.js) (`client_credentials`, `authorization_code` + PKCE, `/introspect`) | HTTP Request node & AI Agent HTTP Request tools use an **OAuth 2.0 Client Credentials Connection** (like a Salesforce Connected App obtaining & refreshing tokens) |
| **5. Google & GitHub OAuth:** End-to-end consent, code exchange, **4 customer fields** | [`05-third-party-idp`](./05-third-party-idp/README.md) (offline Mock IdP) & [`05-google-real-oauth`](./05-google-real-oauth/README.md) (live Google) | Request **`Client ID`**, **`Client Secret`**, **`Scopes`**, and **`Token URL`** from customer to configure Cognigy Connection |
| **6. Webhooks:** Signature verification, payload validation, **CRM case-status update webhook**, **Endpoint Transformers** | [`06-webhooks-events`](./06-webhooks-events/src/app.js) (`express.raw()`, HMAC-SHA256, replay window, idempotency, async queue) | Cognigy **Webhook / REST endpoints**, **`inject` & `notify` APIs** (pushing CRM case updates into live conversations), and **Endpoint Transformers** (e.g., `inject` transformer below) |

### Cognigy Endpoint Transformer Gap-Fill Example (PDF Page 7)
When a CRM sends a `case.updated` webhook to Cognigy's `inject` API, an **Endpoint Transformer** (JavaScript) reshapes the raw CRM payload into `{ sessionId, userId, text, data }`:

```javascript
// Conceptual Cognigy Inject Transformer for a CRM case-status webhook
function handleInject({ body }) {
  return {
    userId: body.customerId,
    sessionId: body.conversationSessionId,
    text: `Update on Case #${body.caseId}: status is now ${body.newStatus}.`,
    data: {
      caseId: body.caseId,
      status: body.newStatus
    }
  };
}
```

---

## 3. Closing Day 2 Question & Answer Session (10 Questions)

Use these 10 questions at the end of Day 2 to verify both technical mastery and Cognigy application:

1. **AuthN vs AuthZ:** An IE sends a valid `X-API-Key` with scope `orders:read` to `POST /api/v1/orders` (which requires `orders:write`). Should the API return `401` or `403`, and why?
2. **Private CA TLS:** A customer's internal CRM uses a certificate signed by their corporate private CA, causing TLS errors in testing. Where do you fix this in Node.js vs. in Cognigy?
3. **API Key Storage & Verification:** Why do we store `SHA-256(apiKey)` instead of plaintext in the database, and why use `crypto.timingSafeEqual()` during lookup?
4. **Basic Auth in Code Node:** If an HTTP Request node doesn't use a built-in Basic Auth Connection, how do you construct the `Authorization` header in JavaScript from `username` and `password`?
5. **JWT Security & Expiry:** Your Cognigy flow stores a short-lived Bearer JWT in `Context` and calls a CRM API, which suddenly returns `401 TOKEN_EXPIRED`. How should the flow handle this, and why shouldn't the JWT payload hold a database password?
6. **OAuth 2.0 Flow Choice:** A Cognigy AI Agent needs to look up customer orders in Salesforce without any human logging in via browser. Should you configure **Authorization Code** or **Client Credentials**, and what 4 values do you ask the customer for?
7. **Google OAuth Cookie Gotcha:** Why did our real Google OAuth demo set `SameSite=Lax` (instead of `SameSite=Strict`) on the `app_session` cookie at `/auth/google/callback`, and why do we verify `iss` and `aud` on Google's `id_token`?
8. **Webhook Middleware Order:** Why must `express.raw({ type: 'application/json' })` be registered *before* `express.json()` on `/webhooks/payments`?
9. **Webhook Reliability:** A payment provider sends the same `evt_1001` webhook twice due to a network timeout. Which two mechanisms in our Day 2 Module 6 server prevent double-processing and retry storms?
10. **Cognigy Webhook Mapping:** A CRM pushes a `case.updated` event into an active user conversation in Cognigy. Which Cognigy APIs and JavaScript function correspond to our Express webhook receiver + payload parser?

---

<details>
<summary><strong>Answer Key for Trainer Debrief (Expand)</strong></summary>

1. **`403 Forbidden`** (`INSUFFICIENT_SCOPE`). The caller *is* authenticated (`not 401`), but lacks the required permission (`orders:write`).
2. In Node.js: set `NODE_EXTRA_CA_CERTS` or pass the `ca` certificate to `https.Agent`. In Cognigy: paste the certificate into the **HTTP Request node's Security settings → CA Certificate** field.
3. Hashing ensures a leaked database does not expose usable API keys; `crypto.timingSafeEqual()` prevents attackers from inferring key bytes via response-time differences.
4. Base64-encode `${username}:${password}` (`Buffer.from(...).toString('base64')`) and send `Authorization: Basic <encoded>`.
5. Branch on the **`401`** status code to call the auth/token endpoint for a fresh token, update `Context`, and retry the request. Never put secrets in a JWT payload because it is only Base64Url-encoded, not encrypted.
6. **Client Credentials** (server-to-server, no user consent, no `refresh_token`). Ask the customer for **Client ID**, **Client Secret**, **Token URL**, and **Scopes**.
7. Browsers withhold `SameSite=Strict` cookies on cross-site top-level redirects coming back from `accounts.google.com`, whereas `SameSite=Lax` preserves them safely. Checking `iss` and `aud` proves the token came from Google for *your* app (`GOOGLE_CLIENT_ID`).
8. If `express.json()` parses and you re-`JSON.stringify()` the body, whitespace or key ordering can change—breaking the HMAC-SHA256 digest computed over the exact raw wire bytes.
9. **(1) Idempotency (`eventQueue.hasProcessed(event.id)`)** returns `200 { deduplicated: true }` on repeat deliveries; **(2) Fast `200 ACK` + Async `EventQueue`** responds immediately before heavy DB/email work so the provider doesn't time out and retry.
10. Cognigy's **Webhook / REST endpoints** with the **`inject` and `notify` APIs**, and **Endpoint Transformers** (e.g., an inject transformer reshaping the CRM payload for the flow).

</details>
