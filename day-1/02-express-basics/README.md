# Module 2: Building REST APIs using Node.js and Express.js

> **Reference Slides:** Slides 3, 7, 9–13 (`Express Pipeline`, `Mapping HTTP Verbs`, `Headers & Params`, `Project Structure & App Setup`, `Modular Routing & Middleware`)

---

## What Changed from Module 1?

In Module 1 we parsed URLs with regex, buffered `req.on('data')` streams manually, and wrote giant `if/else` blocks. Module 2 introduces **Express.js** and a clean layered architecture matching Slide 12:

```text
src/
├── config/       # Env variables & app settings (env.js)
├── routes/       # Express Router endpoints (index.js, orderRoutes.js)
├── controllers/  # HTTP req/res orchestration (orderController.js)
├── services/     # Core business logic & DTO transformation (orderService.js)
├── middlewares/  # Logging & Content-Type guards (requestLogger.js)
├── app.js        # Express instance, helmet, cors, express.json()
└── server.js     # HTTP listener entry point
```

---

## Key Concepts Showcased

1. **Express App Configuration (`src/app.js`):** `helmet()`, `cors()`, `express.json()`, and mounting versioned routers under `/api/v1`.
2. **Modular Routing & Route-Level Middleware (`src/routes/orderRoutes.js`):** Applying `requireJsonContentType` only to `POST`/`PUT`/`PATCH` routes.
3. **Request Binding (`src/controllers/orderController.js`):** Using `req.params`, `req.query`, `req.body`, `req.accepts()`, and `req.is()`.
4. **JSON Payload Transformation / DTOs (`src/services/orderService.js`):** Notice internal persistence fields (`warehouseCode`, `internalMarginPct`, `createdEpochMs`) are transformed by `toOrderDto()` into clean public fields (`totalAmount`, `itemCount`, `lineTotal`, `createdAt`).

---

## Live Showcase Script

```bash
npm --workspace=day-1/02-express-basics start
```

Run in a second terminal:

```bash
# 1. Health endpoint
curl -i http://localhost:3002/api/v1/health

# 2. Notice DTO transformation (internal warehouseCode/margin hidden; totalAmount computed)
curl -s http://localhost:3002/api/v1/orders/123 | jq .

# 3. Create order (201 + Location)
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"customerName":"Vikram Joshi","items":[{"itemId":"ssd1","name":"NVMe 1TB","quantity":2,"unitPrice":95}]}' \
  http://localhost:3002/api/v1/orders

# 4. Slide 11 combined params + query + body on nested item resource
curl -i -X PUT -H "Content-Type: application/json" \
  -d '{"quantity":3,"unitPrice":95}' \
  "http://localhost:3002/api/v1/orders/125/items/ssd1?notify=true"

# 5. Verify updated totalAmount (3 * 95 = 285)
curl -s http://localhost:3002/api/v1/orders/125 | jq .
```

> **Trainer Bridge to Module 3:** Try sending invalid data like `{"customerName": "", "items": [{"quantity": -5}]}` or malformed JSON `{bad`. Notice inline `if` validation in controllers gets messy fast, and unhandled errors aren't centralized yet. Module 3 solves this with **Zod validation**, **async wrappers**, and **centralized `AppError` handling**.
