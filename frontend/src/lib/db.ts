import 'react-native-url-polyfill/auto';
import { fetchWithToken, NeonPostgrestClient } from '@neon/postgrest-js';
import { getJwt } from './neonAuth';

/**
 * The Neon Data API (PostgREST): db.from('table')… and db.rpc('function', args).
 * Every request carries the signed-in user's JWT, so Row-Level Security in
 * neon/migrations decides what each user may read and write (auth.uid() = JWT sub).
 */
const dataApiUrl = process.env.EXPO_PUBLIC_NEON_DATA_API_URL;
if (!dataApiUrl) throw new Error('Missing EXPO_PUBLIC_NEON_DATA_API_URL. Copy .env.example to .env.');

export const db = new NeonPostgrestClient({
  dataApiUrl,
  options: { global: { fetch: fetchWithToken(async () => (await getJwt()) ?? '') } },
});

/** The error shape that db calls return (PostgREST errors). */
export interface DbError {
  message: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}
