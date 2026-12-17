const crypto = require('node:crypto');
const express = require('express');

/**
 * Local Mock Google + GitHub OAuth 2.0 Identity Provider (Slide 27).
 * Allows live browser & curl demos of consent, code exchange, and user profile lookup offline.
 */
function createMockIdpApp({ silent = false } = {}) {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const codes = new Map();
  const accessTokens = new Map();

  function renderConsentPage({ provider, title, scopes, approveAction, query }) {
    return `<!doctype html>
<html>
  <body style="font-family:sans-serif;max-width:520px;margin:40px auto">
    <h2>${title} (Mock IdP)</h2>
    <p><strong>${query.client_id}</strong> wants to access:</p>
    <ul>${String(scopes).split(/[\s,]+/).filter(Boolean).map((s) => `<li><code>${s}</code></li>`).join('')}</ul>
    <form method="GET" action="${approveAction}">
      <input type="hidden" name="client_id" value="${query.client_id}" />
      <input type="hidden" name="redirect_uri" value="${query.redirect_uri}" />
      <input type="hidden" name="scope" value="${scopes}" />
      <input type="hidden" name="state" value="${query.state || ''}" />
      <input type="hidden" name="auto_approve" value="true" />
      <button type="submit">Continue as Demo ${provider} User</button>
    </form>
  </body>
</html>`;
  }

  // --- Mock Google OIDC Endpoints ---
  app.get('/google/o/oauth2/v2/auth', (req, res) => {
    const { redirect_uri: redirectUri, state, scope = 'openid email profile', auto_approve: autoApprove } = req.query;
    if (autoApprove !== 'true') {
      return res.send(
        renderConsentPage({
          provider: 'Google',
          title: 'Sign in with Google',
          scopes: scope,
          approveAction: '/google/o/oauth2/v2/auth',
          query: req.query
        })
      );
    }

    const code = `goog_code_${crypto.randomBytes(10).toString('hex')}`;
    codes.set(code, { provider: 'google', clientId: req.query.client_id });
    if (!silent) console.log(`[MOCK GOOGLE] Issued auth code ${code}`);

    const callback = new URL(redirectUri);
    callback.searchParams.set('code', code);
    if (state) callback.searchParams.set('state', String(state));
    return res.redirect(302, callback.toString());
  });

  app.post('/google/token', (req, res) => {
    const record = codes.get(req.body.code);
    if (!record || record.provider !== 'google') {
      return res.status(400).json({ error: 'invalid_grant' });
    }
    codes.delete(req.body.code);
    const accessToken = `ya29.mock_${crypto.randomBytes(12).toString('hex')}`;
    accessTokens.set(accessToken, {
      provider: 'google',
      profile: {
        sub: 'google-uid-1001',
        email: 'aarav.google@example.com',
        email_verified: true,
        name: 'Aarav Mehta (Google)'
      }
    });
    return res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'openid email profile'
    });
  });

  app.get('/google/userinfo', (req, res) => {
    const token = (req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const entry = accessTokens.get(token);
    if (!entry || entry.provider !== 'google') {
      return res.status(401).json({ error: 'invalid_token' });
    }
    return res.json(entry.profile);
  });

  // --- Mock GitHub OAuth 2.0 Endpoints ---
  app.get('/github/login/oauth/authorize', (req, res) => {
    const { redirect_uri: redirectUri, state, scope = 'read:user user:email', auto_approve: autoApprove } = req.query;
    if (autoApprove !== 'true') {
      return res.send(
        renderConsentPage({
          provider: 'GitHub',
          title: 'Authorize GitHub App',
          scopes: scope,
          approveAction: '/github/login/oauth/authorize',
          query: req.query
        })
      );
    }

    const code = `gh_code_${crypto.randomBytes(10).toString('hex')}`;
    codes.set(code, { provider: 'github', clientId: req.query.client_id });
    if (!silent) console.log(`[MOCK GITHUB] Issued auth code ${code}`);

    const callback = new URL(redirectUri);
    callback.searchParams.set('code', code);
    if (state) callback.searchParams.set('state', String(state));
    return res.redirect(302, callback.toString());
  });

  app.post('/github/login/oauth/access_token', (req, res) => {
    const record = codes.get(req.body.code);
    if (!record || record.provider !== 'github') {
      return res.status(400).json({ error: 'bad_verification_code' });
    }
    codes.delete(req.body.code);
    const accessToken = `gho_mock_${crypto.randomBytes(12).toString('hex')}`;
    accessTokens.set(accessToken, {
      provider: 'github',
      profile: {
        id: 884422,
        login: 'priya-dev',
        name: 'Priya Nair (GitHub)',
        email: 'priya.github@example.com'
      }
    });
    return res.json({
      access_token: accessToken,
      token_type: 'bearer',
      scope: 'read:user,user:email'
    });
  });

  app.get('/github/user', (req, res) => {
    const token = (req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const entry = accessTokens.get(token);
    if (!entry || entry.provider !== 'github') {
      return res.status(401).json({ message: 'Bad credentials' });
    }
    return res.json(entry.profile);
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.MOCK_IDP_PORT) || 4015;
  const app = createMockIdpApp();
  app.listen(port, () => {
    console.log(`Mock Google & GitHub IdP listening on http://localhost:${port}`);
  });
}

module.exports = { createMockIdpApp };
