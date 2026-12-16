const { BadRequestError, UnsupportedMediaError } = require('../errors/AppError');

function requireJsonContentType(req, res, next) {
  if (!req.is('application/json')) {
    return next(new UnsupportedMediaError());
  }
  next();
}

/**
 * Validates req.params, req.query, and req.body against provided Zod schemas.
 */
function validate(schemas = {}) {
  return (req, res, next) => {
    const issues = [];

    for (const target of ['params', 'query', 'body']) {
      if (!schemas[target]) continue;
      const parsed = schemas[target].safeParse(req[target]);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          issues.push({
            location: target,
            field: issue.path.join('.') || target,
            message: issue.message
          });
        }
      } else {
        req[target] = parsed.data;
      }
    }

    if (issues.length > 0) {
      return next(new BadRequestError('Request validation failed', issues));
    }
    next();
  };
}

module.exports = { validate, requireJsonContentType };
