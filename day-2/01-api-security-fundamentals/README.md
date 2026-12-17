# Day 2 Module 1: API Security Fundamentals

## Learning Objectives

1. **Authentication (AuthN) vs. Authorization (AuthZ):** Who are you (`401`) vs. what are you allowed to access (`403`).
2. **HTTPS & Security Headers:** Using `helmet()`, strict `cors()` origin allowlists, and `X-Forwarded-Proto` TLS enforcement behind load balancers.
3. **Access Control & Credential Hygiene:** Ownership checks, Role-Based Access Control (RBAC), environment secrets, and redacting credentials in logs.
4. **Common API Security Risks (OWASP API Top 10):**
   - **API1 (BOLA / IDOR):** Alice cannot fetch Bob's order `124`.
   - **API3 (Excessive Data Exposure & Mass Assignment):** Strips `internalCostCents`; ignores `totalAmount` / `status` tampering in `PATCH`.
   - **API4 (Unrestricted Resource Consumption):** Payload size limit (`16kb`) and rate limiting (`429 Too Many Requests`).

---

## Live Showcase Script

```bash
npm --workspace=day-2/01-api-security-fundamentals start
```

Run in a second terminal:

```bash
# 1. Inspect Helmet security headers
curl -I http://localhost:3011/api/v1/health

# 2. 401 Unauthenticated (missing identity)
curl -i http://localhost:3011/api/v1/orders/123

# 3. 403 Forbidden — BOLA/IDOR protection (Alice trying to read Bob's order 124)
curl -i -H "X-Demo-Credential: alice-cred" http://localhost:3011/api/v1/orders/124

# 4. 200 OK — Alice reads her own order (notice internalCostCents is stripped)
curl -s -H "X-Demo-Credential: alice-cred" http://localhost:3011/api/v1/orders/123 | jq .

# 5. Mass Assignment attempt — totalAmount: 0 and status: "PAID" are ignored!
curl -s -X PATCH -H "Content-Type: application/json" -H "X-Demo-Credential: alice-cred" \
  -d '{"shippingNote":"Call at gate","totalAmount":0,"status":"PAID"}' \
  http://localhost:3011/api/v1/orders/123 | jq .

# 6. 403 RBAC vs Admin access
curl -i -H "X-Demo-Credential: alice-cred" http://localhost:3011/api/v1/admin/audit-summary
curl -i -H "X-Demo-Credential: admin-cred" http://localhost:3011/api/v1/admin/audit-summary

# 7. HTTPS enforcement demo (restart with REQUIRE_HTTPS=true)
REQUIRE_HTTPS=true RATE_LIMIT_MAX=3 RATE_LIMIT_WINDOW_MS=60000 npm --workspace=day-2/01-api-security-fundamentals start
# REQUIRE_HTTPS=true npm --workspace=day-2/01-api-security-fundamentals start
# Plain HTTP -> 426; X-Forwarded-Proto: https -> 200
```

> **Trainer Bridge to Module 2:** `X-Demo-Credential` is obviously just a placeholder! Now let's implement our first real machine-to-machine credential mechanism: **Cryptographic API Keys**.
