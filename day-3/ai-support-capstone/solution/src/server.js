const { createApp } = require('./app');

const port = Number(process.env.PORT) || 3029;
const app = createApp();

app.listen(port, () => {
  console.log(`Day 3 Participant Capstone (Solution) listening on http://localhost:${port}`);
  console.log(`  Make sure Mock LLM is running: npm run start:d3:01:llm (port 4021)`);
});
