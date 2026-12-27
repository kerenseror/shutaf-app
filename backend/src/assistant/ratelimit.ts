import type { Db } from './db.js';

// Per-user fixed-window rate limit in Postgres, the pattern from Neon's
// "LLM proxy with Neon Functions" guide. Shared by every backend instance.
// The table is created by neon/migrations/20261218000000_ai_chat_rate_limit.sql in the
// private schema ai_private (not exposed by the Data API, no grants to app roles),
// instead of the guide's lazy CREATE TABLE in public.

const WINDOW_MS = 60_000;
const CLEANUP_INTERVAL_MS = 300_000;
let lastCleanup = 0;

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetAt: number;
}

export async function checkRateLimit(pool: Db, userId: string, maxRequests: number): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = Math.floor(now / WINDOW_MS) * WINDOW_MS;
  const resetAt = windowStart + WINDOW_MS;
  try {
    // count goes up to maxRequests + 1 at most: the request that reaches it is refused.
    const { rows } = await pool.query<{ count: number }>(
      `insert into ai_private.rate_limits (user_id, window_start, count)
       values ($1, $2, 1)
       on conflict (user_id, window_start)
       do update set count = least(ai_private.rate_limits.count + 1, $3::int + 1)
       returning count`,
      [userId, windowStart, maxRequests],
    );
    const count = rows[0]?.count ?? 0;
    if (now - lastCleanup > CLEANUP_INTERVAL_MS) {
      lastCleanup = now;
      await pool.query('delete from ai_private.rate_limits where window_start < $1', [now - WINDOW_MS]);
    }
    return { success: count <= maxRequests, remaining: Math.max(0, maxRequests - count), resetAt };
  } catch (err) {
    // 42P01 / 3F000 = the migration that creates ai_private.rate_limits hasn't run yet.
    // Don't take the assistant down for that; log it so it shows in the Railway logs.
    const code = (err as { code?: string }).code;
    if (code === '42P01' || code === '3F000') {
      console.warn('assistant: ai_private.rate_limits is missing, rate limit is OFF. Apply the migration.');
      return { success: true, remaining: maxRequests, resetAt };
    }
    throw err;
  }
}
