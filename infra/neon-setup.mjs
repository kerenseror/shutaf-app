// Neon setup for Shutaf, with the Neon CLI (npm package "neon", pinned in infra/package.json).
// Safe to run again: every step checks first and only creates what is missing.
//
//   node infra/neon-setup.mjs                      (or double-click infra/neon-setup.bat)
//   node infra/neon-setup.mjs --trust production https://frontend-production-xxxx.up.railway.app
//   node infra/neon-setup.mjs --trust dev https://frontend-dev-xxxx.up.railway.app
//
// What it does:
//   1. sign in to Neon (browser) if needed
//   2. create the branch "dev" from production (br-dawn-salad-bd1v0x4q) if missing
//   3. make sure Neon Auth and the Data API are on for "dev" (production already has both)
//   4. print the public URLs (Auth, Data API) of both branches and, on request, the
//      connection strings (SECRETS: shown on screen only, never saved)
//   5. apply neon/migrations/*.sql in order to "dev", then run neon/tests/rls_and_rules_test.sql
//      (must print ALL TESTS PASSED)
//   6. save the PUBLIC URLs to infra/neon-urls.local.json for railway-setup.mjs
//   --trust <branch> <url>: add a trusted domain to that branch's Neon Auth (the Railway
//      frontend URL), so sign-in from that site is accepted.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrate, runTests } from './db.mjs';
import { allObjects, allStrings, c, closeIo, fail, INFRA, ok, parseJson, run, step, warn, yesNo } from './lib.mjs';

const PROJECT = 'square-flower-42585581';
const PROD_BRANCH = 'br-dawn-salad-bd1v0x4q';
const DEV_BRANCH = 'dev';
const DATABASE = 'neondb';
const P = ['--project-id', PROJECT];

const neon = (args, opts) => run('neon', args, opts);
const neonJson = (args) => {
  const r = neon([...args, '-o', 'json']);
  return { ...r, json: r.ok ? parseJson(r.stdout) : null };
};

function ensureLogin() {
  step('Neon: signed in?');
  // Shown to the user (not captured): if the CLI has to sign in, its link must be visible.
  if (neon(['me'], { capture: false }).ok) return ok('signed in');
  warn('not signed in: a browser window opens. Sign in to Neon, then come back here.');
  const login = neon(['login'], { capture: false });
  if (!login.ok || !neon(['me'], { capture: false }).ok) throw new Error('Neon sign-in failed');
  ok('signed in');
}

function findBranch(nameOrId) {
  const list = neonJson(['branches', 'list', ...P]);
  if (!list.ok) throw new Error(`could not list branches: ${list.stderr.trim()}`);
  return allObjects(list.json).find(
    (o) => typeof o.id === 'string' && o.id.startsWith('br-') && (o.id === nameOrId || o.name === nameOrId),
  );
}

function ensureDevBranch() {
  step(`Neon: branch "${DEV_BRANCH}"`);
  const found = findBranch(DEV_BRANCH);
  if (found) {
    ok(`exists (${found.id})`);
    return found.id;
  }
  const r = neonJson(['branches', 'create', ...P, '--name', DEV_BRANCH, '--parent', PROD_BRANCH, '--no-secrets']);
  if (!r.ok) throw new Error(`could not create the branch: ${r.stderr.trim()}`);
  const created = findBranch(DEV_BRANCH);
  if (!created) throw new Error('the branch was created but is not listed yet; run the script again');
  ok(`created ${created.id} from production`);
  return created.id;
}

const authUrlIn = (json) => allStrings(json).find((s) => /^https:\/\/[^\s]*neonauth[^\s]*\/auth\/?$/.test(s));
const dataApiUrlIn = (json) => allStrings(json).find((s) => /^https:\/\/[^\s]*apirest[^\s]*\/rest\/v1\/?$/.test(s));

function ensureAuth(branch, { create }) {
  const status = neonJson(['neon-auth', 'status', ...P, '--branch', branch]);
  let url = status.ok ? authUrlIn(status.json) : undefined;
  if (!url && create) {
    warn(`Neon Auth is off on ${branch}: enabling it`);
    const r = neonJson(['neon-auth', 'enable', ...P, '--branch', branch, '--database-name', DATABASE]);
    if (!r.ok) fail(`neon-auth enable failed: ${r.stderr.trim()}`);
    const again = neonJson(['neon-auth', 'status', ...P, '--branch', branch]);
    url = authUrlIn(again.json) ?? authUrlIn(r.json);
  }
  if (url) ok(`Neon Auth: ${url.replace(/\/+$/, '')}`);
  else fail(`no Neon Auth URL for ${branch} (see infra/README.md, "Neon Auth on dev")`);
  return url?.replace(/\/+$/, '') ?? null;
}

function ensureDataApi(branch, { create }) {
  const get = neonJson(['data-api', 'get', ...P, '--branch', branch, '--database', DATABASE]);
  let url = get.ok ? dataApiUrlIn(get.json) : undefined;
  if (!url && create) {
    warn(`the Data API is off on ${branch}: enabling it (Neon Auth JWTs, default grants for "authenticated")`);
    const r = neonJson([
      'data-api', 'create', ...P, '--branch', branch, '--database', DATABASE,
      '--auth-provider', 'neon_auth', '--add-default-grants',
    ]);
    if (!r.ok) fail(`data-api create failed: ${r.stderr.trim()}`);
    const again = neonJson(['data-api', 'get', ...P, '--branch', branch, '--database', DATABASE]);
    url = dataApiUrlIn(again.json) ?? dataApiUrlIn(r.json);
  }
  if (url) ok(`Data API: ${url.replace(/\/+$/, '')}`);
  else fail(`no Data API URL for ${branch} (see infra/README.md)`);
  return url?.replace(/\/+$/, '') ?? null;
}

function connectionString(branch) {
  const r = neon(['connection-string', branch, ...P, '--database-name', DATABASE], { quiet: true });
  const line = r.stdout.split(/\r?\n/).find((l) => /^postgres(ql)?:\/\//.test(l.trim()));
  if (!r.ok || !line) throw new Error(`could not get the connection string of ${branch}: ${r.stderr.trim()}`);
  return line.trim();
}

function trustDomain(branch, url) {
  step(`Neon Auth on ${branch}: trust ${url}`);
  const id = branch === 'production' ? PROD_BRANCH : branch;
  const list = neonJson(['neon-auth', 'domain', 'list', ...P, '--branch', id]);
  const origin = new URL(url).origin;
  if (list.ok && allStrings(list.json).some((s) => s.replace(/\/+$/, '') === origin)) return ok('already trusted');
  const r = neon(['neon-auth', 'domain', 'add', origin, ...P, '--branch', id]);
  if (r.ok) ok(`trusted ${origin}`);
  else fail(`could not add it: ${r.stderr.trim()} (add it by hand: Neon Console → Auth → Domains)`);
}

async function main() {
  const args = process.argv.slice(2);
  ensureLogin();

  const trustAt = args.indexOf('--trust');
  if (trustAt !== -1) {
    const [branch, url] = args.slice(trustAt + 1);
    if (!['production', 'dev'].includes(branch) || !/^https:\/\//.test(url ?? '')) {
      throw new Error('usage: --trust production|dev https://<frontend domain>');
    }
    return trustDomain(branch, url);
  }

  const devId = ensureDevBranch();

  step('Neon: production branch (read only, nothing is changed)');
  const prod = { branchId: PROD_BRANCH, authUrl: ensureAuth(PROD_BRANCH, { create: false }), dataApiUrl: ensureDataApi(PROD_BRANCH, { create: false }) };

  step('Neon: dev branch services');
  const dev = { branchId: devId, authUrl: ensureAuth(devId, { create: true }), dataApiUrl: ensureDataApi(devId, { create: true }) };
  const allowLocal = neon(['neon-auth', 'domain', 'allow-localhost', 'enable', ...P, '--branch', devId]);
  if (allowLocal.ok) ok('Neon Auth on dev accepts localhost (for run-web.bat against dev)');

  step('Neon: migrations on dev');
  const devDb = connectionString(devId);
  await migrate(devDb);

  step('Neon: SQL rule tests on dev');
  const passed = await runTests(devDb);

  const out = join(INFRA, 'neon-urls.local.json');
  writeFileSync(out, JSON.stringify({ project: PROJECT, production: prod, dev }, null, 2) + '\n');
  step('Public URLs (also saved to infra/neon-urls.local.json for railway-setup)');
  console.log(JSON.stringify({ production: prod, dev }, null, 2));

  if (await yesNo('\nShow the two connection strings (DATABASE_URL) now? They are SECRETS', false)) {
    console.log(c.yellow('\n  SECRET, paste only into Railway → backend → Variables → DATABASE_URL. Never into git or chat.'));
    console.log(`  production: ${connectionString(PROD_BRANCH)}`);
    console.log(`  dev:        ${devDb}`);
  }
  if (!passed) process.exitCode = 1;
  console.log(passed ? c.green('\nNeon setup done.') : c.red('\nNeon setup finished, but the SQL tests FAILED (see above).'));
}

main()
  .catch((e) => {
    fail(e.message);
    process.exitCode = 1;
  })
  .finally(closeIo);
