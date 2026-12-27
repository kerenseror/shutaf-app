// Cookie helpers for the Neon Auth proxy (pure, tested in test/cookies.test.ts).

/**
 * Make one Neon Auth Set-Cookie line first-party for the frontend: drop Domain=… (so the
 * *.neon.tech cookie belongs to the origin the browser is talking to) and turn SameSite=None
 * into SameSite=Lax (the cookie is only ever needed same-site now, so other sites' requests
 * must not carry it). Everything else (Path, HttpOnly, Secure, Max-Age/Expires) is kept.
 */
export function stripCookieDomain(setCookie: string): string {
  return setCookie
    .split(';')
    .filter((part) => !/^\s*domain\s*=/i.test(part))
    .map((part) => (/^\s*samesite\s*=\s*none\s*$/i.test(part) ? part.replace(/=\s*none/i, '=Lax') : part))
    .join(';');
}

/** Neon Auth's own cookies (optionally with the __Secure- prefix). */
const NEON_COOKIE = /^(__Secure-)?neon-auth\./;

/**
 * From a request Cookie header keep only Neon Auth's cookies: other apps on the same host
 * (e.g. other local dev servers on localhost) must not leak to Neon. Returns '' when none.
 */
export function neonAuthCookies(cookieHeader: string | null | undefined): string {
  return (cookieHeader ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => NEON_COOKIE.test(c))
    .join('; ');
}
