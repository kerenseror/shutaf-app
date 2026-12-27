# Shutaf on Neon (second backend)

The app keeps **two backends with the same schema**:

| | Supabase | Neon |
|---|---|---|
| Role | Reference copy of the schema only (not used by the app since 13.12) | **The backend the app uses** (`src/lib/neonAuth.ts`, `src/lib/db.ts`) |
| Schema | `supabase/migrations/` | `neon/migrations/` (generated from the Supabase migration) |
| Tests | `supabase/tests/rls_and_rules_test.sql` | `neon/tests/rls_and_rules_test.sql` |

## Neon project
- **Organization:** `org-royal-boat-03264852`
- **Project:** "השותף 2" (`square-flower-42585581`), AWS US East 2, Postgres 18
- **Branches:** `production` (`br-dawn-salad-bd1v0x4q`, database `neondb`) for Railway env `production`; `dev` (child of production, made by `infra/neon-setup`) for Railway env `dev`

| Service | Status | Address (public, not a secret) |
|---|---|---|
| Postgres | Schema applied (18 tables, 2 views, RLS) | from the console / `neon` CLI (`DATABASE_URL` is a secret, keep it in `.env` only) |
| Neon Auth (Better Auth) | Enabled | `https://ep-jolly-frost-bdz1du53.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth` |
| Data API (PostgREST, RLS) | Enabled, `authenticated` gets default grants, `anonymous` gets nothing | `https://ep-jolly-frost-bdz1du53.apirest.c-8.us-east-2.aws.neon.tech/neondb/rest/v1` |
| Object storage | Bucket `request-media` (private) | via the Neon API / CLI |
| Realtime | Enabled | `https://ep-jolly-frost-bdz1du53.rt.c-8.us-east-2.aws.neon.tech/` |
| Functions | None. The AI assistant moved to the Railway `backend` service (`backend/`, `POST /api/assistant`) on 20.12; `neon/functions/ai-chat` was removed. `notify` and the AI shopping function are still planned | |
| AI Gateway | Enabled on the branch | `https://br-dawn-salad-bd1v0x4q-api.ai.c-8.us-east-2.aws.neon.tech` (optional: the `backend` service can use it via `NEON_AI_GATEWAY_BASE_URL` / `NEON_AI_GATEWAY_TOKEN`) |

## Differences from the Supabase schema
- **Users:** `neon_auth."user"` instead of `auth.users`. The ids are uuid in both, so every foreign key is the same.
- **`auth.uid()`:** comes from Neon's `pg_session_jwt` extension. The Data API sets it from the user's JWT.
- **Profiles:** Neon doesn't let the app role add a trigger to `neon_auth."user"`. So `ensure_profile()` creates the profile row, and `create_apartment()` and `join_apartment()` call it. The app can also call it right after sign-in.
- **The anonymous role** is `anonymous` here, instead of Supabase's `anon`.
- **Not yet ported:**
  - the `pg_cron` jobs from `supabase/migrations/20261116000100_cron_and_storage.sql` (calendar deadlines and bill reminders)
  - phone sign-in: Neon Auth needs its phone-number plugin and an SMS webhook
- **Rule:** every schema change goes into **both** migration folders.

## How it was verified (13.12.2026)
`neon/tests/rls_and_rules_test.sql` ran against the production branch through the Neon MCP `run_sql` tool. The test runs as real `authenticated` users with JWT claims. It covers:
- the spec example balances
- oldest-debt-first payments
- opt-in purchases
- landlord isolation
- blocking direct money writes
- requests
- the calendar (overlaps, rejection reasons, silence counts as approval)
- leaving an apartment

The test ends with `ALL TESTS PASSED` and rolls itself back. Afterwards the database had 0 apartments and 0 test users.
