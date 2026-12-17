const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');

function computeS256Challenge(codeVerifier) {
  return crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
}

/**
 * OAuth 2.0 Authorization Server implementing:
 * - Authorization Code + PKCE (S256) with strict redirect_uri allowlist & state
 * - Client Credentials (M2M) with no refresh token
 * - Refresh Token Grant with scope attenuation
 * - RFC 7662-style Token Introspection
 */
function createAuthorizationServer({ issuer, signingSecret }) {
  const router = express.Router();

  const clients = new Map([
    [
      'web-portal-client',
      {
        clientId: 'web-portal-client',
        clientSecret: 'portal-secret-xyz',
        type: 'confidential',
        allowedGrants: ['authorization_code', 'refresh_token'],
        redirectUris: ['http://localhost:3014/client/callback'],
        allowedScopes: ['orders:read', 'orders:write', 'profile']
      }
    ],
    [
      'm2m-inventory-worker',
      {
        clientId: 'm2m-inventory-worker',
        clientSecret: 'worker-secret-999',
        type: 'confidential',
        allowedGrants: ['client_credentials'],
        redirectUris: [],
        allowedScopes: ['orders:read', 'inventory:sync']
      }
    ]
  ]);

  const authCodes = new Map();
  const refreshTokens = new Map();

  function issueAccessToken({ subject, clientId, scopes, grantType }) {
    return jwt.sign(
      {
        sub: subject,
        client_id: clientId,
        scope: scopes.join(' '),
        grant_type: grantType
      },
      signingSecret,
      {
        expiresIn: '15m',
        issuer,
        jwtid: crypto.randomUUID()
      }
    );
  }

  // Step 1 of Authorization Code Flow: Authorization & Consent Endpoint
  router.get('/authorize', (req, res) => {
    const {
      response_type: responseType,
      client_id: clientId,
      redirect_uri: redirectUri,
      scope = 'orders:read',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallengeMethod,
      auto_approve: autoApprove,
      user = 'usr_alice'
    } = req.query;

    const client = clients.get(clientId);
    if (!client || !client.allowedGrants.includes('authorization_code')) {
      return res.status(400).json({ error: 'unauthorized_client', error_description: 'Unknown or disallowed client_id' });
    }
    if (!redirectUri || !client.redirectUris.includes(redirectUri)) {
      return res.status(400).json({ error: 'invalid_request', error_description: 'redirect_uri is not in registered allowlist' });
    }
    if (responseType !== 'code') {
      return res.status(400).json({ error: 'unsupported_response_type' });
    }
    if (!codeChallenge || codeChallengeMethod !== 'S256') {
      return res.status(400).json({ error: 'invalid_request', error_description: 'PKCE S256 code_challenge required' });
    }

    const requestedScopes = String(scope).split(/\s+/).filter(Boolean);
    const invalidScopes = requestedScopes.filter((s) => !client.allowedScopes.includes(s));
    if (invalidScopes.length > 0) {
      return res.status(400).json({ error: 'invalid_scope', error_description: `Disallowed scopes: ${invalidScopes.join(', ')}` });
    }

    if (autoApprove === 'true') {
      const code = `ac_${crypto.randomBytes(16).toString('hex')}`;
      authCodes.set(code, {
        clientId,
        redirectUri,
        scopes: requestedScopes,
        codeChallenge,
        subject: String(user),
        used: false,
        expiresAt: Date.now() + 5 * 60 * 1000
      });

      const callback = new URL(redirectUri);
      callback.searchParams.set('code', code);
      if (state) callback.searchParams.set('state', String(state));

      if (req.accepts('json') && !req.accepts('html')) {
        return res.status(200).json({ code, state, redirectTo: callback.toString() });
      }
      return res.redirect(302, callback.toString());
    }

    // Minimal HTML consent prompt for browser showcase
    return res.status(200).send(`<!doctype html>
<html>
  <body style="font-family:sans-serif;max-width:520px;margin:40px auto">
    <h2>OAuth 2.0 Consent Screen</h2>
    <p>Application <strong>${clientId}</strong> requests access to scopes:</p>
    <ul>${requestedScopes.map((s) => `<li><code>${s}</code></li>`).join('')}</ul>
    <form method="GET" action="/oauth/authorize">
      <input type="hidden" name="response_type" value="code" />
      <input type="hidden" name="client_id" value="${clientId}" />
      <input type="hidden" name="redirect_uri" value="${redirectUri}" />
      <input type="hidden" name="scope" value="${requestedScopes.join(' ')}" />
      <input type="hidden" name="state" value="${state || ''}" />
      <input type="hidden" name="code_challenge" value="${codeChallenge}" />
      <input type="hidden" name="code_challenge_method" value="S256" />
      <input type="hidden" name="auto_approve" value="true" />
      <button type="submit">Approve Access</button>
    </form>
  </body>
</html>`);
  });

  // Step 2: Back-channel Token Endpoint
  router.post('/token', (req, res) => {
    const { grant_type: grantType, client_id: clientId, client_secret: clientSecret } = req.body || {};
    const client = clients.get(clientId);

    if (!client || client.clientSecret !== clientSecret) {
      return res.status(401).json({ error: 'invalid_client', error_description: 'Client authentication failed' });
    }
    if (!client.allowedGrants.includes(grantType)) {
      return res.status(400).json({ error: 'unauthorized_client', error_description: `Grant ${grantType} not allowed` });
    }

    // Grant A: Authorization Code + PKCE
    if (grantType === 'authorization_code') {
      const { code, redirect_uri: redirectUri, code_verifier: codeVerifier } = req.body;
      const record = authCodes.get(code);
      if (!record || record.used || Date.now() > record.expiresAt) {
        return res.status(400).json({ error: 'invalid_grant', error_description: 'Authorization code invalid, expired, or already used' });
      }
      if (record.clientId !== clientId || record.redirectUri !== redirectUri) {
        return res.status(400).json({ error: 'invalid_grant', error_description: 'Client or redirect_uri mismatch' });
      }
      if (!codeVerifier || computeS256Challenge(codeVerifier) !== record.codeChallenge) {
        return res.status(400).json({ error: 'invalid_grant', error_description: 'PKCE code_verifier check failed' });
      }

      record.used = true;
      const accessToken = issueAccessToken({
        subject: record.subject,
        clientId,
        scopes: record.scopes,
        grantType
      });
      const refreshToken = `ort_${crypto.randomBytes(24).toString('hex')}`;
      refreshTokens.set(refreshToken, {
        clientId,
        subject: record.subject,
        scopes: record.scopes
      });

      return res.status(200).json({
        token_type: 'Bearer',
        expires_in: 900,
        scope: record.scopes.join(' '),
        access_token: accessToken,
        refresh_token: refreshToken
      });
    }

    // Grant B: Client Credentials (M2M — no end-user, no refresh token!)
    if (grantType === 'client_credentials') {
      const requestedScopes = req.body.scope
        ? String(req.body.scope).split(/\s+/).filter(Boolean)
        : client.allowedScopes;
      const invalidScopes = requestedScopes.filter((s) => !client.allowedScopes.includes(s));
      if (invalidScopes.length > 0) {
        return res.status(400).json({ error: 'invalid_scope' });
      }

      const accessToken = issueAccessToken({
        subject: `client:${clientId}`,
        clientId,
        scopes: requestedScopes,
        grantType
      });

      return res.status(200).json({
        token_type: 'Bearer',
        expires_in: 900,
        scope: requestedScopes.join(' '),
        access_token: accessToken
      });
    }

    // Grant C: Refresh Token (supports optional scope narrowing)
    if (grantType === 'refresh_token') {
      const { refresh_token: rawRt, scope: requestedScopeStr } = req.body;
      const rtRecord = refreshTokens.get(rawRt);
      if (!rtRecord || rtRecord.clientId !== clientId) {
        return res.status(400).json({ error: 'invalid_grant' });
      }

      let scopes = rtRecord.scopes;
      if (requestedScopeStr) {
        const narrowed = String(requestedScopeStr).split(/\s+/).filter(Boolean);
        if (narrowed.some((s) => !rtRecord.scopes.includes(s))) {
          return res.status(400).json({ error: 'invalid_scope', error_description: 'Cannot escalate beyond original grant scopes' });
        }
        scopes = narrowed;
      }

      const accessToken = issueAccessToken({
        subject: rtRecord.subject,
        clientId,
        scopes,
        grantType
      });

      return res.status(200).json({
        token_type: 'Bearer',
        expires_in: 900,
        scope: scopes.join(' '),
        access_token: accessToken
      });
    }

    return res.status(400).json({ error: 'unsupported_grant_type' });
  });

  // Token Introspection endpoint
  router.post('/introspect', (req, res) => {
    const { token } = req.body || {};
    if (!token) return res.json({ active: false });
    try {
      const decoded = jwt.verify(token, signingSecret, { issuer });
      return res.json({
        active: true,
        sub: decoded.sub,
        client_id: decoded.client_id,
        scope: decoded.scope,
        grant_type: decoded.grant_type,
        exp: decoded.exp
      });
    } catch {
      return res.json({ active: false });
    }
  });

  return router;
}

module.exports = { createAuthorizationServer, computeS256Challenge };
