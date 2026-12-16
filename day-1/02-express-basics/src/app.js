const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { requestLogger } = require('./middlewares/requestLogger');
const { createApiRouter } = require('./routes');

function createApp({ enableLogging = true } = {}) {
  const app = express();

  // Core Express configuration & security middlewares
  app.use(helmet());
  // development only: enable CORS for all origins (not recommended for production)
  // app.use(cors());
  // cors only for specific origins (recommended for production)
  // app.use(cors({ origin: 'http://example.com' })); 
  // cors only for specific methods (recommended for production)
  // app.use(cors({ methods: ['GET', 'POST'] }));
  //parser middleware to parse JSON bodies
  app.use(express.json());

  if (enableLogging) {
    app.use(requestLogger);
  }

  // Mount versioned REST API router (Slide 13)
  app.use(env.apiPrefix, createApiRouter());

  // Fallback 404 for unmatched routes
  app.use((req, res) => {
    res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
  });

  return app;
}

module.exports = { createApp };
