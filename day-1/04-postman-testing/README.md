# Module 4: API Testing using Postman

> **Reference Slide:** Slide 16 (`API Testing & Automation with Postman`)

---

## Artifacts Included

| File | Purpose |
|------|---------|
| [`postman/nice-orders-api.postman_collection.json`](./postman/nice-orders-api.postman_collection.json) | Complete collection with 3 folders, pre-request scripts, and `pm.test()` assertions |
| [`postman/local-dev.postman_environment.json`](./postman/local-dev.postman_environment.json) | Local environment (`baseUrl = http://localhost:3003/api/v1`) |
| [`postman/qa-staging.postman_environment.json`](./postman/qa-staging.postman_environment.json) | Example QA environment showing environment switching |

---

## Live Showcase Guide

### 1. Start the Target API (Module 3)
```bash
npm --workspace=day-1/03-crud-validation-errors start
```

### 2. Import into Postman Workspace
1. Open Postman -> **Workspaces** -> create or select `NICE API Training`.
2. Click **Import** and drag in:
   - `postman/nice-orders-api.postman_collection.json`
   - `postman/local-dev.postman_environment.json`
   - `postman/qa-staging.postman_environment.json`
3. Select **Local Dev (Module 3 API)** in the top-right environment dropdown.

### 3. Walk Through Key Postman Features Live
- **Variables & Environments:** Hover over `{{baseUrl}}` to show environment resolution; switch briefly to `QA Staging` to show zero hardcoded URLs.
- **Headers, Query Params & Bodies:** Open `GET List Orders` (**Params** tab) and `POST Create Order` (**Headers** + **Body -> raw -> JSON**).
- **Pre-request Scripts & Postman Console:** Show `POST Create Order` -> **Scripts -> Pre-request**, which generates `{{traceId}}` and logs to **View -> Show Postman Console** (`Cmd+Opt+C`).
- **Response Validation & Chaining:** Show `pm.collectionVariables.set('orderId', json.data.id)` in `POST Create Order` -> **Scripts -> Post-response**. Then run `GET Order By ID`, `PUT`, `PATCH`, `DELETE`, and `GET Deleted Order (Verify 404)` seamlessly!
- **Negative Tests:** Run Folder `03 - Validation & Error Handling` to show automated assertions for `400`, `415`, and `409`.

### 4. Collection Runner & Newman CLI (CI/CD Automation)
- **GUI:** Click the collection `...` -> **Run collection** -> Run all 12 requests and inspect the Pass/Fail summary.
- **CLI (Newman):**
  ```bash
  npx newman run day-1/04-postman-testing/postman/nice-orders-api.postman_collection.json \
    -e day-1/04-postman-testing/postman/local-dev.postman_environment.json
  ```
