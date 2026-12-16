# Module 1: REST API Architecture and Fundamentals

> **Reference Slides:** Slides 2–11 (`Core REST Design Standards`, `Request-Response Pipeline`, `Endpoint Naming`, `HTTP Methods`, `Status Codes`, `Headers & Media Types`, `Params & Payloads`)

---

## Learning Objectives

1. Understand REST architectural constraints: **Client-Server**, **Stateless Server**, **Uniform Interface**, and **HATEOAS** (`_links`).
2. Distinguish **RPC/Action anti-patterns** from **RESTful resource URIs**.
3. Use `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` with proper **idempotency** and **HTTP status codes**.
4. Inspect `Content-Type`, `Accept`, `Location`, and `Allow` headers on the wire.
5. Contrast **path parameters**, **query parameters**, and **JSON request payloads**.

---

## Resource Naming Standards (Slide 4)

| RPC Anti-Pattern (Avoid) | RESTful Resource URI (Use) | Meaning |
|--------------------------|----------------------------|---------|
| `GET /getOrder?id=123` | `GET /api/v1/orders/123` | Fetch order `123` |
| `POST /order/edit?id=123` | `PUT /api/v1/orders/123` | Replace order `123` |
| `POST /deleteOrderItem/abc` | `DELETE /api/v1/orders/123/items/abc` | Delete item `abc` |

## HTTP Methods & Status Codes (Slides 6 & 8)

| Method | Action | Safe? | Idempotent? | Typical Status |
|--------|--------|-------|-------------|----------------|
| `GET` | Read resource / collection | Yes | Yes | `200 OK` / `404 Not Found` |
| `POST` | Create new child resource | No | No | `201 Created` + `Location` |
| `PUT` | Replace entire resource | No | Yes | `204 No Content` |
| `PATCH` | Partial resource update | No | Conditional | `200 OK` or `204 No Content` |
| `DELETE` | Remove resource | No | Yes | `204 No Content` |

Additional status codes showcased in `src/server.js`:
- `400 Bad Request` — Invalid query parameter or malformed JSON
- `405 Method Not Allowed` — Unsupported verb on URI (includes `Allow` header)
- `415 Unsupported Media Type` — Missing or non-JSON `Content-Type` header

---

## Live Showcase Script

Start the raw Node.js HTTP server (zero frameworks—so learners see how HTTP actually works before Express):

```bash
npm --workspace=day-1/01-rest-fundamentals start
```

Run these `curl -i` commands in a second terminal to inspect status lines and headers live:

```bash
# 1. List all orders (JSON + HATEOAS _links)
curl -i http://localhost:3001/api/v1/orders

# 2. Query Parameters (filtering & pagination limit)
curl -i "http://localhost:3001/api/v1/orders?status=CONFIRMED&limit=1"

# 3. Content Negotiation via Accept header
curl -i -H "Accept: text/plain" http://localhost:3001/api/v1/orders

# 4. Path Parameter lookup & 404 Not Found
curl -i http://localhost:3001/api/v1/orders/123
curl -i http://localhost:3001/api/v1/orders/999

# 5. Unsupported Media Type (415) when Content-Type is wrong
curl -i -X POST -H "Content-Type: text/plain" -d "hello" http://localhost:3001/api/v1/orders

# 6. Create Resource (201 Created + Location header)
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"customerName":"Neha Singh","items":[{"itemId":"mon1","name":"4K Monitor","quantity":1,"unitPrice":350}]}' \
  http://localhost:3001/api/v1/orders

# 7. Partial Update (PATCH -> 200 OK) & Full Replace (PUT -> 204 No Content)
curl -i -X PATCH -H "Content-Type: application/json" \
  -d '{"status":"CONFIRMED"}' http://localhost:3001/api/v1/orders/125

curl -i -X PUT -H "Content-Type: application/json" \
  -d '{"customerName":"Neha Singh","status":"SHIPPED","items":[{"itemId":"mon1","name":"4K Monitor","quantity":2,"unitPrice":350}]}' \
  http://localhost:3001/api/v1/orders/125

# 8. Method Not Allowed (405 + Allow header) & Delete (204)
curl -i -X DELETE http://localhost:3001/api/v1/orders
curl -i -X DELETE http://localhost:3001/api/v1/orders/125
```

> **Trainer Bridge to Module 2:** Point out all the manual regex matching, `req.on('data')` stream buffering, and header checks in `src/server.js`. Ask: *"What happens when our API grows to 30 endpoints?"* — This leads directly into Express.js in Module 2.
