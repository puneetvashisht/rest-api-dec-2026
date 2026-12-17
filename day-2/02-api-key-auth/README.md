# Day 2 Module 2: API Key-Based Authentication

> **Reference Slides:** Slides 19–21 (`API Key Generation, Transport & Storage`, `API Key Validation Middleware`)

---

## Key Concepts Showcased

1. **Cryptographic Key Generation:** `crypto.randomBytes(32)` with a readable prefix (`nice_live_...`).
2. **Hashed Storage (Zero Plaintext DB Keys):** Keys are shown **once** at creation; only their **SHA-256 hash** is stored in `ApiKeyStore`.
3. **Constant-Time Verification:** Uses `crypto.timingSafeEqual()` to prevent timing attacks.
4. **Header-Only Transport:** Accepts `X-API-Key` and actively rejects `?apiKey=...` query strings (`400 INSECURE_KEY_TRANSPORT`).
5. **401 vs 403 & Scopes:** `401` when missing, `403` when invalid, revoked, or lacking scope (`orders:read` vs `orders:write`).
6. **Key Rotation & Revocation:** Rotate or revoke compromised keys immediately.

---

## Live Showcase Script

```bash
npm --workspace=day-2/02-api-key-auth start
```

Run in a second terminal:

```bash
# 1. Missing key -> 401; Query string key -> 400 security warning
curl -i http://localhost:3012/api/v1/orders
curl -i "http://localhost:3012/api/v1/orders?apiKey=nice_demo_readonly_key_123456"

# 2. Read-only key succeeds on GET, gets 403 INSUFFICIENT_SCOPE on POST
curl -s -H "X-API-Key: nice_demo_readonly_key_123456" http://localhost:3012/api/v1/orders | jq .
curl -i -X POST -H "Content-Type: application/json" -H "X-API-Key: nice_demo_readonly_key_123456" \
  -d '{"customerName":"Rohan","totalAmount":99}' http://localhost:3012/api/v1/orders

# 3. Admin creates a new API key (shown ONCE!)
curl -s -X POST -H "Content-Type: application/json" -H "X-Admin-Secret: dev-admin-secret-change-me" \
  -d '{"clientName":"Warehouse Sync","scopes":["orders:read","orders:write"]}' \
  http://localhost:3012/api/v1/admin/api-keys | jq .

# 4. Inspect stored metadata (only keyPrefix + scopes visible, never raw key or hash!)
curl -s -H "X-Admin-Secret: dev-admin-secret-change-me" http://localhost:3012/api/v1/admin/api-keys | jq .

# 5. Rotate or Revoke a key (replace <keyId> with output from step 3)
# curl -X POST -H "X-Admin-Secret: dev-admin-secret-change-me" http://localhost:3012/api/v1/admin/api-keys/<keyId>/rotate | jq .
```

> **Trainer Bridge to Module 3:** API keys identify *applications/services* well, but they aren't great for short-lived end-user sessions carrying identity claims (`sub`, `role`, `exp`). Next, we introduce **JSON Web Tokens (JWT)**!
