const crypto = require('node:crypto');

/**
 * Express middleware validating X-API-Key header (Slides 20–21):
 * - Rejects query-string API keys (exposure in server logs/browser history)
 * - Returns 401 when missing, 403 when invalid or revoked
 * - Attaches client metadata & scopes to req.client
 */
function createApiKeyAuthMiddleware(apiKeyStore) {
  return (req, res, next) => {
    if (req.query.apiKey || req.query.api_key) {
      return res.status(400).json({
        status: 'error',
        error: {
          code: 'INSECURE_KEY_TRANSPORT',
          message: 'Pass API keys in the X-API-Key HTTP header, never in URL query strings.'
        }
      });
    }

    const rawKey = req.get('X-API-Key');
    if (!rawKey) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'MISSING_API_KEY', message: 'Missing X-API-Key header' }
      });
    }

    const client = apiKeyStore.findByRawKey(rawKey);
    if (!client || client.revoked) {
      return res.status(403).json({
        status: 'error',
        error: {
          code: 'INVALID_API_KEY',
          message: client?.revoked ? 'API key has been revoked' : 'Invalid API key'
        }
      });
    }

    req.client = {
      keyId: client.keyId,
      clientName: client.clientName,
      scopes: client.scopes,
      rateLimitPerMin: client.rateLimitPerMin
    };
    return next();
  };
}

function requireScope(requiredScope) {
  return (req, res, next) => {
    if (!req.client || !req.client.scopes.includes(requiredScope)) {
      return res.status(403).json({
        status: 'error',
        error: {
          code: 'INSUFFICIENT_SCOPE',
          message: `API key lacks required scope: ${requiredScope}`
        }
      });
    }
    return next();
  };
}

function requireAdminBootstrap(expectedSecret) {
  return (req, res, next) => {
    const provided = req.get('X-Admin-Secret') || '';
    const a = Buffer.from(provided);
    const b = Buffer.from(expectedSecret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'ADMIN_AUTH_REQUIRED', message: 'Valid X-Admin-Secret header required' }
      });
    }
    return next();
  };
}

module.exports = {
  createApiKeyAuthMiddleware,
  requireScope,
  requireAdminBootstrap
};
