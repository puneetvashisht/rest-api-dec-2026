const env = require('./config/env');
const { createApp } = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`Step 3 (CRUD, Validation & Error Handling) listening on http://localhost:${env.port}${env.apiPrefix}`);
});
