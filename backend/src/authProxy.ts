import type { Config } from './config.js';
import { neonAuthCookies, stripCookieDomain } from './cookies.js';

/**
 * Same-origin proxy to Neon Auth for the WEB app: ALL /api/auth/* → `${NEON_AUTH_URL}/*`.
 *
 * Why: Neon Auth sets its session cookie from *.neon.tech. On the app's own site that is a
 * third-party cookie, so browsers block it (or never send it back). The web app calls
 * /api/auth on its own origin instead; the frontend server forwards /api/* here (Railway
 * private network), and this handler forwards to Neon Auth and re-issues each Set-Cookie
 * without its Domain, so the browser stores it for the frontend's origin (first-party).
 *
 * The phone app does NOT use this: it calls Neon Auth directly and keeps the cookie itself.
 *
 * Origin / CSRF: we must set Origin ourselves (Neon Auth checks it against its trusted
 * domains), which would hide a cross-site request from Better Auth's own CSRF check. So we
 * check first: a request whose Origin is neither AUTH_ORIGIN nor the browser-facing origin,
 * or that the browser marks `Sec-Fetch-Site: cross-site`, gets 403. Then we send AUTH_ORIGIN
 * when set, else the browser-facing origin (X-Forwarded-Proto/Host from the frontend server
 * or the Railway edge, else the request URL). The cookie is also re-issued SameSite=Lax.
 */

const PREFIX = '/api/auth';

// Headers we must not copy back from the upstream response. fetch() already decoded the body,
// so content-encoding/content-length would be wrong; Set-Cookie is rewritten separately.
const SKIP_RESPONSE = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
  'set-cookie',
]);
// CORS for /api/auth is ours to decide (it is same-origin only), never Neon Auth's.
const skipResponse = (key: string) => SKIP_RESPONSE.has(key) || key.startsWith('access-control-');

/** The origin the browser sees, as told by the proxies in front of us. */
export function browserOrigin(request: Request): string {
  const url = new URL(request.url);
  const first = (v: string | null) => v?.split(',')[0]?.trim() || null;
  const proto = first(request.headers.get('x-forwarded-proto')) ?? url.protocol.replace(':', '');
  const host = first(request.headers.get('x-forwarded-host')) ?? request.headers.get('host') ?? url.host;
  return `${proto}://${host}`;
}

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export async function proxyAuth(request: Request, config: Config): Promise<Response> {
  const base = config.neonAuthUrl;
  if (!base) return json({ code: 'proxy_misconfigured', message: 'Missing NEON_AUTH_URL' }, 500);

  const own = config.authOrigin ?? browserOrigin(request);
  const origin = request.headers.get('origin');
  const allowed = new Set([own, browserOrigin(request)]);
  if (origin && !allowed.has(origin.replace(/\/+$/, ''))) {
    return json({ code: 'forbidden_origin', message: 'Cross-site auth requests are not allowed' }, 403);
  }
  if (request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    return json({ code: 'forbidden_origin', message: 'Cross-site auth requests are not allowed' }, 403);
  }

  const url = new URL(request.url);
  const rest = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : url.pathname;
  const upstreamUrl = `${base}${rest.startsWith('/') ? rest : `/${rest}`}${url.search}`;

  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const accept = request.headers.get('accept');
  if (accept) headers.set('accept', accept);
  const cookie = neonAuthCookies(request.headers.get('cookie'));
  if (cookie) headers.set('cookie', cookie);
  headers.set('origin', own);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    return json({ code: 'network', message: `Auth proxy: ${String((e as Error)?.message ?? e)}` }, 502);
  }

  const out = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!skipResponse(key.toLowerCase())) out.set(key, value); // includes set-auth-jwt
  });
  for (const c of upstream.headers.getSetCookie()) out.append('set-cookie', stripCookieDomain(c));

  const body = upstream.status === 204 || upstream.status === 304 ? null : await upstream.arrayBuffer();
  return new Response(body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}
