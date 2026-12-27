import type { Config } from '../config.js';
import { buildContextText, buildSystemPrompt, parseChatRequest } from '../shared/assistant.js';
import { createAskAi, type AskAi } from './ai.js';
import { isActivePartner, loadSnapshot } from './context.js';
import { createPool, type Db } from './db.js';
import { checkRateLimit } from './ratelimit.js';
import { createVerifyToken, type VerifyToken } from './verify.js';

// Shutaf AI assistant (US-28 – US-30): POST /api/assistant.
// Body { apartmentId, messages: [{ role, content }] }, header "Authorization: Bearer <Neon Auth JWT>"
// → 200 { reply } | 4xx/5xx { error, message }.
// Flow: configured? → verify JWT → validate body → rate limit → active partner? → context → Claude.
// Read-only: it never writes apartment data (actions are a follow-up).

export interface AssistantDeps {
  db: Db | null;
  verifyToken: VerifyToken | null;
  askAi: AskAi | null;
}

export function defaultAssistantDeps(config: Config): AssistantDeps {
  return {
    db: config.databaseUrl ? createPool(config.databaseUrl) : null,
    verifyToken:
      config.jwksUrl && config.jwtIssuer && config.jwtAudience
        ? createVerifyToken(config.jwksUrl, config.jwtIssuer, config.jwtAudience)
        : null,
    askAi: config.ai ? createAskAi(config.ai, config.model) : null,
  };
}

const fail = (status: number, error: string, message: string, extra?: Record<string, string>) =>
  new Response(JSON.stringify({ error, message }), {
    status,
    headers: { 'content-type': 'application/json', ...extra },
  });

export async function handleAssistant(request: Request, config: Config, deps: AssistantDeps): Promise<Response> {
  const { db, verifyToken, askAi } = deps;
  if (!db || !verifyToken || !askAi) {
    console.error(
      'assistant: not configured (needs DATABASE_URL, NEON_AUTH_URL and NEON_AI_GATEWAY_* or ANTHROPIC_API_KEY)',
    );
    return fail(503, 'not_configured', 'The assistant is not configured on this environment');
  }

  const userId = await verifyToken(request.headers.get('authorization'));
  if (!userId) return fail(401, 'unauthorized', 'Missing or invalid token');

  const raw = await request.text();
  if (raw.length > 64_000) return fail(413, 'too_large', 'Request body is too large');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'bad_request', 'Body must be JSON');
  }
  const parsed = parseChatRequest(body);
  if (!parsed.ok) return fail(400, 'bad_request', `Invalid request: ${parsed.problem}`);
  const { apartmentId, messages } = parsed.value;

  try {
    const limit = await checkRateLimit(db, userId, config.maxPerMinute);
    if (!limit.success) {
      return fail(429, 'rate_limited', 'Too many questions, wait a minute', {
        'X-RateLimit-Limit': String(config.maxPerMinute),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(limit.resetAt),
        'Retry-After': String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))),
      });
    }

    // Same rule as RLS is_partner(): only an active partner (never the landlord) gets apartment data.
    if (!(await isActivePartner(db, apartmentId, userId))) {
      return fail(403, 'forbidden', 'Not a partner of this apartment');
    }
    const snapshot = await loadSnapshot(db, apartmentId, userId, config.timeZone);
    if (!snapshot) return fail(404, 'not_found', 'Apartment not found');

    const system = buildSystemPrompt(snapshot.apartment.language, buildContextText(snapshot));
    let reply: string;
    try {
      reply = await askAi(system, messages);
    } catch (err) {
      console.error('assistant: model call failed', err);
      return fail(502, 'ai_failed', 'The AI service did not answer');
    }
    return new Response(JSON.stringify({ reply }), {
      headers: { 'content-type': 'application/json', 'X-RateLimit-Remaining': String(limit.remaining) },
    });
  } catch (err) {
    console.error('assistant: server error', err);
    return fail(500, 'server_error', 'Something went wrong');
  }
}
