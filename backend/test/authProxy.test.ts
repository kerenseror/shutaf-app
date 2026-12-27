import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { browserOrigin } from '../src/authProxy.js';
import { config, readBody, startServer } from './helpers.js';

const noDeps = { db: null, verifyToken: null, askAi: null };

interface Seen {
  method: string;
  url: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}
let seen: Seen[] = [];
let upstream: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  // A fake Neon Auth: records what it got, answers with two cookies (one with Domain) and a JWT header.
  upstream = await startServer(async (req, res) => {
    seen.push({ method: req.method!, url: req.url!, headers: req.headers, body: await readBody(req) });
    if (req.url?.startsWith('/neondb/auth/redirect')) {
      res.writeHead(302, { location: 'https://accounts.google.com/x' });
      return res.end();
    }
    res.setHeader('set-cookie', [
      '__Secure-neon-auth.session_token=tok.sig; Path=/; HttpOnly; Secure; SameSite=None; Domain=.neon.tech; Max-Age=604800',
      '__Secure-neon-auth.session_data=d; Path=/; Domain=ep-x.neonauth.neon.tech; Secure',
    ]);
    res.setHeader('set-auth-jwt', 'header.payload.sig');
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ user: { id: 'u1' }, token: 't' }));
  });
});
afterAll(() => upstream.close());

const appWith = (env: Record<string, string> = {}) =>
  createApp(config({ NEON_AUTH_URL: `${upstream.url}/neondb/auth/`, ...env }), noDeps);

describe('ALL /api/auth/*', () => {
  it('forwards path, query, body and only Neon Auth cookies; strips Domain from Set-Cookie', async () => {
    seen = [];
    const res = await appWith().request('http://backend.internal:8080/api/auth/sign-in/email?x=1', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'other=1; __Secure-neon-auth.session_token=old; _ga=2',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'shutaf.up.railway.app',
        authorization: 'Bearer should-not-be-forwarded',
      },
      body: JSON.stringify({ email: 'a@b.c', password: 'pw' }),
    });
    expect(res.status).toBe(200);
    expect((await res.json()) as any).toEqual({ user: { id: 'u1' }, token: 't' });

    const got = seen[0];
    expect(got.method).toBe('POST');
    expect(got.url).toBe('/neondb/auth/sign-in/email?x=1');
    expect(JSON.parse(got.body)).toEqual({ email: 'a@b.c', password: 'pw' });
    expect(got.headers.cookie).toBe('__Secure-neon-auth.session_token=old');
    expect(got.headers.origin).toBe('https://shutaf.up.railway.app');
    expect(got.headers.authorization).toBeUndefined();

    expect(res.headers.getSetCookie()).toEqual([
      '__Secure-neon-auth.session_token=tok.sig; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800',
      '__Secure-neon-auth.session_data=d; Path=/; Secure',
    ]);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('set-auth-jwt')).toBe('header.payload.sig');
  });

  it('GET without cookies sends no Cookie header; AUTH_ORIGIN wins over forwarded headers', async () => {
    seen = [];
    const res = await appWith({ AUTH_ORIGIN: 'http://localhost:8081/' }).request('http://x/api/auth/get-session', {
      headers: { 'x-forwarded-host': 'evil.example' },
    });
    expect(res.status).toBe(200);
    expect(seen[0].method).toBe('GET');
    expect(seen[0].headers.cookie).toBeUndefined();
    expect(seen[0].headers.origin).toBe('http://localhost:8081');
  });

  it('403 for a foreign Origin, before calling Neon Auth', async () => {
    seen = [];
    const res = await appWith().request('http://x/api/auth/sign-out', {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'x-forwarded-proto': 'https', 'x-forwarded-host': 'shutaf.up.railway.app' },
    });
    expect(res.status).toBe(403);
    expect(((await res.json()) as any).code).toBe('forbidden_origin');
    expect(seen).toHaveLength(0);
  });

  it('accepts the browser-facing Origin and AUTH_ORIGIN', async () => {
    const fwd = { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'shutaf.up.railway.app' };
    const a = await appWith().request('http://x/api/auth/sign-out', { method: 'POST', headers: { ...fwd, origin: 'https://shutaf.up.railway.app' } });
    expect(a.status).toBe(200);
    const b = await appWith({ AUTH_ORIGIN: 'https://shutaf.example' }).request('http://x/api/auth/sign-out', {
      method: 'POST',
      headers: { ...fwd, origin: 'https://shutaf.example' },
    });
    expect(b.status).toBe(200);
  });

  it('403 when the browser says Sec-Fetch-Site: cross-site (even without Origin)', async () => {
    seen = [];
    const res = await appWith().request('http://x/api/auth/get-session', { headers: { 'sec-fetch-site': 'cross-site' } });
    expect(res.status).toBe(403);
    expect(seen).toHaveLength(0);
  });

  it('no Origin: sends AUTH_ORIGIN to Neon Auth', async () => {
    seen = [];
    await appWith({ AUTH_ORIGIN: 'https://shutaf.example' }).request('http://x/api/auth/get-session', { headers: { 'sec-fetch-site': 'same-origin' } });
    expect(seen[0].headers.origin).toBe('https://shutaf.example');
  });

  it('passes redirects through instead of following them', async () => {
    const res = await appWith().request('http://x/api/auth/redirect');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://accounts.google.com/x');
  });

  it('500 when NEON_AUTH_URL is missing', async () => {
    const res = await createApp(config(), noDeps).request('/api/auth/get-session');
    expect(res.status).toBe(500);
    expect(((await res.json()) as any).code).toBe('proxy_misconfigured');
  });

  it('502 when Neon Auth is unreachable', async () => {
    const res = await createApp(config({ NEON_AUTH_URL: 'http://127.0.0.1:9/auth' }), noDeps).request(
      '/api/auth/get-session',
    );
    expect(res.status).toBe(502);
    expect(((await res.json()) as any).code).toBe('network');
  });
});

describe('browserOrigin', () => {
  it('uses forwarded headers, else the request URL', () => {
    expect(browserOrigin(new Request('http://internal:8080/a', { headers: { 'x-forwarded-proto': 'https, http', 'x-forwarded-host': 'a.example' } }))).toBe('https://a.example');
    expect(browserOrigin(new Request('http://localhost:8787/a'))).toBe('http://localhost:8787');
  });
});
