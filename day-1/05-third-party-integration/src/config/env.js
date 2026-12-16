module.exports = {
  port: Number(process.env.PORT) || 3005,
  mockProviderPort: Number(process.env.MOCK_PROVIDER_PORT) || 4005,
  nodeEnv: process.env.NODE_ENV || 'development',
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  paymentApiUrl: process.env.PAYMENT_API_URL || 'http://localhost:4005/payments',
  paymentApiToken: process.env.PAYMENT_API_TOKEN || 'demo-pay-token-123',
  paymentTimeoutMs: Number(process.env.PAYMENT_TIMEOUT_MS) || 1500,
  paymentRetries: Number(process.env.PAYMENT_RETRIES) || 3,
  fxApiUrl: process.env.FX_API_URL || 'http://localhost:4005/fx',
  fxTimeoutMs: Number(process.env.FX_TIMEOUT_MS) || 800
};
