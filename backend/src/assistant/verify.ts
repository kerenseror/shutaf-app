import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isUuid } from '../shared/assistant.js';

/** Returns the user id (JWT `sub`) of a valid Neon Auth token, or null. */
export type VerifyToken = (authorization: string | null | undefined) => Promise<string | null>;

/**
 * Neon Auth JWTs: EdDSA, 15 minutes, iss = aud = the origin of the Neon Auth URL,
 * keys at `${NEON_AUTH_URL}/.well-known/jwks.json` (Neon docs: auth/guides/plugins/jwt).
 */
export function createVerifyToken(jwksUrl: string, issuer: string, audience: string): VerifyToken {
  const jwks = createRemoteJWKSet(new URL(jwksUrl));
  return async (authorization) => {
    if (!authorization?.toLowerCase().startsWith('bearer ')) return null;
    try {
      const { payload } = await jwtVerify(authorization.slice(7).trim(), jwks, {
        issuer,
        audience,
        algorithms: ['EdDSA'],
      });
      return typeof payload.sub === 'string' && isUuid(payload.sub) ? payload.sub : null;
    } catch {
      return null;
    }
  };
}
