'use strict';

// One bounded call to the Messages API, shared by photo and Coach. The client is
// injected. Nothing here reads a key, retries or logs content.
function providerCall(client) {
  return async function call(model, { system, content, schema }, { signal, maxOutputTokens, effort }) {
    const output = { format: { type: 'json_schema', schema } };
    if (effort) output.effort = effort;
    const response = await client.messages.create({
      model, max_tokens: maxOutputTokens, system,
      messages: [{ role: 'user', content }],
      output_config: output
    }, { signal, maxRetries: 0 }); // The SDK would otherwise repeat a paid call.
    return response;
  };
}

// Every input token, cached or not. Null unless the provider reported both sides.
function usageOf(raw) {
  const u = raw?.usage;
  const extra = n => (n === undefined || n === null ? 0 : n);
  const inputTokens = u?.input_tokens + extra(u?.cache_creation_input_tokens) + extra(u?.cache_read_input_tokens);
  const outputTokens = u?.output_tokens;
  return [inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0) ? { inputTokens, outputTokens } : null;
}

// Parsed JSON from a normally completed response. Refusals, truncation and
// schema failures all arrive as HTTP 200, so only end_turn is accepted.
function jsonOf(raw) {
  if (raw?.stop_reason !== 'end_turn' || !Array.isArray(raw.content)) return null;
  const blocks = raw.content.filter(b => b?.type === 'text');
  if (blocks.length !== 1 || typeof blocks[0].text !== 'string') return null;
  try { return JSON.parse(blocks[0].text); } catch { return null; }
}

module.exports = { providerCall, usageOf, jsonOf };
