class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

// TODO: Add BadRequestError (400), NotFoundError (404), and ConflictError (409) subclasses.

module.exports = { AppError };
