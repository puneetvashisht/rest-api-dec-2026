# Day 3 Module 3: REST API Integration using n8n

---

## Key Concepts Showcased

1. **HTTP Request Node Configuration:** `GET`, `POST`, `PUT`, and `DELETE`, passing query params (`?status=PENDING`), custom headers (`X-API-Key`), and dynamic JSON bodies (`{{ $json.data.id }}`).
2. **Authentication Patterns in n8n:**
   - **API Key Header** (`03-orders-crud-http-nodes.json`)
   - **OAuth 2.0 Client Credentials** (`04-oauth2-client-credentials-n8n.json` — swap client credentials for a Bearer JWT, or configure n8n's built-in **OAuth2 API Credential**).
3. **API Error Handling in n8n:** Using **`onError: "continueErrorOutput"`** to route `404`/`400`/`500` responses to a dedicated recovery branch instead of crashing the workflow.

---

## Live Showcase Script

1. Start the target Orders REST API (`port 3023`):
   ```bash
   npm run start:d3:03
   ```
2. Import [`03-orders-crud-http-nodes.json`](./workflows/03-orders-crud-http-nodes.json) into n8n (`http://localhost:5678`).
   *(Note: If running n8n without Docker via `npx n8n`, replace `host.docker.internal` with `localhost`.)*
3. Execute the workflow and point out:
   - Query param filtering on `GET Pending Orders`.
   - Dynamic URI & body expressions (`{{ $json.data.id }}`) on `PUT Confirm Order` and `DELETE Order`.
   - The red **Error Output** branch firing gracefully on `GET Missing Order (404)`.
4. Import [`04-oauth2-client-credentials-n8n.json`](./workflows/04-oauth2-client-credentials-n8n.json) to show token acquisition + `Bearer {{ $json.access_token }}` injection.

> **Trainer Bridge to Module 4:** Clicking Execute manually is pulling data on demand. How does our Express API *push* real-time events to n8n the instant an order is created or a refund is requested? **n8n Webhook Triggers**!
