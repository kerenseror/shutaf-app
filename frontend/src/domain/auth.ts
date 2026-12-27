/**
 * Pure helpers for sign-in on Neon Auth (Managed Better Auth).
 * No network or React Native imports here, so everything is unit-tested.
 */

export const MIN_PASSWORD = 8;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

export type PasswordProblem = 'tooShort' | 'needsLetter' | 'needsDigit';

/** Our rule: at least 8 characters, with at least one letter and one digit. */
export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length < MIN_PASSWORD) return 'tooShort';
  if (!/\p{L}/u.test(password)) return 'needsLetter';
  if (!/\d/.test(password)) return 'needsDigit';
  return null;
}

export type AuthErrorKey =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'userExists'
  | 'weakPassword'
  | 'rateLimited'
  | 'network'
  | 'invalidCode'
  | 'cancelled'
  | 'sessionNotSaved'
  | 'unknown';

/**
 * Map an error from Neon Auth (Better Auth codes such as INVALID_EMAIL_OR_PASSWORD),
 * or from the browser step of Google sign-in, to a translation key under auth.errors.*.
 */
export function authErrorKey(
  error: { code?: string | null; message?: string | null; status?: number } | null | undefined,
): AuthErrorKey {
  if (!error) return 'unknown';
  const code = (error.code ?? '').toLowerCase();
  const msg = (error.message ?? '').toLowerCase();
  // Our own code (src/lib/neonAuth.ts): Neon accepted the sign-in but the browser kept no session.
  if (code === 'session_not_saved') return 'sessionNotSaved';
  if (code === 'invalid_email_or_password' || code === 'invalid_password' || msg.includes('invalid email or password'))
    return 'invalidCredentials';
  if (code === 'email_not_verified' || msg.includes('email not verified')) return 'emailNotConfirmed';
  if (code.startsWith('user_already_exists') || msg.includes('already exists')) return 'userExists';
  if (code.startsWith('password_too_') || msg.includes('password too')) return 'weakPassword';
  if (code === 'invalid_otp' || code === 'otp_expired' || code === 'too_many_attempts' || msg.includes('otp'))
    return 'invalidCode';
  if (error.status === 429 || msg.includes('too many requests') || msg.includes('rate limit')) return 'rateLimited';
  if (code === 'cancelled' || msg.includes('cancel') || msg.includes('dismiss')) return 'cancelled';
  if (msg.includes('network') || msg.includes('fetch')) return 'network';
  return 'unknown';
}

/** The cookie that holds the Neon Auth session. Its name may carry a __Secure- prefix. */
const SESSION_COOKIE = /((?:__Secure-)?neon-auth\.session_token)=([^;,\s]+)/;

/**
 * Pull the session cookie ("name=value") out of a Set-Cookie header.
 * React Native joins several Set-Cookie lines with ", ", so we search instead of splitting.
 * Returns null when the header has no session cookie, and '' when the server cleared it.
 */
export function extractSessionCookie(setCookie: string | null | undefined): string | null {
  if (!setCookie) return null;
  const m = SESSION_COOKIE.exec(setCookie);
  if (!m) return null;
  const cleared = /max-age=0/i.test(setCookie) || m[2] === '""';
  return cleared ? '' : `${m[1]}=${m[2]}`;
}

/** Seconds-since-epoch expiry of a JWT, or 0 if it can't be read. Doesn't verify anything. */
export function jwtExpiry(jwt: string): number {
  try {
    const part = jwt.split('.')[1];
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    return typeof json.exp === 'number' ? json.exp : 0;
  } catch {
    return 0;
  }
}

/** Read what Neon Auth puts in the URL it sends back after Google sign-in. */
export function parseAuthRedirect(url: string): { verifier?: string; error?: string } {
  const out: { verifier?: string; error?: string } = {};
  const parts = url.split(/[?#]/).slice(1).join('&');
  for (const pair of parts.split('&')) {
    if (!pair) continue;
    const [k, v = ''] = pair.split('=');
    const value = decodeURIComponent(v.replace(/\+/g, ' '));
    if (k === 'neon_auth_session_verifier') out.verifier = value;
    if (k === 'error_description' || (k === 'error' && !out.error)) out.error = value;
  }
  return out;
}
