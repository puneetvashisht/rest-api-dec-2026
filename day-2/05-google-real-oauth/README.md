# Real Google OAuth 2.0 + OIDC + PKCE Showcase

> **Companion to:** [`day-2/05-third-party-idp`](../05-third-party-idp/README.md) (offline mock IdP).
> **Purpose:** Demonstrate **live Sign in with Google** in a browser so participants see the real Google account chooser, consent screen, PKCE + `state` validation, Google OIDC `id_token` claims, and local app session issuance end to end.

---

## Step 1: Create Google OAuth Credentials (5 Minutes)

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Create (or select) a project, then configure **OAuth consent screen**:
   - User Type: **External**
   - App name: `NICE API Training Demo`
   - Scopes: `openid`, `email`, `profile`
   - **Test users:** Add your own Gmail address (and participant emails if they will click login during the demo while app is in Testing mode).
3. Go to **Credentials → + Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins: `http://localhost:3018`
   - **Authorized redirect URIs:**
     ```text
     http://localhost:3018/auth/google/callback
     ```
4. Copy the **Client ID** and **Client Secret**.

---

## Step 2: Configure `.env` and Start the App

```bash
cd day-2/05-google-real-oauth
cp .env.example .env
```

Edit `.env` and paste your real `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`:
```env
PORT=3018
APP_BASE_URL=http://localhost:3018
APP_JWT_SECRET=any-random-32-character-secret
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your-secret
```

Start the server from the repository root:
```bash
npm run start:d2:05:google
```
Open **`http://localhost:3018`** in your browser and click **Continue with Google →**.

---

## Step 3: What to Explain to Participants During the Live Demo

Walk through [`src/app.js`](./src/app.js) and [`src/services/googleOauth.js`](./src/services/googleOauth.js) as you click through the browser:

1. **Authorization Redirect (`/auth/google`):**
   - Look at the browser address bar on `accounts.google.com`: point out `client_id`, `redirect_uri`, `scope=openid email profile`, `state` (CSRF protection), and `code_challenge` (`S256` PKCE).
   - Mention `prompt=select_account consent` ensures Google shows the consent screen live in class even if you are already signed into Gmail.
2. **Consent & Callback (`/auth/google/callback`):**
   - Google redirects back with `?code=...&state=...` — **no tokens ever appear in the URL!**
   - The backend verifies `state` against `pendingTransactions` (`400 INVALID_STATE` if tampered/replayed).
3. **Back-Channel Token Exchange (`https://oauth2.googleapis.com/token`):**
   - Server-to-server `POST` sends `code` + `client_secret` + PKCE `code_verifier`.
   - Google returns `access_token` + OIDC `id_token`.
4. **OIDC `id_token` + UserInfo Verification:**
   - `inspectAndValidateIdToken()` checks `iss` (`https://accounts.google.com`) and `aud === GOOGLE_CLIENT_ID`.
   - `fetchGoogleUserInfo()` calls `https://openidconnect.googleapis.com/v1/userinfo` with the Google Bearer token.
5. **Local App Session (`HttpOnly; SameSite=Lax`) & Dashboard (`/dashboard`):**
   - **Key security architecture point:** We keep Google's tokens on the server and mint **our own** `app_session` JWT in an `HttpOnly` cookie.
   - Note why `SameSite=Lax` (not `Strict`) is used on OAuth login cookies: browsers withhold `SameSite=Strict` cookies on cross-site top-level redirects returning from `accounts.google.com`.
   - On `/dashboard`, show participants both panels: **1. Google's OIDC `id_token` claims** vs **2. Our App's Session JWT**, then click **Call `GET /api/v1/orders`**.

### Cognigy Mapping (For NiCE IEs)
- The exact values you registered in Google Cloud Console (`client_id`, `client_secret`, `scopes`, `token URL`, `redirect_uri`) are what a customer gives you to configure an **OAuth2 Connection** in Cognigy.
