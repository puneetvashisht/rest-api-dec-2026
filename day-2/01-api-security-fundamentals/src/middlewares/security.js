/**
 * Enforces HTTPS when behind a TLS-terminating reverse proxy/load balancer.
 * Demonstrates secure transport enforcement & HSTS via Helmet.
 */
function requireHttps(enabled = false) {
  return (req, res, next) => {
    if (!enabled) return next();
    const proto = req.get('X-Forwarded-Proto') || req.protocol;
    if (proto !== 'https') {
      return res.status(426).json({
        status: 'error',
        error: {
          code: 'HTTPS_REQUIRED',
          message: 'Plain HTTP is rejected; use HTTPS.'
        }
      });
    }
    return next();
  };
}

/**
 * In-memory fixed-window rate limiter to mitigate OWASP API4 (Unrestricted Resource Consumption).
 */
function createRateLimiter({ maxRequests = 30, windowMs = 60000 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const record = hits.get(key);

    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      res.set('X-RateLimit-Limit', String(maxRequests));
      res.set('X-RateLimit-Remaining', String(maxRequests - 1));
      return next();
    }

    record.count += 1;
    const remaining = Math.max(0, maxRequests - record.count);
    res.set('X-RateLimit-Limit', String(maxRequests));
    res.set('X-RateLimit-Remaining', String(remaining));

    if (record.count > maxRequests) {
      res.set('Retry-After', String(Math.ceil((record.resetAt - now) / 1000)));
      return res.status(429).json({
        status: 'error',
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Rate limit exceeded. Slow down and retry later.'
        }
      });
    }

    return next();
  };
}

/**
 * Simulated Authentication middleware (401 Unauthorized when identity is missing/invalid).
 * NOTE: Day 2 Modules 2–4 replace this simple demo header with API Keys, JWTs, and OAuth 2.0.
 */
const DEMO_USERS = {
  'alice-cred': { id: 'user-alice', name: 'Alice', role: 'customer' },
  'bob-cred': { id: 'user-bob', name: 'Bob', role: 'customer' },
  'admin-cred': { id: 'user-admin', name: 'Admin', role: 'admin' }
};

function authenticateDemoUser(req, res, next) {
  const cred = req.get('X-Demo-Credential');
  if (!cred) {
    return res.status(401).json({
      status: 'error',
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required (missing X-Demo-Credential header)'
      }
    });
  }

  const user = DEMO_USERS[cred];
  if (!user) {
    return res.status(401).json({
      status: 'error',
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Provided credential is not recognized'
      }
    });
  }

  req.user = user;
  next();
}

/**
 * Role-based Authorization middleware (403 Forbidden when authenticated user lacks privilege).
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        error: {
          code: 'FORBIDDEN',
          message: `Requires one of roles: ${allowedRoles.join(', ')}`
        }
      });
    }
    next();
  };
}

/**
 * Log sanitization helper: never log raw credentials, Authorization headers, or secrets.
 */
function createSafeLogger({ silent = false } = {}) {
  return (req, res, next) => {
    if (!silent) {
      const hasAuth = Boolean(req.get('Authorization') || req.get('X-Demo-Credential'));
      console.log(
        JSON.stringify({
          method: req.method,
          path: req.originalUrl,
          authHeaderPresent: hasAuth,
          credentialRedacted: hasAuth ? '[REDACTED]' : null
        })
      );
    }
    next();
  };
}

module.exports = {
  requireHttps,
  createRateLimiter,
  authenticateDemoUser,
  requireRole,
  createSafeLogger
};
