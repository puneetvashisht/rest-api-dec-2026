const { UpstreamError, GatewayTimeoutError } = require('../errors/AppError');

/**
 * Native Node.js Fetch client (Slide 17):
 * - Zero dependencies (built into Node 18+)
 * - Uses AbortSignal.timeout() for strict cancellation
 * - Manually checks !res.ok because fetch() only rejects on network/abort errors
 */
function createFxClient({ baseUrl, timeoutMs = 800 }) {
  return {
    async getExchangeRate({
      base = 'USD',
      target = 'EUR',
      simulateDelayMs = 0,
      simulateError = false
    }) {
      const url = new URL(`${baseUrl}/rates`);
      url.searchParams.set('base', base);
      url.searchParams.set('target', target);
      if (simulateDelayMs) url.searchParams.set('simulateDelayMs', String(simulateDelayMs));
      if (simulateError) url.searchParams.set('simulateError', 'true');

      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs)
        });

        if (!res.ok) {
          throw new UpstreamError(`FX service responded with HTTP ${res.status}`);
        }

        const raw = await res.json();

        // Transform external snake_case payload to clean internal format
        return {
          provider: raw.provider,
          base: raw.base_currency,
          target: raw.quote_currency,
          rate: raw.conversion_rate,
          quotedAt: raw.quoted_at
        };
      } catch (err) {
        if (err.name === 'TimeoutError' || err.name === 'AbortError') {
          throw new GatewayTimeoutError(`FX API timed out after ${timeoutMs}ms`);
        }
        if (err instanceof UpstreamError) {
          throw err;
        }
        throw new UpstreamError(`FX API network error: ${err.message}`);
      }
    }
  };
}

module.exports = { createFxClient };
