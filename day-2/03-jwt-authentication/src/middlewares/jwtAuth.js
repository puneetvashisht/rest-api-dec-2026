const jwt = require('jsonwebtoken');

function createVerifyJwtMiddleware({ jwtAccessSecret, jwtIssuer }) {
  return (req, res, next) => {
    const authHeader = req.get('Authorization') || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({
        status: 'error',
        error: { code: 'MISSING_BEARER_TOKEN', message: 'Authorization: Bearer <token> required' }
      });
    }

    jwt.verify(token, jwtAccessSecret, { issuer: jwtIssuer }, (err, payload) => {
      if (err) {
        const isExpired = err.name === 'TokenExpiredError';
        return res.status(isExpired ? 401 : 403).json({
          status: 'error',
          error: {
            code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
            message: err.message
          }
        });
      }
      req.user = payload;
      return next();
    });
  };
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        error: { code: 'FORBIDDEN', message: `Requires role: ${roles.join(' or ')}` }
      });
    }
    return next();
  };
}

module.exports = { createVerifyJwtMiddleware, requireRole };
