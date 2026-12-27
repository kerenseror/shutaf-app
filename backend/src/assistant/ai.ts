import type { AiProvider } from '../config.js';

// The Claude call: Anthropic Messages API, either through the Neon AI Gateway
// (`${NEON_AI_GATEWAY_BASE_URL}/anthropic/v1/messages`, Bearer token) or directly
// (`https://api.anthropic.com/v1/messages`, x-api-key). Same body and answer in both cases.

const MAX_TOKENS = 600;
const AI_TIMEOUT_MS = 45_000;

export type AskAi = (system: string, messages: { role: string; content: string }[]) => Promise<string>;

interface AnthropicResponse {
  content?: { type: string; text?: string }[];
  error?: { message?: string };
}

export function createAskAi(provider: AiProvider, model: string): AskAi {
  const url =
    provider.kind === 'gateway' ? `${provider.baseUrl}/anthropic/v1/messages` : `${provider.baseUrl}/v1/messages`;
  const auth: Record<string, string> =
    provider.kind === 'gateway' ? { Authorization: `Bearer ${provider.token}` } : { 'x-api-key': provider.apiKey };

  return async (system, messages) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: MAX_TOKENS, system, messages }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => ({}))) as AnthropicResponse;
    if (!res.ok) throw new Error(`AI (${provider.kind}) ${res.status}: ${data.error?.message ?? 'no message'}`);
    const text = (data.content ?? [])
      .filter((b) => b.type === 'text' && b.text)
      .map((b) => b.text)
      .join('\n')
      .trim();
    if (!text) throw new Error(`AI (${provider.kind}) returned no text`);
    return text;
  };
}
