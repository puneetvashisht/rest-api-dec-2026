module.exports = {
  port: Number(process.env.PORT) || 3003,
  nodeEnv: process.env.NODE_ENV || 'development',
  apiPrefix: process.env.API_PREFIX || '/api/v1'
};
