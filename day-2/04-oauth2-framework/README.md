# Day 2 Module 4: OAuth 2.0 Authentication Framework

> **Reference Slides:** Slides 25–26 (`OAuth 2.0 Roles, Scopes & Tokens`, `Authorization Code vs. Client Credentials`)

---

## OAuth 2.0 Roles Mapped to Code

1. **Resource Owner:** End user (`usr_alice`) approving scopes on the consent screen (`/oauth/authorize`).
2. **Client Application:** `web-portal-client` (user-facing) or `m2m-inventory-worker` (service-to-service).
3. **Authorization Server:** [oauthServer.js](./src/auth-server/oauthServer.js) issuing codes, access tokens, refresh tokens, and introspection.
4. **Resource Server:** [scopeMiddleware.js](./src/resource-server/scopeMiddleware.js) enforcing `requireScopes('orders:read')` and `orders:write` on `/api/v1/orders`.

---

## Live Showcase Script

Start the server:
```bash
npm --workspace=day-2/04-oauth2-framework start
```

### Demo A: Authorization Code + PKCE Flow
Run the end-to-end PKCE script in a second terminal:
```bash
npm --workspace=day-2/04-oauth2-framework run demo:pkce
```
*(Or open the `/oauth/authorize?...` URL in your browser to show the HTML consent screen!)*

### Demo B: Client Credentials Flow (Machine-to-Machine)
```bash
# 1. Exchange client_id + client_secret directly (notice NO refresh_token is issued!)
curl -s -X POST -H "Content-Type: application/json" \
  -d '{"grant_type":"client_credentials","client_id":"m2m-inventory-worker","client_secret":"worker-secret-999","scope":"orders:read"}' \
  http://localhost:3014/oauth/token | jq .

# 2. Introspect token
# curl -s -X POST -H "Content-Type: application/json" -d '{"token":"<ACCESS_TOKEN>"}' \
#   http://localhost:3014/oauth/introspect | jq .
```

> **Trainer Bridge to Module 5:** Instead of building our own Authorization Server, most apps delegate user login to **Google** or **GitHub**. Let's wire both into Express!
