const axios = require('axios');
const axiosRetryModule = require('axios-retry');
const axiosRetry = axiosRetryModule.default || axiosRetryModule;
const isNetworkError = axiosRetryModule.isNetworkError || axiosRetry.isNetworkError;
const exponentialDelay = axiosRetryModule.exponentialDelay || axiosRetry.exponentialDelay;
const {
  PaymentDeclinedError,
  UpstreamError,
  GatewayTimeoutError
} = require('../errors/AppError');

/**
 * Pre-configured Axios client with timeouts, interceptors, and exponential-backoff retries (Slides 17–18).
 */
function createPaymentClient({
  baseURL,
  apiToken,
  timeoutMs = 1500,
  retries = 3,
  retryDelayFn,
  silent = false
}) {
  const client = axios.create({
    baseURL,
    timeout: timeoutMs,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiToken}`
    }
  });

  // Request interceptor: attach correlation & log outbound calls
  client.interceptors.request.use((config) => {
    if (!silent) {
      console.log(`[AXIOS OUT] ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
    }
    return config;
  });

  // Retry transient network errors, 429, and 503 with exponential backoff + jitter
  // Do NOT retry 400 or 402 client/card errors
  axiosRetry(client, {
    retries,
    retryDelay: retryDelayFn || exponentialDelay,
    retryCondition: (error) => {
      if (isNetworkError(error)) return true;
      const status = error.response?.status;
      return status === 429 || status === 503;
    },
    onRetry: (retryCount, error) => {
      if (!silent) {
        const status = error.response?.status || error.code;
        console.warn(`[AXIOS RETRY] Attempt #${retryCount} after error (${status})`);
      }
    }
  });

  return {
    async chargeOrder({
      orderId,
      amountUsd,
      paymentMethodToken,
      idempotencyKey,
      requestId,
      simulateMode
    }) {
      try {
        const response = await client.post(
          '/charges',
          {
            order_reference: String(orderId),
            amount_cents: Math.round(amountUsd * 100),
            currency: 'USD',
            payment_method_token: paymentMethodToken
          },
          {
            headers: {
              'Idempotency-Key': idempotencyKey,
              ...(requestId ? { 'X-Request-ID': requestId } : {}),
              ...(simulateMode ? { 'X-Simulate-Mode': simulateMode } : {})
            }
          }
        );

        const data = response.data;
        // Map external vendor payload to clean internal domain model
        return {
          transactionId: data.transaction_id,
          status: data.charge_status,
          amountCharged: data.authorized_amount_cents / 100,
          currency: data.settled_currency,
          processedAt: data.processed_at
        };
      } catch (err) {
        if (err.code === 'ECONNABORTED' || err.message?.toLowerCase().includes('timeout')) {
          throw new GatewayTimeoutError(`Payment gateway timed out after ${timeoutMs}ms`);
        }

        const status = err.response?.status;
        const upstreamBody = err.response?.data;

        if (status === 402) {
          throw new PaymentDeclinedError(
            upstreamBody?.message || 'Card was declined by payment processor',
            { gatewayCode: upstreamBody?.error_code }
          );
        }

        throw new UpstreamError(
          `Payment gateway failed${status ? ` with HTTP ${status}` : ''}`,
          upstreamBody || null
        );
      }
    }
  };
}

module.exports = { createPaymentClient };
