import { AssistantErrorKind, assistantEndpoint, assistantErrorKind, buildChatRequest, ChatMessage } from '@/domain/assistant';
import { getJwt } from '@/lib/neonAuth';
import { Platform } from 'react-native';

/**
 * Client for the backend's AI assistant (backend/, POST /api/assistant).
 * The Claude key never reaches the app: the backend calls Claude (Neon AI Gateway or Anthropic).
 * The app only sends its Neon Auth JWT; the backend checks it and that the user is a partner.
 */

/** null = AI mode is off: the screen uses the free basic assistant. See assistantEndpoint(). */
const AI_CHAT_URL =
  assistantEndpoint({
    web: Platform.OS === 'web',
    aiFlag: process.env.EXPO_PUBLIC_AI_ASSISTANT,
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
  }) ?? '';

const TIMEOUT_MS = 60_000;

export const assistantConfigured = () => AI_CHAT_URL.length > 0;

export class AssistantError extends Error {
  constructor(public kind: AssistantErrorKind) {
    super(kind);
  }
}

/** Sends the conversation (trimmed) and returns the assistant's reply. Throws AssistantError. */
export async function askAssistant(apartmentId: string, history: readonly ChatMessage[]): Promise<string> {
  if (!assistantConfigured()) throw new AssistantError('notConfigured');
  const jwt = await getJwt();
  if (!jwt) throw new AssistantError('signedOut');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(AI_CHAT_URL, {
      // Web: same origin, but the assistant needs only the Bearer JWT, never the cookie.
      credentials: 'omit',
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildChatRequest(apartmentId, history)),
      signal: controller.signal,
    });
  } catch {
    throw new AssistantError('network');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new AssistantError(assistantErrorKind(res.status));
  const data = (await res.json().catch(() => null)) as { reply?: unknown } | null;
  if (typeof data?.reply !== 'string' || !data.reply.trim()) throw new AssistantError('unavailable');
  return data.reply.trim();
}
