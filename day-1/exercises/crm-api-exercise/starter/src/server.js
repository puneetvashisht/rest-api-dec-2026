const { createApp } = require('./app');

const port = Number(process.env.PORT) || 3009;
const app = createApp();

app.listen(port, () => {
  console.log(`Mock CRM Starter listening on http://localhost:${port}/api/v1`);
});
