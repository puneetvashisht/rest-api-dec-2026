module.exports = {
  port: Number(process.env.PORT) || 3021,
  mockLlmPort: Number(process.env.MOCK_LLM_PORT) || 4021,
  llmApiBaseUrl: process.env.LLM_API_BASE_URL || 'http://localhost:4021/v1',
  llmApiKey: process.env.LLM_API_KEY || 'demo-llm-key',
  llmModel: process.env.LLM_MODEL || 'gpt-4o-mini-demo',
  llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 3000
};
