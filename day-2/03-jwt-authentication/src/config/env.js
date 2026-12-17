module.exports = {
  port: Number(process.env.PORT) || 3013,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-jwt-access-secret-min-32-chars-change-me',
  jwtIssuer: process.env.JWT_ISSUER || 'nice-orders-api',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  refreshTtlMs: Number(process.env.REFRESH_TTL_MS) || 7 * 24 * 60 * 60 * 1000
};
