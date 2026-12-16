# Module 3: API Implementation and Error Handling

> **Reference Slides:** Slides 11, 14–15 (`Async Flow`, `Schema Validation`, `Custom & Centralized Error Handling`)

---

## What Changed from Module 2?

Module 3 upgrades our Express API with production-grade reliability:

1. **Async Repository & `asyncHandler` (`src/repositories/orderRepository.js`, `src/middlewares/asyncHandler.js`):** Simulates async database I/O and guarantees rejected Promises reach Express error middleware via `next(err)`.
2. **Zod Request Validation (`src/schemas/orderSchemas.js`, `src/middlewares/validate.js`):** Declaratively validates `req.params`, `req.query`, and `req.body`, returning consistent `400 Bad Request` field-level errors.
3. **Custom `AppError` Hierarchy (`src/errors/AppError.js`):** `BadRequestError` (400), `NotFoundError` (404), `ConflictError` (409), and `UnsupportedMediaError` (415).
4. **Centralized 4-Arg Error Middleware (`src/middlewares/errorHandler.js`):** Uniform `{ status: 'error', error: { code, message, details, requestId } }` envelope, catches malformed JSON `SyntaxError`, and sanitizes unexpected `500` errors when `NODE_ENV=production`.
5. **Debugging & Tracing (`src/middlewares/requestId.js`, `src/middlewares/requestLogger.js`):** Every request receives/propagates an `X-Request-ID` header and emits structured JSON logs with latency.

---

## Live Showcase Script

```bash
npm --workspace=day-1/03-crud-validation-errors start
```

Run in a second terminal:

```bash
# 1. Paginated list with metadata
curl -s "http://localhost:3003/api/v1/orders?page=1&limit=2" | jq .

# 2. Zod validation error (400) + X-Request-ID tracing
curl -i -X POST -H "Content-Type: application/json" -H "X-Request-ID: demo-req-01" \
  -d '{"customerName":"A","items":[{"itemId":"","name":"X","quantity":0,"unitPrice":-5}]}' \
  http://localhost:3003/api/v1/orders

# 3. Malformed JSON (400 INVALID_JSON)
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"customerName": "oops"' \
  http://localhost:3003/api/v1/orders

# 4. Business state conflict (409 CONFLICT — Order 125 is already SHIPPED)
curl -i -X DELETE http://localhost:3003/api/v1/orders/125

# 5. Unexpected 500 error & debugging via X-Request-ID
curl -i http://localhost:3003/api/v1/debug/boom
# Compare with NODE_ENV=production node src/server.js -> hides internal message!
```

> **Trainer Bridge to Module 4:** Typing `curl` commands for 10 endpoints and manually checking status codes doesn't scale. In Module 4, we import this exact API into **Postman** and automate every positive & negative assertion!
