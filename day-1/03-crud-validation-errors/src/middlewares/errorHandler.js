const { AppError, NotFoundError } = require('../errors/AppError');
const env = require('../config/env');

function notFoundHandler(req, res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * 4-argument Express centralized error handler (Slide 15).
 * Formats operational errors cleanly and sanitizes unexpected 500 stack traces.
 */
function createErrorHandler({ silent = false, nodeEnv = env.nodeEnv } = {}) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    // Handle malformed JSON from express.json()
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        status: 'error',
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON payload',
          requestId: req.requestId
        }
      });
    }

    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        status: 'error',
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          requestId: req.requestId
        }
      });
    }

    // Unexpected / programmer error
    if (!silent) {
      console.error(
        JSON.stringify({
          level: 'error',
          requestId: req.requestId,
          message: err.message,
          stack: err.stack
        })
      );
    }

    const isProd = nodeEnv === 'production';
    return res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: isProd ? 'An unexpected error occurred' : err.message,
        requestId: req.requestId
      }
    });
  };
}

module.exports = { notFoundHandler, createErrorHandler };
