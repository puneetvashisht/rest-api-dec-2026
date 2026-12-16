# Hands-On Exercise: Mock CRM API (Customers & Support Cases)

> **When to assign:** Right after **Module 3 (API Implementation and Error Handling)**.
> **Target Audience:** AI Interaction Engineers (IEs) — this mock CRM API mirrors the backend services your **Cognigy** flows call in production and is reused in **Module 4 (Postman)** and **Module 5 (Third-Party Client Integration)**.

---

## Scenario Overview

Build a **Mock CRM REST API** exposing **Customers** and **Support Cases** with:
- Layered Express structure (`routes`, `controllers`, `services`, `middlewares`, `errors`)
- Request validation using **Zod** (`400 Bad Request`)
- Custom **`AppError`** classes (`NotFoundError` `404`, `ConflictError` `409`)
- **`asyncHandler`** + **4-argument centralized error middleware**
- **`X-Request-ID`** tracing header on every request/error response

---

## Cognigy Mapping (Why You Are Building This)

| Exercise Component | Equivalent in Cognigy |
|---|---|
| `GET /api/v1/customers?email=...` | **HTTP Request node** looking up caller profile by email/phone |
| Zod validation + DTO formatting (`slaHours` by `tier`) | **Code node (JavaScript)** preparing payloads & reshaping responses into `Context` via **CognigyScript** |
| `POST /api/v1/cases` (`201 Created`) | **HTTP Request node** creating a CRM support case |
| `400` / `404` / `409` JSON error envelope | **Flow branching on HTTP status codes** to return a user-friendly fallback message |
| `async` repository + `crmClient.js` timeouts/errors | **HTTP Request node** async execution, **Timeout (8s default)**, **Retry attempts**, or **Cognigy Functions** |

---

## Starter Files & Instructions

Work inside [`starter/`](./starter/src/app.js):

```bash
# Run starter server (port 3009)
npm --workspace=day-1/exercises/crm-api-exercise/starter start
```

### Tasks to Complete

1. **Task 1 — Request Correlation & Central Error Handler (`starter/src/app.js`):**
   - Add middleware to read/generate `X-Request-ID` and set it on `res`.
   - Implement the 4-argument Express error middleware `(err, req, res, next)` formatting `AppError` into `{ status: 'error', error: { code, message, details, requestId } }` and catching malformed JSON `SyntaxError` as `400 INVALID_JSON`.
2. **Task 2 — Customer Lookup Endpoints:**
   - `GET /api/v1/customers` — support optional `?email=` query filter.
   - `GET /api/v1/customers/:customerId` — throw `NotFoundError` (`404`) if missing.
3. **Task 3 — Support Cases CRUD + Validation (`zod`):**
   - `GET /api/v1/cases` — support `?customerId=` and `?status=` filters.
   - `POST /api/v1/cases` — validate `{ customerId, subject, description, priority }` with Zod; verify the customer exists (`404` if not); compute `slaHours` (`4` for `ENTERPRISE`, `24` for `STANDARD`); return `201 Created` + `Location` header.
   - `PATCH /api/v1/cases/:caseId` — validate partial fields (`status`, `priority`, `resolutionNote`); throw `ConflictError` (`409`) if the case is already `CLOSED`.
   - `DELETE /api/v1/cases/:caseId` — throw `ConflictError` (`409`) if `CLOSED`; otherwise delete and return `204 No Content`.
4. **Task 4 — Test in Postman:**
   - Create a Postman collection targeting `http://localhost:3009/api/v1` covering happy-path Customer Lookup → Case Create → Patch → Delete and negative tests (`400`, `404`, `409`).
5. **Task 5 — Client Integration (`Bonus / After Module 5`):**
   - Write a Node.js client (see [`solution/client/crmClient.js`](./solution/client/crmClient.js)) using `fetch` + `AbortSignal.timeout()` that looks up a customer by email, creates a case, and handles `404`/`400`/`5xx` errors cleanly.

---

## Reference Solution (For Trainer Walkthrough)

```bash
# Run the complete reference solution (port 3009)
npm --workspace=day-1/exercises/crm-api-exercise/solution start

# Run automated solution tests
npm --workspace=day-1/exercises/crm-api-exercise/solution test
```
