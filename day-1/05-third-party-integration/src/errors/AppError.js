class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Validation failed', details = null) {
    super(message, 400, 'BAD_REQUEST', details);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource state conflict') {
    super(message, 409, 'CONFLICT');
  }
}

class PaymentDeclinedError extends AppError {
  constructor(message = 'Payment declined by gateway', details = null) {
    super(message, 402, 'PAYMENT_DECLINED', details);
  }
}

class UpstreamError extends AppError {
  constructor(message = 'Upstream third-party service failed', details = null) {
    super(message, 502, 'BAD_GATEWAY', details);
  }
}

class GatewayTimeoutError extends AppError {
  constructor(message = 'Upstream third-party service timed out') {
    super(message, 504, 'GATEWAY_TIMEOUT');
  }
}

module.exports = {
  AppError,
  BadRequestError,
  NotFoundError,
  ConflictError,
  PaymentDeclinedError,
  UpstreamError,
  GatewayTimeoutError
};
