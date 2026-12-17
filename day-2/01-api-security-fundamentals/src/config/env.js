module.exports = {
  port: Number(process.env.PORT) || 3011,
  nodeEnv: process.env.NODE_ENV || 'development',
  requireHttps: process.env.REQUIRE_HTTPS === 'true',
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 30,
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
  corsAllowedOrigin: process.env.CORS_ALLOWED_ORIGIN || 'http://localhost:5173'
};
