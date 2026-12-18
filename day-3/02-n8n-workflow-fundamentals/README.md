# Day 3 Module 2: n8n Architecture and Workflow Automation

---

## Key Concepts Showcased

1. **n8n Data Model (`[{ json: { ... } }]`):** Every node passes an array of item objects between nodes; downstream nodes execute once per item.
2. **Triggers vs. Action Nodes:**
   - **Manual Trigger** (`01-manual-order-transform.json`) for interactive testing & debugging.
   - **Schedule Trigger** (`02-scheduled-order-digest.json`) for automated background runs once **Active** is toggled on.
3. **Expressions & Branching:** Using `{{ $json.totalAmount }}` inside **IF** and **Set** nodes to route VIP vs. Standard orders.

---

## Launch n8n Locally

From `day-3/`:
```bash
docker compose up -d
# Open http://localhost:5678 in your browser
```
*(Alternative without Docker: `npx n8n start`)*

## Live Showcase Script

1. Run the Node.js item-model preview in terminal first so learners grasp the `[{ json }]` shape:
   ```bash
   npm --workspace=day-3/02-n8n-workflow-fundamentals run demo
   ```
2. Open `http://localhost:5678` → **Create Workflow** → **`...` → Import from File** → select [`01-manual-order-transform.json`](./workflows/01-manual-order-transform.json).
3. Click **Execute Workflow** and click each node to inspect **Input** vs **Output** JSON tables (`Seed Order Items` → `High Value Order?` → `Tag VIP Priority` / `Tag Standard`).
4. Import [`02-scheduled-order-digest.json`](./workflows/02-scheduled-order-digest.json) to contrast **Manual** execution with **Active / Scheduled** automated execution.

> **Trainer Bridge to Module 3:** Static seed data in a Code node isn't enough—real workflows must talk to external REST APIs using **HTTP Request** nodes, authentication headers, and error handling!

---

## Cognigy Mapping (PDF Page 8)

| n8n Building Block | Cognigy Equivalent |
|---|---|
| **Workflow & Nodes** | **Cognigy Flow & its Nodes** |
| **Triggers** (Manual / Schedule / Webhook) | **Cognigy Endpoints** |
| **Workflow Data & JSON Payloads (`$json`)** | **`Input` and `Context` Objects** |
| **n8n Code Node** | **Cognigy Code Node** |
