module.exports = {
  port: Number(process.env.PORT) || 3016,
  webhookSecret: process.env.WEBHOOK_SECRET || 'whsec_demo_secret_change_me',
  toleranceSeconds: Number(process.env.WEBHOOK_TOLERANCE_SECONDS) || 300
};
