const crypto = require('node:crypto');

/**
 * Propagates incoming X-Request-ID or generates a UUID for request correlation.
 */
function requestIdMiddleware(req, res, next) {
  const incomingId = req.get('X-Request-ID');
  const requestId = incomingId && incomingId.trim() ? incomingId.trim() : crypto.randomUUID();
  req.requestId = requestId;
  res.set('X-Request-ID', requestId);
  next();
}

module.exports = { requestIdMiddleware };
