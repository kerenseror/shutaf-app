import { extractSessionCookie, jwtExpiry } from '@/domain';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * A small client for Neon Auth (Managed Better Auth) that works in React Native.
 *
 * Why not the browser SDK: it relies on the browser's cookie jar and on
 * window.location for redirects. In the app we keep the session cookie ourselves
 * (in the phone's secure storage) and send it back on every auth request.
 *
 * Two tokens:
 *  - the session cookie: proves who you are to Neon Auth, lasts 7 days, kept in SecureStore.
 *  - a JWT: what the Data API needs (Authorization: Bearer …). Lasts 15 minutes,
 *    kept only in memory and fetched again from /get-session when it's about to expire.
 *
 * On the web we call /api/auth/* on our own origin. The frontend server (server/serve.js on
 * Railway, metro.config.js in `npx expo start --web`) forwards /api/* to the backend, whose
 * auth proxy (backend/src/authProxy.ts) forwards to Neon Auth and re-issues the session cookie
 * for our origin. Calling *.neon.tech directly from the page doesn't work: its cookie is
 * third-party there, so the browser drops it. The browser keeps the cookie (HttpOnly),
 * so we never see it on the web; we ask /get-session instead.
 *
 * Endpoints (Neon docs, "Authentication flow" + "Data API → Testing with Managed Better Auth"):
 *   POST /sign-up/email, POST /sign-in/email, GET /get-session (JWT in the set-auth-jwt header),
 *   POST /sign-out, POST /email-otp/send-verification-otp, POST /email-otp/reset-password,
 *   POST /sign-in/social.
 */

if (!process.env.EXPO_PUBLIC_NEON_AUTH_URL) throw new Error('Missing EXPO_PUBLIC_NEON_AUTH_URL. Copy .env.example to .env.');
const WEB = Platform.OS === 'web';
// Web: same-origin /api/auth (see above). Phone: Neon Auth directly.
const AUTH_URL = WEB ? '/api/auth' : process.env.EXPO_PUBLIC_NEON_AUTH_URL;

// Neon Auth only accepts requests from trusted origins. localhost is trusted
// while "Allow localhost" is on (it is, for development). See docs/auth.md before release.
const ORIGIN = process.env.EXPO_PUBLIC_NEON_AUTH_ORIGIN ?? 'https://localhost';
const COOKIE_KEY = 'neon-auth-session-cookie';
// On the web we can't see the HttpOnly cookie; this marker means "ask the server".
// It stays set for the whole tab: one empty /get-session (or a sign-out) must not stop us
// from asking again later, e.g. right after the next sign-in.
const BROWSER_COOKIE = 'browser';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}
export interface Session {
  user: AuthUser;
}
export interface AuthError {
  code?: string;
  message: string;
  status?: number;
}

let cookie: string | null = null;
let cookieLoaded = false;
let jwt: { token: string; exp: number } | null = null;
let current: Session | null = null;
const listeners = new Set<(s: Session | null) => void>();

async function loadCookie() {
  if (cookieLoaded) return;
  if (WEB) {
    cookie = BROWSER_COOKIE;
    cookieLoaded = true;
    return;
  }
  cookie = await SecureStore.getItemAsync(COOKIE_KEY).catch(() => null);
  cookieLoaded = true;
}

async function saveCookie(value: string | null) {
  if (WEB) {
    cookie = BROWSER_COOKIE; // only the server knows; see BROWSER_COOKIE
    return;
  }
  cookie = value;
  if (value) await SecureStore.setItemAsync(COOKIE_KEY, value);
  else await SecureStore.deleteItemAsync(COOKIE_KEY).catch(() => undefined);
}

function setSession(s: Session | null) {
  current = s;
  listeners.forEach((fn) => fn(s));
}

function toUser(u: { id: string; email?: string; name?: string } | null | undefined): AuthUser | null {
  return u?.id ? { id: u.id, email: u.email ?? '', name: u.name ?? '' } : null;
}

/** One request to Neon Auth. Never throws: returns { data } or { error }. */
async function call<T>(
  path: string,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<{ data: T | null; error: AuthError | null; headers?: Headers }> {
  await loadCookie();
  let res: Response;
  try {
    res = await fetch(`${AUTH_URL}${path}`, {
      method: init.method ?? 'POST',
      headers: WEB
        ? { 'Content-Type': 'application/json' } // same origin: the browser sends our cookie
        : { 'Content-Type': 'application/json', Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: WEB ? 'same-origin' : 'omit', // on the phone we send the cookie ourselves
    });
  } catch (e) {
    return { data: null, error: { code: 'network', message: String((e as Error)?.message ?? e) } };
  }

  if (!WEB) {
    const fresh = extractSessionCookie(res.headers.get('set-cookie'));
    if (fresh !== null) await saveCookie(fresh || null);
  }
  const token = res.headers.get('set-auth-jwt');
  if (token) jwt = { token, exp: jwtExpiry(token) };

  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const b = (body ?? {}) as { code?: string; message?: string };
    return { data: null, error: { code: b.code, message: b.message ?? res.statusText, status: res.status }, headers: res.headers };
  }
  return { data: body as T, error: null, headers: res.headers };
}

type UserBody = { user?: { id: string; email?: string; name?: string } | null; token?: string | null };

/** Read the session from Neon Auth (also refreshes the JWT). */
export async function refreshSession(): Promise<Session | null> {
  await loadCookie();
  if (!cookie) {
    setSession(null);
    return null;
  }
  const { data, error } = await call<UserBody>('/get-session', { method: 'GET' });
  if (error?.code === 'network') return current; // offline: keep what we had
  const user = toUser(data?.user);
  if (!user) {
    jwt = null;
    await saveCookie(null);
  }
  setSession(user ? { user } : null);
  return current;
}

export const getSession = () => current;

export function onSessionChange(fn: (s: Session | null) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A valid JWT for the Data API, or null when signed out. */
export async function getJwt(): Promise<string | null> {
  const now = Date.now() / 1000;
  if (jwt && jwt.exp - 60 > now) return jwt.token;
  await refreshSession();
  if (jwt && jwt.exp - 60 > now) return jwt.token;
  // Fallback for servers that don't send set-auth-jwt: the JWT plugin's /token endpoint.
  const { data } = await call<{ token?: string }>('/token', { method: 'GET' });
  if (data?.token) jwt = { token: data.token, exp: jwtExpiry(data.token) };
  return jwt?.token ?? null;
}

type SignInResult = { error: AuthError | null; user: AuthUser | null; signedIn: boolean };

async function afterSignIn(data: UserBody | null): Promise<SignInResult> {
  const user = toUser(data?.user);
  if (WEB) {
    // token: null = no session yet (for example, email verification is required).
    if (!user || data?.token === null) return { error: null, user, signedIn: false };
    // Don't trust the sign-in answer alone: check the browser really kept the session cookie.
    await saveCookie(BROWSER_COOKIE);
    await refreshSession();
    if (current) return { error: null, user, signedIn: true };
    return {
      error: { code: 'session_not_saved', message: 'Signed in, but the browser kept no session cookie' },
      user,
      signedIn: false,
    };
  }
  // A missing cookie means no session yet (for example, email verification is required).
  if (user && cookie) {
    setSession({ user });
    void getJwt();
    return { error: null, user, signedIn: true };
  }
  return { error: null, user, signedIn: false };
}

export async function signUpEmail(name: string, email: string, password: string): Promise<SignInResult> {
  const { data, error } = await call<UserBody>('/sign-up/email', { body: { name, email, password } });
  if (error) return { error, user: null, signedIn: false };
  return afterSignIn(data);
}

export async function signInEmail(email: string, password: string): Promise<SignInResult> {
  const { data, error } = await call<UserBody>('/sign-in/email', { body: { email, password } });
  if (error) return { error, user: null, signedIn: false };
  return afterSignIn(data);
}

export async function signOut() {
  await call('/sign-out', { body: {} });
  jwt = null;
  await saveCookie(null);
  setSession(null);
}

/** Step 1 of "forgot password": email a 6-digit code. */
export async function sendResetCode(email: string) {
  const { error } = await call('/email-otp/send-verification-otp', { body: { email, type: 'forget-password' } });
  return { error };
}

/** Step 2 of "forgot password": the code from the email + the new password. */
export async function resetPasswordWithCode(email: string, otp: string, password: string) {
  const { error } = await call('/email-otp/reset-password', { body: { email, otp, password } });
  return { error };
}

/** Start Google sign-in. Returns the Google page to open in the browser. */
export async function startSocialSignIn(provider: 'google', callbackURL: string) {
  const { data, error } = await call<{ url?: string }>('/sign-in/social', {
    body: { provider, callbackURL, disableRedirect: true },
  });
  if (error) return { url: null, error };
  if (!data?.url) return { url: null, error: { message: 'No sign-in URL' } as AuthError };
  return { url: data.url, error: null };
}

/** Finish Google sign-in: trade the verifier from the redirect URL for a session. */
export async function completeSocialSignIn(verifier: string) {
  const { data, error } = await call<UserBody & { session?: unknown }>(
    `/get-session?neon_auth_session_verifier=${encodeURIComponent(verifier)}`,
    { method: 'GET' },
  );
  if (error) return { error };
  const user = toUser(data?.user);
  if (!user || !cookie) return { error: { message: 'No session after Google sign-in' } as AuthError };
  setSession({ user });
  return { error: null };
}
