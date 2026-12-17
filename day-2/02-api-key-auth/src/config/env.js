module.exports = {
  port: Number(process.env.PORT) || 3012,
  adminBootstrapSecret: process.env.ADMIN_BOOTSTRAP_SECRET || 'dev-admin-secret-change-me'
};
