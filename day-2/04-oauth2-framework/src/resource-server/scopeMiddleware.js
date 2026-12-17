const jwt = require('jsonwebtoken');

/**
 * Resource Server middleware validating OAuth 2.0 Bearer access tokens & required scopes.
 */
function createResourceAuth({ issuer, signingSecret }) {
  function authenticateToken(req, res, next) {
    const auth = req.get('Authorization') || '';
    const [scheme, token] = auth.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'invalid_token', error_description: 'Bearer access token required' });
    }

    jwt.verify(token, signingSecret, { issuer }, (err, claims) => {
      if (err) {
        return res.status(401).json({ error: 'invalid_token', error_description: err.message });
      }
      req.oauth = {
        subject: claims.sub,
        clientId: claims.client_id,
        grantType: claims.grant_type,
        scopes: String(claims.scope || '').split(/\s+/).filter(Boolean)
      };
      return next();
    });
  }

  function requireScopes(...requiredScopes) {
    return (req, res, next) => {
      const granted = req.oauth?.scopes || [];
      const missing = requiredScopes.filter((s) => !granted.includes(s));
      if (missing.length > 0) {
        res.set('WWW-Authenticate', `Bearer error="insufficient_scope", scope="${requiredScopes.join(' ')}"`);
        return res.status(403).json({
          error: 'insufficient_scope',
          error_description: `Missing required scope(s): ${missing.join(', ')}`
        });
      }
      return next();
    };
  }

  return { authenticateToken, requireScopes };
}

module.exports = { createResourceAuth };
