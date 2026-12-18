# Day 3 Module 4: Webhook-Based Workflow Automation

---

## Key Concepts Showcased

1. **n8n Webhook Trigger (`05-order-event-webhook-automation.json`):** Exposes `/webhook-test/order-events` (testing) and `/webhook/order-events` (active production).
2. **Express ↔ n8n Event Loop (`src/app.js`):**
   - `POST /api/v1/orders` creates an order and emits a signed `order.created` webhook (`X-Webhook-Secret`, `X-Hub-Signature-256`) to n8n.
   - `POST /api/v1/orders/:orderId/refund-request` emits `order.refund_requested`.
   - n8n verifies the secret, routes by event type, calls back `POST /api/v1/notifications/audit`, and sends `Respond to Webhook` (`200`).

---

## Live Showcase Script

1. Start the Express Producer API (`port 3024`):
   ```bash
   npm run start:d3:04
   ```
2. In n8n (`http://localhost:5678`), import [`05-order-event-webhook-automation.json`](./workflows/05-order-event-webhook-automation.json) and click **Listen for Test Event** on the Webhook node.
3. Trigger an order event from Express:
   ```bash
   curl -s -X POST -H "Content-Type: application/json" \
     -d '{"customerName":"Rohan Kapoor","totalAmount":310}' \
     http://localhost:3024/api/v1/orders | jq .
   ```
4. Inspect the execution in n8n AND verify the callback audit in Express:
   ```bash
   curl -s http://localhost:3024/api/v1/notifications/audit | jq .
   ```

> **Trainer Bridge to Module 5:** Our n8n workflow can now react to events and route based on fixed `IF` rules. What if a customer sends a free-text message like *"My keyboard key is stuck, can I swap or refund?"* Fixed rules break—we need **AI / LLM nodes & Agents** with strict output validation!

---

## Cognigy Mapping (PDF Page 9)

- **n8n Webhook Trigger (`/webhook/order-events`)** → Cognigy **Webhook & REST Endpoints** and the **`inject` API** (external system pushes an event into an ongoing conversation).
- **Mid-Conversation CRM Update (`POST /api/v1/cognigy/notify-preview`)** → Cognigy **`notify` API** sending a real-time CRM update back to the active user session.
