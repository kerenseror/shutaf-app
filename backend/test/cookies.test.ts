import { describe, expect, it } from 'vitest';
import { neonAuthCookies, stripCookieDomain } from '../src/cookies.js';

describe('stripCookieDomain', () => {
  it('removes Domain and turns SameSite=None into Lax, keeping the rest', () => {
    expect(
      stripCookieDomain(
        '__Secure-neon-auth.session_token=abc.sig; Path=/; HttpOnly; Secure; SameSite=None; Domain=.neon.tech; Max-Age=600',
      ),
    ).toBe('__Secure-neon-auth.session_token=abc.sig; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600');
    expect(stripCookieDomain('a=1; samesite=none')).toBe('a=1; samesite=Lax');
    expect(stripCookieDomain('a=1; SameSite=Strict')).toBe('a=1; SameSite=Strict');
    expect(stripCookieDomain('a=1; domain=example.com')).toBe('a=1');
    expect(stripCookieDomain('a=1; Path=/')).toBe('a=1; Path=/');
  });
});

describe('neonAuthCookies', () => {
  it('keeps only neon-auth cookies', () => {
    expect(neonAuthCookies('other=1; __Secure-neon-auth.session_token=abc; neon-auth.x=2; _ga=3')).toBe(
      '__Secure-neon-auth.session_token=abc; neon-auth.x=2',
    );
    expect(neonAuthCookies('other=1')).toBe('');
    expect(neonAuthCookies(null)).toBe('');
  });
});
