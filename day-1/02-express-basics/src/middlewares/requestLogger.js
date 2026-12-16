/**
 * Application-level middleware logging HTTP method, URL, status, and duration.
 */
function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    console.log(`[EXPRESS] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)`);
  });
  next();
}

/**
 * Route-level middleware verifying Content-Type: application/json for write operations.
 */
function requireJsonContentType(req, res, next) {
  if (!req.is('application/json')) {
    return res.status(415).json({
      error: 'Unsupported Media Type: expected Content-Type application/json'
    });
  }
  next();
}

module.exports = { requestLogger, requireJsonContentType };
