-- US-28 – US-30: per-user rate limit for the ai-chat Neon Function (neon/functions/ai-chat).
-- Fixed 60-second windows, the pattern from Neon's "LLM proxy with Neon Functions" guide.
--
-- Lives in its own schema, not in public: the Data API exposes public, and app users
-- must not be able to read or reset their own counters. Only the function writes here,
-- connecting with the injected DATABASE_URL (neondb_owner, the owner of this schema).
-- No RLS policies on purpose: no app role gets any grant.

create schema if not exists ai_private;
revoke all on schema ai_private from public;

create table if not exists ai_private.rate_limits (
  user_id      text   not null,
  window_start bigint not null, -- epoch milliseconds, rounded down to the minute
  count        int    not null default 0,
  primary key (user_id, window_start)
);

revoke all on ai_private.rate_limits from public;
