# שותף (Shutaf): an app for managing a shared apartment

A mobile app for roommates to manage their shared household: shared expenses and fixed bills, a shared shopping list, an event calendar, maintenance requests to the landlord, and an AI assistant.
Source of truth: the spec and user stories (`אפיון`, US-1 to US-33). When this file and the spec disagree, ask before deciding.

## Project context
- Final project for a development course, built by a team of three.
- **Final delivery: 2026-12-30.** Keep the scope realistic for that date.
- First target users: the team members and their roommates. Later: other roommates (students, young people), and later still, landlords who own several apartments.
- The course requires documenting how AI tools were used during development. Keep a short log in `docs/ai-usage.md` (what was asked, what was used, and what was changed by hand).

## Tech stack
- **App:** React Native with Expo (managed workflow) and TypeScript. Expo Router for navigation.
- **Repo layout (decided 20.12):** `frontend/` (the Expo app), `backend/` (a small Node/Hono server), `infra/` (Neon CLI + Railway CLI setup scripts), `neon/` (migrations and SQL tests, the DB source of truth), `docs/`, `supabase/` (reference copy). Each of `frontend/` and `backend/` is its own npm project with its own `node_modules`; run npm commands inside that folder.
- **Backend:** Neon (project "השותף 2"): Postgres, Neon Auth (Managed Better Auth), Data API (PostgREST), object storage (request photos and videos), Realtime. Plus our own `backend/` service on Railway: the web auth proxy (`/api/auth/*`) and the AI assistant (`POST /api/assistant`). No Neon Functions are used.
- **Hosting (decided 20.12):** Railway project `shutaf`, environments `production` (git `main`, Neon branch `production`) and `dev` (git `dev`, Neon branch `dev`), each with services `frontend` (root `/frontend`) and `backend` (root `/backend`). Setup and the dashboard steps: `infra/README.md`.
- **Push notifications:** Expo Notifications.
- **AI:** Claude API (Anthropic directly or the Neon AI Gateway). It is called only from `backend/`, so API keys never reach the client.
- **Platforms:** iOS and Android only, with no web version. That applies to the landlord too.
- **Web version (preview, 15.12; on Railway since 20.12):** the Expo web build (`web.output: "single"`, a static SPA). It's for the team and the lecturer to see the app working; it is not a product platform. Web-only tweaks are guarded by `Platform.OS === 'web'` (phone-width frame in `app/_layout.tsx`, `<html dir>` in `src/lib/i18n`, `/api/auth` in `src/lib/neonAuth.ts`, `/api/assistant` in `src/lib/assistant.ts`). Use Chrome; Google sign-in may not work there.
  - **Same origin for `/api/*`:** the web app calls `/api/auth/*` and `/api/assistant` on its own origin. On Railway, `frontend/server/serve.js` (no deps) serves `dist/` with SPA fallback and forwards `/api/*` to `BACKEND_URL` (private network). Locally, `frontend/metro.config.js` does the same forwarding to `http://localhost:8787`. Both use `frontend/server/proxy.js`. The auth logic lives only in `backend/src/authProxy.ts` (forwards to `NEON_AUTH_URL`, keeps only `neon-auth.*` cookies, strips `Domain=` from Set-Cookie, sends `AUTH_ORIGIN` or the browser-facing origin as Origin). Reason: Neon Auth's cookie is third-party on our site, and `*.up.railway.app` is a public suffix, so frontend and backend on two subdomains would be cross-site too.
  - **Local:** double-click `frontend/run-web.bat` (installs both projects, starts the backend in a second window on 8787, then `npx expo start --web` on 8081).
  - The phone app talks to Neon Auth and the Data API directly (unchanged), and calls the assistant at `${EXPO_PUBLIC_API_URL}/api/assistant`.
- **Testing:** the team has only iPhones. Test iOS on the team's devices with Expo Go or dev builds, and Android on an emulator or a friend's phone.

## Backends (decided 13.12; app moved to Neon the same day)
- **The app talks only to Neon.** Sign-in: `src/lib/neonAuth.ts` (REST client for Neon Auth, session cookie in expo-secure-store, 15-minute JWT in memory). Data: `src/lib/db.ts` (`db.from()` / `db.rpc()` through `@neon/postgrest-js`, JWT attached to every request). No Supabase code is left in `app/` or `src/`.
- **`supabase/` stays as a reference copy of the schema** (the team asked to keep it). It is not used by the app.
- **Neon has the same schema** (project "השותף 2", `square-flower-42585581`, branch `production`): Postgres, Neon Auth, Data API, a `request-media` bucket and Realtime. Details are in `neon/README.md`.
- **Schema changes go into `neon/migrations/` first** (and `neon/tests/`). Copy them to `supabase/migrations/` only to keep the reference copy in sync.
- **Neon differences:**
  - users are in `neon_auth."user"`
  - `auth.uid()` comes from `pg_session_jwt`
  - profiles are created by `ensure_profile()`, because there is no trigger on the user table
  - the anonymous role is `anonymous`, not `anon`
  - the cron jobs and phone sign-in are not ported yet

## Scope
Mandatory for the 30.12 delivery:
1. **Bills** (ניהול חשבונות): shared expenses, fixed bills, the balance and payments
2. **Shopping** (קניות): the shared list, linked to expenses
3. **Calendar** (לוח שנה): booking events in the apartment
4. **Landlord requests** (פניות לבעל הדירה)
5. **AI chat assistant** (עוזר שיחה)
6. **AI for shopping**: classifying items and suggesting what is missing

Optional, only if there is time: **the cleaning rota** (לוח תורנויות), including the AI first split.

Out of scope for this version: real payments through the app (Bit, PayBox), receipt upload or scanning, and a web version.

## Roles and permissions
- **Partner (שותף):** all partners have equal rights. The partner who opened the apartment has no special permissions.
- **Landlord (בעל הדירה):** a separate, limited entry point. The landlord sees only requests and messages with the partners, and has **no access** to the calendar, expenses, debts or the shopping list. Partners invite the landlord, not the other way round.
- **Full visibility between partners:** every partner sees all apartment data, including debts between other partners.
- A user can belong to more than one apartment. A landlord can manage several apartments.
- Enforce all of this with Postgres **Row Level Security**, not only in the UI.

## Agents (decided 15.12)
Three agents, defined in `.claude/agents/`:
- **main** (`main.md`): the one the team talks to. Plans, delegates, reports in Hebrew. Set as the default session agent in `.claude/settings.json`.
- **exequiter** (`exequiter.md`): writes the code from main's brief, then runs `npx tsc --noEmit` and `npx jest`.
- **bakara** (`bakara.md`, בקרה): reviews every change (correctness, security/RLS, i18n, accessibility, tests). Read-only; answers APPROVED or CHANGES NEEDED.

Flow: team → main → exequiter → bakara → (fixes back to exequiter, up to 3 rounds) → main reports to the team.

## Domain rules

### Registration and apartments
- **Sign-in (decided 13.12): email + password, or Google, on Neon Auth** (not Supabase). Forgot password = a 6-digit code by email, entered in the app. Setup, screens and test steps are in `docs/auth.md`; the logic is in `src/lib/neonAuth.ts`, `src/lib/auth.ts` and `src/domain/auth.ts` (tested). The user's id (`session.user.id`) is the JWT `sub`, which RLS reads as `auth.uid()`. A profile row is created by `ensure_profile()` inside `create_apartment` / `join_apartment`.
- One partner creates a virtual apartment and shares a short invite code. A partner who joins later sees the full history, including earlier debts and events.
- Each apartment chooses its own currency and language (Hebrew or English). The layout must support both RTL and LTR.

### Leaving an apartment
- Only the partner who leaves can remove themselves. No one can remove another partner.
- Open debts stay. The partner who left can still see their own debts and mark them as paid.
- Before leaving, the partner must hand each fixed bill they are responsible for to another partner.
- A partner who leaves is removed from the cleaning rota automatically. A partner who is only away for a while is handled manually.
- Deleting the account removes the user's personal data. What happens to their debts and apartment data is still open (US-7).

### Fixed bills
- Split equally between all partners.
- Each bill has one responsible partner who pays the supplier. The others owe that partner their share. Any partner can change who is responsible.
- The responsible partner enters the amount by hand each month.
- Only the responsible partner gets a reminder, on a date they choose. The others just see the debt in the balance.

### Shared expenses and purchases
- Anyone can add an expense (for example, a food order) and choose whether to split it equally between everyone or between 2–3 selected partners.
- The buyer marks each purchase as **shared by everyone** or **open to join**. An item never belongs to both types: a mixed purchase is recorded as two separate purchases.
- The apartment defines categories in advance (for example, toilet paper) that are always shared by everyone.
- **Default:** a partner is not part of a purchase until they join it, except for shared categories.
- A partner can join or leave a purchase at any time. The split is then recalculated, and everyone affected gets a notification.

### Payments and the balance
- Marking a payment as "paid" closes the debt immediately. The receiver does not confirm it and there is no way to dispute it. This is on purpose: the app assumes the partners trust each other.
- Partial payment is allowed, either on a specific debt or on the overall balance. A payment on the overall balance goes to the **oldest debt first**.
- **Netting:** compute net balances and show a bottom line that keeps the number of transfers to a minimum.
- **Home screen:** at the top, the net balance between each pair of partners. Below it, a detailed list of purchases and bills. At the bottom, a quick personal status ("you owe ₪50" or "people owe you ₪30") and a quick-action button (FAB) to add an expense or a shopping item.
- Store money as integers in the smallest unit (agorot or cents), never as floats. Split remainders deterministically.

### Shopping list
- One shared list. Every partner can add items and everyone sees it.
- The buyer checks off the items they bought and enters a total. The purchase is then recorded automatically as an expense, using the rules above.

### Calendar
- Event types: guests at a specific time, a party, Shabbat or a large event.
- A request must include a date and a type. It can cover a whole day or a range of hours.
- **All** partners must approve. A partner who stays silent is counted as agreeing. How long to wait depends on how far away the event is (the exact limits are still open).
- A rejection must include a reason, and the request is cancelled.
- Two events cannot overlap. A pending request already blocks its time slot.
- The requester can cancel an approved event at any time, which frees the slot. A significant edit (date, hours or type) needs approval again; a small edit does not.
- An approval is final and cannot be taken back.
- **Notifications:** none when a request is created. Only a reminder about a pending request, sent before silence turns into agreement.
- Optional: sync events to the phone's own calendar.

### Landlord requests
- Any partner can open a request, without approval from the other partners. It is sent to the landlord immediately.
- A request includes a free-text description, photos or a video, a category (plumbing, electricity, appliances, doors and windows, other) and an urgency level.
- The landlord sets the status (new, in progress, handled), replies in writing inside the request, sets a visit time and shares a supplier or contractor with their contact details.
- When the landlord marks a request as "handled", it closes. The partners do not confirm it and it cannot be reopened.
- Requests have no costs and are not linked to the bills module.
- The landlord gets a push notification for every new request or reply. The partners see the status, the replies and the visit time.
- The landlord's dashboard lists all their apartments with the status of each one's requests. The landlord also keeps a list of their tradespeople's phone numbers.

### AI assistant
- Answers questions about the apartment ("How much do I owe Dana?", "What is my job this week?", "When is the next event?") and acts on the user's behalf (adding a shopping item, opening a request).
- **Financial actions, such as marking a payment, require the user's explicit confirmation.** Other actions run immediately.
- The assistant sees all apartment data, including debts between other partners.
- It only answers when someone talks to it. It never makes suggestions or sends notifications on its own.
- Implement each action as a tool, and run it through the same server-side logic and permission checks as the UI.

### AI for shopping
- Suggests whether each item is shared or open to join, based on the apartment's categories. The buyer confirms or changes it before it is saved.
- Suggests missing items based on the apartment's purchase history. The suggestions appear in a separate section of the list, and one tap adds an item.

### Cleaning rota (optional)
- The partners define the tasks, how to split them and how often each one happens. The rota rotates automatically every week.
- Each partner sees their job for the week on the board. Tasks are not marked as done, and there are no notifications.
- Any partner can edit the board without approval.
- The AI can suggest a first split, including a difficulty rating for each task. The partners approve or change it, and the explanation is shown only when asked for.

## Design principles
- Fast and simple, with as few steps per action as possible, so people actually use it.
- A clear visual difference between the partners' area (social, light, dynamic) and the landlord's area (business-like, clean, functional).
- Hebrew first, with full RTL support. Never hard-code a text direction.
- Every visible text comes from translation files (`he`, `en`). No hard-coded strings in components.
- The visual design comes from Stitch (`docs/design-stitch.md`). Colors, radii and shadows live in `src/lib/theme.ts`, so use those tokens instead of hex values. Brand teal is `#0D9488`, positive is `#10B981` and negative is `#EF4444`. The fonts (Rubik or Assistant) are not wired in yet.
- Where the Stitch design conflicts with the spec, the spec wins until the team decides. The open conflicts are listed in `docs/design-stitch.md`.
- **UI kit** (`src/components/`):
  - `AppText` uses the Rubik font in a fixed set of variants. Headings are announced as headers.
  - `ui.tsx` holds `Page`, `Card`, `Button` (primary, secondary, ghost, danger, optionally with an icon), `IconButton`, `Chip`, `ListRow`, `EmptyState`, `Segmented` and `Input`.
  - `Avatar` draws the user's initials in a color that stays the same for each user.
  - `QuickAddSheet` is the bottom sheet behind the center + button.
  - Use these components instead of raw `Text` or `Pressable`.
- **Icons:** Ionicons from `@expo/vector-icons`. In RTL, a chevron that means "forward" is `chevron-back`, so check `I18nManager.isRTL`.
- **Navigation (decided 29.11):** the tabs are Home · Shopping · (+) · Calendar · More.
  - The + tab is a fake route (`add.tsx`). Its button opens `QuickAddSheet`.
  - `requests`, `assistant` and `bills` are hidden tabs (`href: null`) reached from More.
  - Home and Calendar draw their own header (`headerShown: false`).
- **Accessibility is required** (IS 5568, WCAG 2.0 AA; see `docs/accessibility.md`):
  - every control has a role and a label
  - text inputs get a `label`
  - no information is shown by color alone
  - touch targets are at least `MIN_TOUCH` (48)
  - never disable font scaling
  - text colors must pass `src/lib/__tests__/contrast.test.ts`, which is why Stitch's teal, emerald and red were darkened
  - the accessibility statement (`app/accessibility.tsx`) must stay current

## Open decisions
Don't make these decisions silently. Ask, or leave a marked TODO:
- How long silence takes to count as agreement in the calendar, depending on how far away the event is.
- A complete notification policy.
- Privacy: what data is stored, the terms of use, and what happens to debts and data when an account is deleted (US-7).
- What the landlord's dashboard looks like with many apartments and requests.
- How AI use during development is documented for the course.

## Where things live
- Paths below without a prefix are inside `frontend/`.
- `app/`: screens (Expo Router). `(auth)` handles sign-in and joining, `(partner)/[aptId]` holds the partner tabs, and `(landlord)` is the landlord's area.
- `src/domain/`: pure money logic, with Jest tests in `__tests__`. `splitEvenly` (remainder to the first participants, sorted by id) and `allocatePayment` (oldest debt first) are mirrored in SQL by `rewrite_shares()` and `record_payment()`. Change both together.
- `neon/migrations/` (and the reference copy in `supabase/migrations/`): the schema, RLS and RPCs. Money and approvals are written only through security-definer RPCs; clients have no direct insert on `expenses` or `payments`.
- `public.notifications` is an outbox. RPCs and triggers write to it, and the `notify` Edge Function sends the push.
- `neon/tests/rls_and_rules_test.sql`: permission and rule tests. Extend them whenever a policy or RPC changes.
- `frontend/server/`: `serve.js` (the Railway frontend server) and `proxy.js` (the `/api/*` forwarder), tested in `server/__tests__/serve.test.ts`.
- `backend/src/`: `app.ts` (routes, CORS from `CORS_ORIGINS`), `config.ts` (all env vars), `authProxy.ts` + `cookies.ts`, `assistant/` (JWT check via JWKS, partner check, context, rate limit in `ai_private.rate_limits`, AI provider). Tests (vitest) in `backend/test/`.
- **Shared code:** `backend/src/shared/assistant.ts` is an exact COPY of `frontend/src/domain/assistant.ts`, because Railway builds each service from its own folder only (a root directory uploads only that folder), so the backend can't import `../frontend`. Edit the frontend file, then run `npm run sync:shared` in `backend/`. `backend/test/shared.test.ts` fails while they differ. Keep that file import-free.
- `infra/`: `neon-setup.*` and `railway-setup.*` (`.bat` for Windows, `.sh` for Linux) run `neon-setup.mjs` / `railway-setup.mjs` with the CLIs pinned in `infra/package.json`; `db.mjs` applies `neon/migrations` (recorded in `shutaf_private.schema_migrations`) and runs the SQL tests with `pg`. Not run yet (20.12).
- `docs/plan.md`: the weekly schedule and the open decisions.

## Database reference
- **Permission helpers:**
  - `is_partner(apt)`: an active partner of the apartment
  - `was_partner(apt)`: a partner now or in the past
  - `is_landlord(apt)`
  - `active_partner_ids(apt)`
  - `can_see_expense(exp)` and `can_see_all_shares(exp)`
- **RPCs the app calls:**
  - Apartments: `create_apartment`, `join_apartment(code)`, `leave_apartment`
  - Bills: `add_expense`, `add_bill_amount`, `set_expense_participation`, `record_payment`
  - Shopping: `complete_shopping`
  - Calendar: `request_event`, `respond_event`, `cancel_event`, `edit_event`
  - Landlord requests: `update_request` (landlord only)
- **Views:** `pair_balances` gives the net debt for each pair, and `open_debts` gives the unpaid shares. Both use `security_invoker`, so the caller's RLS applies.
- **Direct table writes from the client:** allowed only on `shopping_items`, `shared_categories`, `fixed_bills`, `maintenance_requests` (insert), `request_messages`, `request_media`, `landlord_contacts`, `push_tokens` and `notifications.read_at`.
- **Internal functions, not for clients:** `rewrite_shares`, `notify_users`, `maybe_approve_event` and `process_event_deadlines`. Execute permission is revoked for clients.
- **Notifications:** sent for a split change, a marked payment, a rejected event, an event reminder, a new request, a new request message, a request status change and a bill reminder. By the spec, no notification goes out when an event request is created.

## Status (updated 2026-12-20)
Done:
- The skeleton: navigation, i18n/RTL, the Neon clients (auth + Data API) and session handling.
- Email/password and Google sign-in on Neon Auth, creating or joining an apartment, and the routing between those screens.
- The home screen, showing pair balances, the bottom line and the personal status.
- The landlord's list of apartments, with the number of open requests in each.
- **Calendar (US-19 – US-23)**, on the `dev` branch:
  - a list of upcoming events grouped by day, with approval progress and the auto-approve time
  - approve, or reject with a reason
  - the requester can cancel
  - a + button opens a form to request an event (type, date, all day or hours, details)
  - the helpers are in `src/domain/calendar.ts` and tested
  - editing an existing event (`edit_event`) has no UI yet
- **Accessibility** (branch `accessibility`):
  - screen-reader roles, labels and states everywhere
  - AA contrast, with a test
  - 48pt touch targets
  - the accessibility statement screen, linked from sign-in and from every tab header
- **Design pass** (branch `design`), built on the Stitch design:
  - Rubik font, icons, and the UI kit
  - Home: a bottom-line card, quick actions, a card per roommate with "mark as paid" (calls `record_payment`, US-14), and recent activity
  - the + sheet, a restyled calendar with date blocks, the More screen (invite code with Share, links, sign out)
  - restyled sign-in, verify, apartment, landlord and accessibility screens
  - the preview is `shutaf-preview.html` in the project folder
- The full schema, with RLS and RPCs for all six modules.
- Domain logic with Jest tests (121 on 18.12), and the SQL rule tests.

Built 18.12 (main → exequiter → bakara, all "coming soon" items):
- Expenses: add expense (`expense-new.tsx`), expenses & bills list with join/leave and monthly bill amount (`bills.tsx`), helpers in `src/domain/expenses.ts`. `add_expense` has no date parameter, so expenses are always "today".
- Shopping list (`shopping.tsx`): add, tick, delete own, finish shopping → `complete_shopping` (default split: opt-in). "In cart" ticks are local only.
- Maintenance requests for partners and landlord (`src/components/requests.tsx`, request screens, landlord apartment screen), message thread, status changes via `update_request`. Title = first line of the description. Photos/videos not built.
- Apartment switcher + remembered last apartment (`ApartmentSwitcher.tsx`, `src/lib/lastApartment.ts`); notifications screen with read state (`app/notifications.tsx`).
- Assistant screen (`assistant.tsx`), two modes:
  - **Basic mode (default, free, decided 18.12):** unless `EXPO_PUBLIC_AI_ASSISTANT=on`. No AI and no server: a keyword intent matcher (he/en) answers from the apartment's data read with `db` under the user's RLS (balances, open shopping items, events in the next 7 days, open requests, recent expenses), with an "open screen" button per reply. Logic in `src/domain/basicAssistant.ts` (tested), fetching in `src/lib/basicAssistant.ts`.
  - **AI mode (optional):** `EXPO_PUBLIC_AI_ASSISTANT=on` → `POST /api/assistant` on the backend (web: same origin; phone: `${EXPO_PUBLIC_API_URL}/api/assistant`, basic mode without it; `assistantEndpoint()` in `src/domain/assistant.ts`). The backend verifies the Neon Auth JWT, checks active-partner membership with `DATABASE_URL`, rate-limits and calls Claude via `NEON_AI_GATEWAY_BASE_URL` + `NEON_AI_GATEWAY_TOKEN`, else `ANTHROPIC_API_KEY`, else answers `503 not_configured`. The Neon Function `neon/functions/ai-chat` was removed on 20.12 (never deployed). **No AI key is configured yet.**
- Server errors mapped to translated text (`src/domain/serverErrors.ts`).
- DB hardening migration `20261218000100_hardening.sql` (applied on Neon 18.12): shopping RLS split per action, notifications update only `read_at`, `update_request` transitions, one bill amount per month by the responsible partner, `complete_shopping` locks items.
- 154 Jest tests (with the basic assistant).

Not done yet:
- Screens to create fixed bills and shared categories (the bills section stays empty until they exist).
- Request photos/videos, the landlord's tradespeople list.
- AI shopping classification (US-17/18), push notifications (`notify`), the cleaning rota (optional).
- Choosing an expense date (needs a migration).

Built 20.12 (repo split + Railway):
- `frontend/` + `backend/` + `infra/` as described in Tech stack. Verified locally: frontend tsc, 164 Jest tests, web export; backend tsc, 32 vitest tests, build; Playwright e2e (frontend server → backend → fake Neon Auth: sign-in sets the session cookie on the frontend origin, the app leaves /sign-in, a reload keeps the session).
- Not run yet: `infra/` scripts (need Neon and Railway sign-in), the first Railway deploy, Neon branch `dev`.

Not verified yet:
- The app has never been run with `npm install` or on a device. Package versions are pinned to Expo SDK 54. Run `npx expo install --fix` first.
- `20261116000100_cron_and_storage.sql` has only been written for Supabase and never run.

## Gotchas
- Railway: a service's Railway Config File path does not follow its Root Directory, so it is `/backend/railway.json` and `/frontend/railway.json` (absolute). Watch patterns are from the repo root too (`/backend/**`).
- `EXPO_PUBLIC_*` are inlined at build time: changing one on Railway needs a frontend redeploy; locally use `--clear` (Metro caches the old value).
- A Railway environment duplicated from production copies its variables, including `DATABASE_URL`: dev must get the dev branch's one (`railway-setup` handles it).
- Neon Auth must list each frontend domain as trusted (`node infra/neon-setup.mjs --trust <env> <url>`), or web sign-in is refused.
- RLS policies on `expenses` and `expense_shares` must not query each other directly, because that recurses forever. Use the security-definer helpers.
- `memberships.user_id` references `auth.users`, not `profiles`, so PostgREST can't embed `profiles` from `memberships`. Query `profiles` separately (RLS limits it to people who share an apartment with the user).
- React Native applies a change between RTL and LTR only after a reload. `applyLanguage()` calls `Updates.reloadAsync()` when the direction flips.
- `join_apartment` accepts either the partner code or the landlord code. A user can't hold both roles in the same apartment.
- In SQL tests, read invite codes as the superuser before you switch to a user, because a user who isn't a member can't see the apartment row.
- `event_deadline()` uses placeholder rules for when silence counts as approval. This is still an open decision.
- PostgREST returns a `tstzrange` as a string like `["2026-11-25 18:00:00+00","…")`. Parse it with `parseRange()`, because Hermes can't parse Postgres timestamps directly.
- The date and time pickers use `@react-native-community/datetimepicker`. iOS shows the inline compact picker; Android opens the system dialog (`src/components/DateTimeField.tsx`).
- An overlapping event request fails with error code `23P01`. The calendar screen turns it into a friendly message.

## Branches
- `main` holds a stable version. Daily work goes into `dev`, and moves to `main` through a pull request.
- Each feature gets its own branch off `dev` (for example `accessibility`), and is merged into `dev` through a pull request.
- Upload through the GitHub website only by dragging whole folders. Dragging single files flattens them into the repository root. Prefer `git` from the command line.

## Commands
- In `frontend/`: `npm test` (Jest: domain + frontend server), `npm run typecheck`, `npx expo start` (device via Expo Go), `npm run web` (browser; needs the backend on 8787 for sign-in), `npm run build` (web export to `dist/`, reads `EXPO_PUBLIC_*` at build time; `--clear` so Metro's cache never keeps old env values), `npm start` (`node server/serve.js`: serves `dist/`, `/api/*` → `BACKEND_URL`).
- In `backend/`: `npm test` (vitest), `npm run typecheck`, `npm run build` (tsc → `dist/`), `npm start`, `npm run dev` (build + run with `backend/.env`, port 8787), `npm run sync:shared`.
- In `infra/` (needs sign-in, run on the team's computer): `neon-setup.bat|.sh`, `railway-setup.bat|.sh`, `DATABASE_URL=… node db.mjs migrate test`.
- SQL tests on a plain Postgres: run `supabase/tests/00_plain_postgres_stub.sql`, then the init migration, then `rls_and_rules_test.sql`. The last one must end with `ALL TESTS PASSED`.

## Working conventions
- Talk to the user in Hebrew. Code, identifiers and commit messages are in English.
- Keep business logic (splits, netting, payment allocation, overlap checks) in pure, unit-tested functions or in Postgres functions. Don't put it inside UI components.
- Every database schema change goes in a migration file under `neon/migrations/`.
- Secrets (`DATABASE_URL`, OAuth client secrets and the Claude API key) never go into the app or into git.
- Link changes to user stories by number (for example, `US-14`) in commit messages and PRs.
