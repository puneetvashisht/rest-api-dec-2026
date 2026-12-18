/**
 * OpenAI-compatible HTTP client using native fetch + AbortSignal.timeout().
 * Supports standard chat completions, JSON mode, and tool-calling loops.
 */
function createLlmClient({ baseUrl, apiKey, model, timeoutMs = 3000 }) {
  async function rawChatCompletion({ messages, tools, jsonMode = false, simulateMode }) {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    };
    if (simulateMode) {
      headers['X-Simulate-Mode'] = simulateMode;
    }

    const body = {
      model,
      temperature: 0.2,
      messages,
      ...(Array.isArray(tools) && tools.length > 0 ? { tools } : {}),
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {})
    };

    let res;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (err) {
      const error = new Error(
        err.name === 'TimeoutError'
          ? `LLM request timed out after ${timeoutMs}ms`
          : `LLM network error: ${err.message}`
      );
      error.statusCode = err.name === 'TimeoutError' ? 504 : 502;
      throw error;
    }

    if (!res.ok) {
      const errText = await res.text();
      const error = new Error(`LLM upstream failed (${res.status}): ${errText}`);
      error.statusCode = res.status === 429 ? 503 : 502;
      throw error;
    }

    return res.json();
  }

  return {
    async chatCompletion({ systemPrompt, userPrompt, jsonMode = false, simulateMode }) {
      const data = await rawChatCompletion({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        jsonMode,
        simulateMode
      });
      return {
        model: data.model,
        content: data.choices?.[0]?.message?.content || '',
        usage: data.usage || null
      };
    },

    async chatWithTools({ messages, tools, simulateMode }) {
      const data = await rawChatCompletion({ messages, tools, simulateMode });
      const choice = data.choices?.[0];
      return {
        model: data.model,
        finishReason: choice?.finish_reason || 'stop',
        message: choice?.message || { role: 'assistant', content: '' }
      };
    }
  };
}

module.exports = { createLlmClient };
