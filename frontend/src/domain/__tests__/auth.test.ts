import {
  authErrorKey,
  extractSessionCookie,
  isValidEmail,
  jwtExpiry,
  normalizeEmail,
  parseAuthRedirect,
  passwordProblem,
} from '../auth';

describe('email', () => {
  it('normalizes and validates', () => {
    expect(normalizeEmail('  Noa@Example.COM ')).toBe('noa@example.com');
    expect(isValidEmail('noa@example.com')).toBe(true);
    expect(isValidEmail(' noa@example.co.il ')).toBe(true);
    expect(isValidEmail('noa@example')).toBe(false);
    expect(isValidEmail('noa example.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });
});

describe('passwordProblem', () => {
  it('needs 8 characters, a letter and a digit', () => {
    expect(passwordProblem('abc123')).toBe('tooShort');
    expect(passwordProblem('12345678')).toBe('needsLetter');
    expect(passwordProblem('abcdefgh')).toBe('needsDigit');
    expect(passwordProblem('שותף2026')).toBeNull();
    expect(passwordProblem('shutaf2026')).toBeNull();
  });
});

describe('authErrorKey', () => {
  it('maps Neon Auth (Better Auth) error codes and messages', () => {
    expect(authErrorKey({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe('invalidCredentials');
    expect(authErrorKey({ message: 'Invalid email or password' })).toBe('invalidCredentials');
    expect(authErrorKey({ code: 'EMAIL_NOT_VERIFIED' })).toBe('emailNotConfirmed');
    expect(authErrorKey({ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' })).toBe('userExists');
    expect(authErrorKey({ code: 'PASSWORD_TOO_SHORT' })).toBe('weakPassword');
    expect(authErrorKey({ code: 'INVALID_OTP' })).toBe('invalidCode');
    expect(authErrorKey({ code: 'OTP_EXPIRED' })).toBe('invalidCode');
    expect(authErrorKey({ status: 429, message: 'x' })).toBe('rateLimited');
    expect(authErrorKey({ code: 'cancelled' })).toBe('cancelled');
    expect(authErrorKey({ message: 'Network request failed' })).toBe('network');
    expect(authErrorKey({ code: 'session_not_saved', message: 'x' })).toBe('sessionNotSaved');
    expect(authErrorKey({ message: 'something else' })).toBe('unknown');
    expect(authErrorKey(null)).toBe('unknown');
  });
});

describe('extractSessionCookie', () => {
  it('finds the session cookie among several Set-Cookie lines', () => {
    const header =
      '__Secure-neon-auth.session_data=abc; Path=/; Secure, __Secure-neon-auth.session_token=tok.sig%2B1; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None';
    expect(extractSessionCookie(header)).toBe('__Secure-neon-auth.session_token=tok.sig%2B1');
    expect(extractSessionCookie('neon-auth.session_token=xyz; Path=/')).toBe('neon-auth.session_token=xyz');
  });
  it('tells "cleared" apart from "not there"', () => {
    expect(extractSessionCookie('__Secure-neon-auth.session_token=; Max-Age=0; Path=/')).toBeNull();
    expect(extractSessionCookie('__Secure-neon-auth.session_token=old; Max-Age=0')).toBe('');
    expect(extractSessionCookie('other=1')).toBeNull();
    expect(extractSessionCookie(null)).toBeNull();
  });
});

describe('jwtExpiry', () => {
  it('reads exp without verifying', () => {
    const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(jwtExpiry(`${b64url({ alg: 'EdDSA' })}.${b64url({ sub: 'u', exp: 1766321585 })}.sig`)).toBe(1766321585);
    expect(jwtExpiry('not-a-jwt')).toBe(0);
  });
});

describe('parseAuthRedirect', () => {
  it('reads the Neon session verifier or the error', () => {
    expect(parseAuthRedirect('shutaf://auth-callback?neon_auth_session_verifier=abc-123')).toEqual({
      verifier: 'abc-123',
    });
    expect(
      parseAuthRedirect('exp://192.168.1.5:8081/--/auth-callback?neon_auth_session_verifier=xyz&x=1'),
    ).toEqual({ verifier: 'xyz' });
    expect(parseAuthRedirect('shutaf://auth-callback?error=access_denied&error_description=Denied+by+user')).toEqual({
      error: 'Denied by user',
    });
    expect(parseAuthRedirect('shutaf://auth-callback')).toEqual({});
  });
});
