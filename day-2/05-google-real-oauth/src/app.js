const crypto = require('node:crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const env = require('./config/env');
const {
  generatePkcePair,
  isGoogleConfigured,
  buildGoogleAuthUrl,
  exchangeCodeForGoogleTokens,
  inspectAndValidateIdToken,
  fetchGoogleUserInfo
} = require('./services/googleOauth');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createApp({
  appBaseUrl = env.appBaseUrl,
  appJwtSecret = env.appJwtSecret,
  google = env.google
} = {}) {
  const app = express();
  // Allow Google profile avatar images on the dashboard page
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'https://*.googleusercontent.com', 'data:'],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"]
        }
      }
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  // Short-lived auth transactions: state -> { codeVerifier, createdAt }
  const pendingTransactions = new Map();
  // Demo user store keyed by Google subject ID ("sub")
  const usersByGoogleSub = new Map();
  // Demo orders belonging to authenticated users
  const sampleOrders = [
    { id: 123, item: 'Mechanical Keyboard', totalAmount: 240, status: 'CONFIRMED' },
    { id: 124, item: 'USB-C Dock', totalAmount: 85, status: 'PENDING' }
  ];

  const redirectUri = `${appBaseUrl}/auth/google/callback`;

  function issueAppSessionJwt(user) {
    return jwt.sign(
      {
        sub: user.id,
        googleSub: user.googleSub,
        email: user.email,
        name: user.name,
        picture: user.picture,
        provider: 'google'
      },
      appJwtSecret,
      { expiresIn: '30m', issuer: 'nice-real-google-oauth-demo' }
    );
  }

  function requireAppAuth(req, res, next) {
    const bearer = (req.get('Authorization') || '').split(' ')[1];
    const token = bearer || req.cookies?.app_session;
    if (!token) {
      return res.status(401).json({ status: 'error', error: { code: 'UNAUTHENTICATED', message: 'Sign in with Google first' } });
    }

    return jwt.verify(token, appJwtSecret, { issuer: 'nice-real-google-oauth-demo' }, (err, claims) => {
      if (err) {
        return res.status(401).json({ status: 'error', error: { code: 'INVALID_SESSION', message: err.message } });
      }
      req.user = claims;
      return next();
    });
  }

  // 1. Landing Page: Shows "Sign in with Google" or setup warning if .env isn't filled yet
  app.get('/', (req, res) => {
    const configured = isGoogleConfigured(google);
    res.status(200).send(`<!doctype html>
<html>
<head><meta charset="utf-8" /><title>Google OAuth 2.0 + OIDC Demo</title></head>
<body style="font-family:system-ui,sans-serif;max-width:680px;margin:48px auto;padding:0 20px;line-height:1.5;color:#0f172a">
  <p style="font-family:monospace;color:#16a34a;font-weight:700;margin-bottom:4px">DAY 2 MODULE 5 // REAL GOOGLE OAUTH 2.0 + OIDC + PKCE</p>
  <h1 style="margin-top:0">Sign in with Google Showcase</h1>
  ${
    configured
      ? `<p>Configured with Client ID: <code>${escapeHtml(google.clientId.slice(0, 24))}...</code></p>
         <p>Redirect URI: <code>${escapeHtml(redirectUri)}</code></p>
         <a href="/auth/google" style="display:inline-block;background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">
           Continue with Google →
         </a>`
      : `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:16px;border-radius:8px">
           <strong>Google OAuth Credentials Not Configured Yet</strong>
           <ol>
             <li>Copy <code>.env.example</code> to <code>.env</code> inside <code>day-2/05-google-real-oauth/</code>.</li>
             <li>Create an OAuth Client ID (Web application) in Google Cloud Console.</li>
             <li>Add Authorized Redirect URI: <code>${escapeHtml(redirectUri)}</code></li>
             <li>Paste <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> into <code>.env</code> and restart the server.</li>
           </ol>
         </div>`
  }
</body>
</html>`);
  });

  // 2. Initiate Google OAuth 2.0 + PKCE Redirect
  app.get('/auth/google', (req, res) => {
    if (!isGoogleConfigured(google)) {
      return res.status(500).json({
        status: 'error',
        error: { code: 'GOOGLE_NOT_CONFIGURED', message: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env' }
      });
    }

    const state = crypto.randomBytes(16).toString('hex');
    const { codeVerifier, codeChallenge } = generatePkcePair();

    pendingTransactions.set(state, {
      codeVerifier,
      createdAt: Date.now()
    });

    const authUrl = buildGoogleAuthUrl({
      googleConfig: google,
      redirectUri,
      state,
      codeChallenge
    });

    return res.redirect(302, authUrl);
  });

  // 3. Google Redirects Back Here With ?code=...&state=...
  app.get('/auth/google/callback', async (req, res) => {
    try {
      const { code, state, error: oauthError, error_description: errorDesc } = req.query;

      if (oauthError) {
        return res.status(400).send(`<h2>Google Consent Denied/Failed</h2><p>${escapeHtml(oauthError)}: ${escapeHtml(errorDesc)}</p><a href="/">Back</a>`);
      }

      const tx = pendingTransactions.get(state);
      if (!tx) {
        return res.status(400).json({
          status: 'error',
          error: { code: 'INVALID_STATE', message: 'CSRF state missing, expired, or already used' }
        });
      }
      pendingTransactions.delete(state);

      // Step 3a: Back-channel swap authorization code + PKCE verifier for Google tokens
      const googleTokens = await exchangeCodeForGoogleTokens({
        googleConfig: google,
        code: String(code),
        codeVerifier: tx.codeVerifier,
        redirectUri
      });

      // Step 3b: Validate & inspect Google's OIDC id_token
      const idTokenInfo = inspectAndValidateIdToken(googleTokens.id_token, google.clientId);

      // Step 3c: Fetch verified profile from Google UserInfo endpoint
      const profile = await fetchGoogleUserInfo({
        googleConfig: google,
        accessToken: googleTokens.access_token
      });

      // Step 3d: Upsert local user & mint OUR app's session JWT (never ship Google tokens to client!)
      const localUser = {
        id: `usr_google_${profile.sub}`,
        googleSub: profile.sub,
        email: profile.email,
        emailVerified: Boolean(profile.email_verified),
        name: profile.name,
        picture: profile.picture || '',
        lastLoginAt: new Date().toISOString(),
        oidcIdTokenClaims: idTokenInfo.claims
      };
      usersByGoogleSub.set(profile.sub, localUser);

      const appJwt = issueAppSessionJwt(localUser);

      // Note: SameSite=Lax allows the cookie to survive top-level redirects from accounts.google.com
      res.cookie('app_session', appJwt, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 60 * 1000
      });

      if (req.accepts('json') && !req.accepts('html')) {
        return res.json({ status: 'success', data: { user: localUser, appAccessToken: appJwt } });
      }
      return res.redirect(302, '/dashboard');
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        status: 'error',
        error: { message: err.message }
      });
    }
  });

  // 4. Authenticated Browser Dashboard showing Google Profile + OIDC Claims + Protected API Demo
  app.get('/dashboard', (req, res) => {
    const token = req.cookies?.app_session;
    if (!token) return res.redirect(302, '/');

    let claims;
    try {
      claims = jwt.verify(token, appJwtSecret, { issuer: 'nice-real-google-oauth-demo' });
    } catch {
      return res.redirect(302, '/');
    }

    const user = usersByGoogleSub.get(claims.googleSub);
    const idTokenClaims = user?.oidcIdTokenClaims || {};

    return res.status(200).send(`<!doctype html>
<html>
<head><meta charset="utf-8" /><title>Authenticated Dashboard</title></head>
<body style="font-family:system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 20px;color:#0f172a">
  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:16px">
    <div style="display:flex;align-items:center;gap:14px">
      ${claims.picture ? `<img src="${escapeHtml(claims.picture)}" alt="Avatar" width="52" height="52" style="border-radius:50%" />` : ''}
      <div>
        <h2 style="margin:0">${escapeHtml(claims.name)}</h2>
        <div style="color:#475569;font-size:14px">${escapeHtml(claims.email)} · Local User ID: <code>${escapeHtml(claims.sub)}</code></div>
      </div>
    </div>
    <form method="POST" action="/auth/logout"><button type="submit" style="padding:8px 14px;cursor:pointer">Sign Out</button></form>
  </div>

  <h3>1. Google OIDC <code>id_token</code> Claims (Received on Back-Channel)</h3>
  <pre style="background:#0f172a;color:#e2e8f0;padding:14px;border-radius:8px;overflow:auto;font-size:12px">${escapeHtml(JSON.stringify(idTokenClaims, null, 2))}</pre>

  <h3>2. Our App Session JWT (Issued to Browser as <code>HttpOnly</code> Cookie)</h3>
  <pre style="background:#0f172a;color:#4ade80;padding:14px;border-radius:8px;overflow:auto;font-size:12px">${escapeHtml(JSON.stringify(claims, null, 2))}</pre>

  <h3>3. Test Protected API Using Your Session</h3>
  <button id="load-orders" style="background:#16a34a;color:#fff;border:0;padding:10px 16px;border-radius:6px;cursor:pointer;font-weight:600">
    Call GET /api/v1/orders
  </button>
  <pre id="orders-out" style="background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:8px;margin-top:10px;font-size:12px">Click button above to fetch protected orders...</pre>

  <script>
    document.getElementById('load-orders').addEventListener('click', async () => {
      const res = await fetch('/api/v1/orders');
      const json = await res.json();
      document.getElementById('orders-out').textContent = JSON.stringify(json, null, 2);
    });
  </script>
</body>
</html>`);
  });

  app.post('/auth/logout', (req, res) => {
    res.clearCookie('app_session', { path: '/' });
    res.redirect(302, '/');
  });

  // Protected JSON APIs (accept HttpOnly cookie OR Authorization: Bearer <app_jwt>)
  app.get('/api/v1/me', requireAppAuth, (req, res) => {
    res.json({ status: 'success', data: req.user });
  });

  app.get('/api/v1/orders', requireAppAuth, (req, res) => {
    res.json({
      status: 'success',
      authenticatedAs: req.user.email,
      data: sampleOrders
    });
  });

  return app;
}

module.exports = { createApp };
