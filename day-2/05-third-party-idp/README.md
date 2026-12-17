# Day 2 Module 5: Third-Party Identity Provider (IdP) Integration

> **Reference Slide:** Slide 27 (`Google & GitHub OAuth 2.0 Integration`)

---

## Key Concepts Showcased

1. **Google OAuth 2.0 / OIDC (`/auth/google` -> `/auth/google/callback`):** Requests `openid email profile` scopes, validates `state`, exchanges code via back-channel `POST`, and fetches UserInfo.
2. **GitHub OAuth 2.0 (`/auth/github` -> `/auth/github/callback`):** Requests `read:user user:email`, exchanges code at `/login/oauth/access_token`, and fetches GitHub profile with `Authorization: Bearer`.
3. **Federated User Upsert & App Session JWT:** Links the external IdP identity (`google:1001` or `github:884422`) to a local user and issues our own app JWT for `/api/v1/me`.
4. **Credential Hygiene (`.env.example`):** Keeps `CLIENT_ID` and `CLIENT_SECRET` out of source code and defaults to a local **Mock IdP (`port 4015`)** so classroom demos work offline.

---

## Live Showcase Script (2 Terminals)

**Terminal 1 — Start Mock Google & GitHub IdP:**
```bash
npm --workspace=day-2/05-third-party-idp run start:idp
```

**Terminal 2 — Start Our Express App:**
```bash
npm --workspace=day-2/05-third-party-idp start
```

**Browser Demo:**
- Open `http://localhost:3015/auth/google` -> Click **Continue as Demo Google User** -> inspect returned `user` and `appAccessToken`.
- Open `http://localhost:3015/auth/github` -> Click **Continue as Demo GitHub User** -> inspect returned `user` and `appAccessToken`.

**CLI Demo (auto-approve redirect):**
```bash
curl -sL "http://localhost:3015/auth/google?auto_approve=true" | jq .
curl -sL "http://localhost:3015/auth/github?auto_approve=true" | jq .
```

> **Trainer Bridge to Module 6:** So far, our app always *pulls* data or handles incoming user requests. What happens when an external system like Stripe needs to *push* an asynchronous `payment.succeeded` event back to us? That's **Webhooks**!
