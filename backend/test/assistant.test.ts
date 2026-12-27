import { exportJWK, generateKeyPair, SignJWT } from "jose";
type KeyLike = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { defaultAssistantDeps, type AssistantDeps } from '../src/assistant/handler.js';
import type { Db } from '../src/assistant/db.js';
import { config, startServer } from './helpers.js';

const USER = '11111111-1111-4111-8111-111111111111';
const APT = '22222222-2222-4222-8222-222222222222';
let jwks: Awaited<ReturnType<typeof startServer>>;
let authUrl = '';
let key: KeyLike;
let otherKey: KeyLike;

beforeAll(async () => {
  const pair = await generateKeyPair('EdDSA', { extractable: true });
  key = pair.privateKey;
  otherKey = (await generateKeyPair('EdDSA')).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'EdDSA', use: 'sig' };
  jwks = await startServer((req, res) => {
    if (req.url === '/neondb/auth/.well-known/jwks.json') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ keys: [jwk] }));
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  authUrl = `${jwks.url}/neondb/auth`;
});
afterAll(() => jwks.close());

async function token(opts: { sub?: string; iss?: string; aud?: string; exp?: string | number; signWith?: KeyLike } = {}) {
  const origin = new URL(authUrl).origin;
  return new SignJWT({})
    .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setSubject(opts.sub ?? USER)
    .setIssuer(opts.iss ?? origin)
    .setAudience(opts.aud ?? origin)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '15m')
    .sign(opts.signWith ?? key);
}

/** A fake Postgres: answers by the first matching SQL fragment. */
function fakeDb(answers: { partner?: boolean; rateCount?: number } = {}): Db & { queries: string[] } {
  const queries: string[] = [];
  const rows = (r: unknown[]) => ({ rows: r, rowCount: r.length }) as never;
  return {
    queries,
    async query(text: string) {
      queries.push(text);
      if (text.includes('ai_private.rate_limits') && text.startsWith('insert')) return rows([{ count: answers.rateCount ?? 1 }]);
      if (text.includes('ai_private.rate_limits')) return rows([]);
      if (text.includes("role = 'partner' and left_at is null")) return rows(answers.partner ? [{ '?column?': 1 }] : []);
      if (text.includes('from public.apartments')) return rows([{ name: 'Dira', currency: 'ILS', language: 'he' }]);
      if (text.includes('from public.memberships m')) return rows([{ id: USER, name: 'Noa', left: false }]);
      if (text.includes('to_char(now()')) return rows([{ today: '2026-12-20 (Sun)' }]);
      return rows([]);
    },
  };
}

function deps(db: Db, askAi: AssistantDeps['askAi'] = async () => 'answer'): AssistantDeps {
  const real = defaultAssistantDeps(config({ NEON_AUTH_URL: authUrl }));
  return { db, verifyToken: real.verifyToken, askAi };
}

const body = (extra: object = {}) =>
  JSON.stringify({ apartmentId: APT, messages: [{ role: 'user', content: 'How much do I owe?' }], ...extra });

async function post(d: AssistantDeps, headers: Record<string, string>, payload = body()) {
  const app = createApp(config({ NEON_AUTH_URL: authUrl }), d);
  return app.request('/api/assistant', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: payload });
}

describe('POST /api/assistant', () => {
  it('503 not_configured when no AI provider / database is set (the app then uses the basic assistant)', async () => {
    const app = createApp(config({ NEON_AUTH_URL: authUrl }));
    const res = await app.request('/api/assistant', { method: 'POST', body: body() });
    expect(res.status).toBe(503);
    expect(((await res.json()) as any).error).toBe('not_configured');
  });

  it('picks the provider from env: gateway first, then Anthropic, else none', () => {
    expect(config({ NEON_AI_GATEWAY_BASE_URL: 'https://gw/', NEON_AI_GATEWAY_TOKEN: 't', ANTHROPIC_API_KEY: 'k' }).ai).toEqual({ kind: 'gateway', baseUrl: 'https://gw', token: 't' });
    expect(config({ NEON_AI_GATEWAY_BASE_URL: 'https://gw', ANTHROPIC_API_KEY: 'k' }).ai?.kind).toBe('anthropic');
    expect(config({}).ai).toBeNull();
  });

  it('GET is 405', async () => {
    const res = await createApp(config(), deps(fakeDb())).request('/api/assistant');
    expect(res.status).toBe(405);
  });

  const rejected: [string, () => Promise<Record<string, string>>][] = [
    ['no Authorization header', async () => ({})],
    ['not a Bearer token', async () => ({ authorization: `Basic ${await token()}` })],
    ['garbage token', async () => ({ authorization: 'Bearer not.a.jwt' })],
    ['signed with another key', async () => ({ authorization: `Bearer ${await token({ signWith: otherKey })}` })],
    ['wrong issuer', async () => ({ authorization: `Bearer ${await token({ iss: 'https://evil.example' })}` })],
    ['wrong audience', async () => ({ authorization: `Bearer ${await token({ aud: 'https://evil.example' })}` })],
    ['expired', async () => ({ authorization: `Bearer ${await token({ exp: Math.floor(Date.now() / 1000) - 120 })}` })],
    ['sub is not a uuid', async () => ({ authorization: `Bearer ${await token({ sub: 'admin' })}` })],
  ];
  for (const [name, headers] of rejected) {
    it(`401 for ${name}, before touching the database`, async () => {
      const db = fakeDb({ partner: true });
      const res = await post(deps(db), await headers());
      expect(res.status).toBe(401);
      expect(((await res.json()) as any).error).toBe('unauthorized');
      expect(db.queries).toHaveLength(0);
    });
  }

  it('400 for a bad body', async () => {
    const auth = { authorization: `Bearer ${await token()}` };
    expect((await post(deps(fakeDb()), auth, 'not json')).status).toBe(400);
    expect((await post(deps(fakeDb()), auth, body({ apartmentId: 'x' }))).status).toBe(400);
  });

  it('403 for a user who is not an active partner', async () => {
    const res = await post(deps(fakeDb({ partner: false })), { authorization: `Bearer ${await token()}` });
    expect(res.status).toBe(403);
    expect(((await res.json()) as any).error).toBe('forbidden');
  });

  it('429 over the rate limit', async () => {
    const res = await post(deps(fakeDb({ partner: true, rateCount: 9 })), { authorization: `Bearer ${await token()}` });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
  });

  it('200 with the reply for an active partner; the prompt carries the apartment data', async () => {
    let system = '';
    const res = await post(
      deps(fakeDb({ partner: true }), async (s) => {
        system = s;
        return 'You owe nothing.';
      }),
      { authorization: `Bearer ${await token()}` },
    );
    expect(res.status).toBe(200);
    expect((await res.json()) as any).toEqual({ reply: 'You owe nothing.' });
    expect(system).toContain('Apartment: Dira');
  });

  it('502 when the model call fails', async () => {
    const res = await post(
      deps(fakeDb({ partner: true }), async () => {
        throw new Error('down');
      }),
      { authorization: `Bearer ${await token()}` },
    );
    expect(res.status).toBe(502);
  });
});
