const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const env = require('./config/env');

function createApp({
  appBaseUrl = env.appBaseUrl,
  appJwtSecret = env.appJwtSecret,
  google = env.google,
  github = env.github
} = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  // Short-lived CSRF state store (in production, store in signed HttpOnly cookie or Redis)
  const pendingStates = new Map();
  // Local federated user directory
  const federatedUsers = new Map();

  function upsertFederatedUser({ provider, externalId, email, name }) {
    const userKey = `${provider}:${externalId}`;
    const user = {
      id: `usr_${provider}_${externalId}`,
      provider,
      externalId: String(externalId),
      email,
      name,
      role: 'customer',
      lastLoginAt: new Date().toISOString()
    };
    federatedUsers.set(userKey, user);
    return user;
  }

  function issueAppSessionToken(user) {
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        provider: user.provider,
        role: user.role
      },
      appJwtSecret,
      { expiresIn: '30m', issuer: 'nice-orders-idp-app' }
    );
  }

  function verifyAppJwt(req, res, next) {
    const token = (req.get('Authorization') || '').split(' ')[1];
    if (!token) return res.status(401).json({ status: 'error', error: { message: 'Missing Bearer token' } });
    jwt.verify(token, appJwtSecret, { issuer: 'nice-orders-idp-app' }, (err, claims) => {
      if (err) return res.status(403).json({ status: 'error', error: { message: 'Invalid token' } });
      req.user = claims;
      return next();
    });
  }

  app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'success', data: { service: 'third-party-idp-integration' } });
  });

  // --- 1. Google OAuth 2.0 / OIDC Login ---
  app.get('/auth/google', (req, res) => {
    const state = crypto.randomBytes(16).toString('hex');
    pendingStates.set(state, { provider: 'google', createdAt: Date.now() });

    const authUrl = new URL(google.authUrl);
    authUrl.searchParams.set('client_id', google.clientId);
    authUrl.searchParams.set('redirect_uri', `${appBaseUrl}/auth/google/callback`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    if (req.query.auto_approve === 'true') authUrl.searchParams.set('auto_approve', 'true');

    res.redirect(302, authUrl.toString());
  });

  app.get('/auth/google/callback', async (req, res, next) => {
    try {
      const { code, state } = req.query;
      const stateRecord = pendingStates.get(state);
      if (!stateRecord || stateRecord.provider !== 'google') {
        return res.status(400).json({ status: 'error', error: { code: 'INVALID_STATE', message: 'CSRF state mismatch' } });
      }
      pendingStates.delete(state);

      // Back-channel code -> token exchange
      const tokenRes = await fetch(google.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({
          client_id: google.clientId,
          client_secret: google.clientSecret,
          code: String(code),
          grant_type: 'authorization_code',
          redirect_uri: `${appBaseUrl}/auth/google/callback`
        })
      });
      if (!tokenRes.ok) {
        return res.status(502).json({ status: 'error', error: { message: 'Google token exchange failed' } });
      }
      const { access_token: googleAccessToken } = await tokenRes.json();

      // Fetch Google user profile
      const profileRes = await fetch(google.userInfoUrl, {
        headers: { Authorization: `Bearer ${googleAccessToken}` }
      });
      const profile = await profileRes.json();

      const localUser = upsertFederatedUser({
        provider: 'google',
        externalId: profile.sub,
        email: profile.email,
        name: profile.name
      });
      const appJwt = issueAppSessionToken(localUser);

      return res.json({
        status: 'success',
        message: 'Authenticated via Google OAuth 2.0 / OIDC',
        data: { user: localUser, appAccessToken: appJwt }
      });
    } catch (err) {
      return next(err);
    }
  });

  // --- 2. GitHub OAuth 2.0 Login (Slide 27) ---
  app.get('/auth/github', (req, res) => {
    const state = crypto.randomBytes(16).toString('hex');
    pendingStates.set(state, { provider: 'github', createdAt: Date.now() });

    const authUrl = new URL(github.authUrl);
    authUrl.searchParams.set('client_id', github.clientId);
    authUrl.searchParams.set('redirect_uri', `${appBaseUrl}/auth/github/callback`);
    authUrl.searchParams.set('scope', 'read:user user:email');
    authUrl.searchParams.set('state', state);
    if (req.query.auto_approve === 'true') authUrl.searchParams.set('auto_approve', 'true');

    res.redirect(302, authUrl.toString());
  });

  app.get('/auth/github/callback', async (req, res, next) => {
    try {
      const { code, state } = req.query;
      const stateRecord = pendingStates.get(state);
      if (!stateRecord || stateRecord.provider !== 'github') {
        return res.status(400).json({ status: 'error', error: { code: 'INVALID_STATE', message: 'CSRF state mismatch' } });
      }
      pendingStates.delete(state);

      // Back-channel code -> access_token exchange (Slide 27)
      const tokenRes = await fetch(github.tokenUrl, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: github.clientId,
          client_secret: github.clientSecret,
          code: String(code),
          redirect_uri: `${appBaseUrl}/auth/github/callback`
        })
      });
      if (!tokenRes.ok) {
        return res.status(502).json({ status: 'error', error: { message: 'GitHub token exchange failed' } });
      }
      const { access_token: githubAccessToken } = await tokenRes.json();

      // Fetch protected GitHub user profile using Bearer token
      const userRes = await fetch(github.userInfoUrl, {
        headers: {
          Authorization: `Bearer ${githubAccessToken}`,
          'User-Agent': 'nice-api-training-app'
        }
      });
      const profile = await userRes.json();

      const localUser = upsertFederatedUser({
        provider: 'github',
        externalId: profile.id,
        email: profile.email || `${profile.login}@users.noreply.github.com`,
        name: profile.name || profile.login
      });
      const appJwt = issueAppSessionToken(localUser);

      return res.json({
        status: 'success',
        message: 'Authenticated via GitHub OAuth 2.0',
        data: { user: localUser, appAccessToken: appJwt }
      });
    } catch (err) {
      return next(err);
    }
  });

  // Protected App Resources accessed with our issued app JWT
  app.get('/api/v1/me', verifyAppJwt, (req, res) => {
    res.json({ status: 'success', data: req.user });
  });

  return app;
}

module.exports = { createApp };
