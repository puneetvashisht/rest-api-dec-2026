# Day 2 Module 3: Token-Based Authentication using JWT

> **Reference Slides:** Slides 22–24 (`JWT Architecture`, `JWT Signing & Express Middleware`, `Access Token Expiry & Refresh Token Rotation`)

---

## Key Concepts Showcased

1. **JWT Anatomy (`Header.Payload.Signature`):** Base64Url-encoded JSON header + claims (`sub`, `role`, `iat`, `exp`, `jti`) + HMAC-SHA256 signature.
2. **Stateless Access Verification (`src/middlewares/jwtAuth.js`):** Validates `Authorization: Bearer <token>` and attaches `req.user` without DB lookups on every request.
3. **Dual-Token Lifecycle (`src/services/authService.js`):**
   - Short-lived Access JWT (`15m`)
   - Long-lived Refresh Token (`7d`) stored in an `HttpOnly; SameSite=Strict` cookie
4. **Refresh Token Rotation & Reuse Detection:** Rotating issues a new pair and invalidates the old token; replaying an already-used refresh token immediately revokes the entire token family!

---

## Live Showcase Script

```bash
npm --workspace=day-2/03-jwt-authentication start
```

Run in a second terminal:

```bash
# 1. Login as Alice (save accessToken & refreshToken)
curl -i -c cookies.txt -X POST -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"Password123!"}' \
  http://localhost:3013/api/v1/auth/login

# 2. Inspect decoded Header & Payload (show why secrets NEVER go in JWT payload!)
# curl -s -X POST -H "Content-Type: application/json" -d '{"token":"<ACCESS_TOKEN>"}' \
#   http://localhost:3013/api/v1/auth/inspect | jq .

# 3. Call protected endpoint with Bearer token
# curl -s -H "Authorization: Bearer <ACCESS_TOKEN>" http://localhost:3013/api/v1/orders | jq .

# 4. Tamper with 1 character of signature -> 403 INVALID_TOKEN
# 5. Rotate refresh token using cookie jar (-b cookies.txt)
curl -s -b cookies.txt -c cookies.txt -X POST http://localhost:3013/api/v1/auth/refresh | jq .

# 6. Replay the OLD refresh token -> 403 REFRESH_TOKEN_REUSE_DETECTED!
```

> **Trainer Bridge to Module 4:** JWTs authenticate *first-party* users logging into our app. What if a third-party app wants *delegated, scoped* access on a user's behalf—or a microservice needs Machine-to-Machine tokens? That's **OAuth 2.0**!
