const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { requestIdMiddleware } = require('./middlewares/requestId');
const { requestLogger } = require('./middlewares/requestLogger');
const { notFoundHandler, createErrorHandler } = require('./middlewares/errorHandler');
const { createApiRouter } = require('./routes');

function createApp({ enableLogging = true, nodeEnv = env.nodeEnv } = {}) {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(requestIdMiddleware);
  if (enableLogging) {
    app.use(requestLogger);
  }
  app.use(express.json());

  app.use(env.apiPrefix, createApiRouter());

  // 404 & centralized 4-arg error handling pipeline
  app.use(notFoundHandler);
  app.use(createErrorHandler({ silent: !enableLogging, nodeEnv }));

  return app;
}

module.exports = { createApp };
