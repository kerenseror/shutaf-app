// Everything the backend reads from the environment, in one place.
// On Railway these are service variables; locally they come from backend/.env (`npm run dev`).

export type AiProvider =
  | { kind: 'gateway'; baseUrl: string; token: string }
  | { kind: 'anthropic'; baseUrl: string; apiKey: string };

export interface Config {
  port: number;
  /** "production" / "dev" on Railway (RAILWAY_ENVIRONMENT_NAME), else APP_ENV or "local". */
  env: string;
  /** The deployed git commit (Railway sets RAILWAY_GIT_COMMIT_SHA), or null. */
  commit: string | null;
  /** Neon Auth URL of the branch, without a trailing slash, e.g. https://ep-….neonauth…/neondb/auth */
  neonAuthUrl: string | null;
  /** Fixed Origin to send to Neon Auth. null = the request's browser-facing origin. */
  authOrigin: string | null;
  corsOrigins: string[];
  databaseUrl: string | null;
  jwksUrl: string | null;
  /** iss/aud of Neon Auth JWTs: the origin of the Neon Auth URL (Neon docs: auth/guides/plugins/jwt). */
  jwtIssuer: string | null;
  jwtAudience: string | null;
  ai: AiProvider | null;
  model: string;
  maxPerMinute: number;
  timeZone: string;
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');
const nonEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const neonAuthUrl = nonEmpty(env.NEON_AUTH_URL) ? trimSlash(env.NEON_AUTH_URL!.trim()) : null;
  const issuer = neonAuthUrl ? new URL(neonAuthUrl).origin : null;

  let ai: AiProvider | null = null;
  const gwBase = nonEmpty(env.NEON_AI_GATEWAY_BASE_URL);
  const gwToken = nonEmpty(env.NEON_AI_GATEWAY_TOKEN);
  const anthropicKey = nonEmpty(env.ANTHROPIC_API_KEY);
  if (gwBase && gwToken) ai = { kind: 'gateway', baseUrl: trimSlash(gwBase), token: gwToken };
  else if (anthropicKey)
    ai = {
      kind: 'anthropic',
      baseUrl: trimSlash(nonEmpty(env.ANTHROPIC_BASE_URL) ?? 'https://api.anthropic.com'),
      apiKey: anthropicKey,
    };

  return {
    port: Number(env.PORT) || 8787,
    env: nonEmpty(env.RAILWAY_ENVIRONMENT_NAME) ?? nonEmpty(env.APP_ENV) ?? 'local',
    commit: nonEmpty(env.RAILWAY_GIT_COMMIT_SHA),
    neonAuthUrl,
    authOrigin: nonEmpty(env.AUTH_ORIGIN) ? trimSlash(env.AUTH_ORIGIN!.trim()) : null,
    corsOrigins: (env.CORS_ORIGINS ?? '')
      .split(',')
      .map((s) => trimSlash(s.trim()))
      .filter(Boolean),
    databaseUrl: nonEmpty(env.DATABASE_URL),
    jwksUrl: nonEmpty(env.NEON_AUTH_JWKS_URL) ?? (neonAuthUrl ? `${neonAuthUrl}/.well-known/jwks.json` : null),
    jwtIssuer: issuer,
    jwtAudience: nonEmpty(env.AI_CHAT_JWT_AUDIENCE) ?? issuer,
    ai,
    model: nonEmpty(env.AI_CHAT_MODEL) ?? 'claude-sonnet-4-6',
    maxPerMinute: Number(env.AI_CHAT_MAX_PER_MINUTE) || 8,
    timeZone: nonEmpty(env.APP_TIME_ZONE) ?? 'Asia/Jerusalem',
  };
}
