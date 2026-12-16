const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Step 2 (Express Layered REST API) listening on http://localhost:${env.port}${env.apiPrefix}`);
});
