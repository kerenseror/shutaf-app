// Railway setup for Shutaf, with the Railway CLI (npm package "@railway/cli", pinned in
// infra/package.json). Safe to run again: each step checks first and only adds what is missing.
//
//   node infra/railway-setup.mjs        (or double-click infra/railway-setup.bat)
//
// Result: project "shutaf" with environments production (git branch main) and dev (git branch
// dev), each with the services backend (root /backend) and frontend (root /frontend), their
// variables, and public *.up.railway.app domains. Run infra/neon-setup first: it saves the
// Neon URLs this script uses (infra/neon-urls.local.json).
// Secrets (DATABASE_URL, AI keys) are typed in hidden, sent to Railway on stdin, never printed
// or saved. What the CLI cannot do is listed at the end (see infra/README.md, "בלוח הבקרה").

import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import {
  allObjects,
  allStrings,
  ask,
  askSecret,
  c,
  closeIo,
  fail,
  INFRA,
  ok,
  parseJson,
  REPO,
  run,
  step,
  warn,
  yesNo,
} from './lib.mjs';

const PROJECT_NAME = 'shutaf';
const GITHUB_REPO = 'kerenseror/shutaf-app';
const ENVIRONMENTS = { production: 'main', dev: 'dev' }; // Railway environment → git branch
const SERVICES = ['backend', 'frontend'];
const PORTS = { backend: '8080', frontend: '3000' };

// Neon production (public, also in frontend/.env.example). Dev comes from neon-urls.local.json.
const NEON_PROD = {
  authUrl: 'https://ep-jolly-frost-bdz1du53.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth',
  dataApiUrl: 'https://ep-jolly-frost-bdz1du53.apirest.c-8.us-east-2.aws.neon.tech/neondb/rest/v1',
};

/** The production Neon endpoint: no dev variable may contain it. */
const PROD_ENDPOINT = 'ep-jolly-frost-bdz1du53';
const PROD_SENSITIVE = (key) => key === 'DATABASE_URL' || key === 'NEON_AUTH_URL' || key.startsWith('EXPO_PUBLIC_');

const manual = []; // dashboard steps the CLI could not do
const rw = (args, opts) => run('railway', args, opts);
const rwJson = (args) => {
  const r = rw([...args, '--json']);
  return { ...r, json: r.ok ? parseJson(r.stdout) : null };
};

function neonUrls() {
  const file = join(INFRA, 'neon-urls.local.json');
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  return {
    production: { ...NEON_PROD, ...(saved?.production?.authUrl ? saved.production : {}) },
    dev: saved?.dev ?? null,
  };
}

function ensureLogin() {
  step('Railway: signed in?');
  if (rw(['whoami'], { capture: false }).ok) return;
  warn('not signed in: a browser window opens. Sign in to Railway (with GitHub), then come back here.');
  if (!rw(['login'], { capture: false }).ok) throw new Error('Railway sign-in failed');
}

function findProject() {
  const r = rwJson(['list']);
  return allObjects(r.json).find((o) => o.name === PROJECT_NAME && typeof o.id === 'string');
}

function ensureProject() {
  step(`Railway: project "${PROJECT_NAME}"`);
  let project = findProject();
  if (!project) {
    warn('not found: creating it (if Railway asks for a workspace, pick yours)');
    if (!rw(['init', '--name', PROJECT_NAME], { capture: false }).ok) throw new Error('railway init failed');
    project = findProject();
    if (!project) throw new Error('the project was created but is not listed yet; run the script again');
  }
  ok(`project ${project.id}`);
  const link = rw(['link', '--project', project.id, '--environment', 'production'], { capture: false });
  if (!link.ok) throw new Error('railway link failed');
  return project.id;
}

function environmentNames() {
  const r = rwJson(['environment', 'list']);
  return new Set(allObjects(r.json).map((o) => o.name).filter((n) => typeof n === 'string'));
}

function serviceNames(env) {
  const r = rwJson(['service', 'list', '--environment', env]);
  return new Set(allObjects(r.json).map((o) => o.name ?? o.serviceName).filter((n) => typeof n === 'string'));
}

function ensureServices(env, branch) {
  step(`Railway: services in ${env}`);
  const have = serviceNames(env);
  for (const name of SERVICES) {
    if (have.has(name)) {
      ok(`${name} exists`);
      continue;
    }
    const withRepo = rw(['add', '--service', name, '--repo', GITHUB_REPO, '--branch', branch, '--json']);
    if (withRepo.ok) {
      ok(`${name} created from ${GITHUB_REPO} (${branch})`);
      continue;
    }
    warn(`could not connect ${GITHUB_REPO} (${withRepo.stderr.trim().split('\n')[0]}): creating an empty service`);
    const empty = rw(['add', '--service', name, '--json']);
    if (!empty.ok) throw new Error(`could not create the service ${name}: ${empty.stderr.trim()}`);
    const connect = rw(['service', 'source', 'connect', '--service', name, '--environment', env, '--repo', GITHUB_REPO, '--branch', branch]);
    if (connect.ok) ok(`${name} connected to ${GITHUB_REPO} (${branch})`);
    else manual.push(`${env} → ${name} → Settings → Source → Connect Repo → ${GITHUB_REPO}, branch ${branch}`);
  }
}

/** Root directory, deploy branch and config file of both services in one environment. */
function configureSources(env, branch) {
  step(`Railway: ${env} → root directories, branch ${branch}, config files`);
  const full = [];
  const minimal = [];
  for (const s of SERVICES) {
    minimal.push('--service-config', s, 'source.rootDirectory', `/${s}`);
    full.push('--service-config', s, 'source.rootDirectory', `/${s}`);
    full.push('--service-config', s, 'source.branch', branch);
    full.push('--service-config', s, 'configFile', `/${s}/railway.json`);
  }
  const edit = (extra) => rw(['environment', 'edit', '--environment', env, ...extra, '--message', 'shutaf: monorepo setup']);
  if (edit(full).ok) return ok('done');
  warn('the full edit was refused; trying root directories only');
  for (const s of SERVICES) {
    manual.push(`${env} → ${s} → Settings → Source → Branch = ${branch}`);
    manual.push(`${env} → ${s} → Settings → Config-as-code → Railway Config File = /${s}/railway.json`);
  }
  if (edit(minimal).ok) {
    ok('root directories set');
  } else {
    fail('could not set root directories with the CLI');
    for (const s of SERVICES) manual.push(`${env} → ${s} → Settings → Source → Root Directory = /${s}`);
  }
}

/** Current variables as a Map (values stay in memory only: never printed or saved). */
function variableValues(service, env) {
  const r = rw(['variable', 'list', '--service', service, '--environment', env, '--json'], { quiet: true });
  const json = r.ok ? parseJson(r.stdout) : null;
  const out = new Map();
  if (Array.isArray(json)) for (const v of json) out.set(v?.name ?? v?.key, v?.value ?? null);
  else if (json && typeof json === 'object') for (const [k, v] of Object.entries(json)) out.set(k, typeof v === 'string' ? v : v?.value ?? null);
  out.delete(undefined);
  return out;
}

/** Keys of a dev service whose value still points at the production Neon endpoint. */
function productionLeftovers(service, env) {
  if (env !== 'dev') return [];
  return [...variableValues(service, env)]
    .filter(([k, v]) => PROD_SENSITIVE(k) && typeof v === 'string' && v.includes(PROD_ENDPOINT))
    .map(([k]) => k);
}

function setVars(service, env, vars) {
  const pairs = Object.entries(vars).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!pairs.length) return;
  const r = rw(['variable', 'set', ...pairs.map(([k, v]) => `${k}=${v}`), '--service', service, '--environment', env, '--skip-deploys']);
  if (r.ok) ok(`${service}: ${pairs.map(([k]) => k).join(', ')}`);
  else {
    fail(`${service}: could not set variables: ${r.stderr.trim()}`);
    manual.push(`${env} → ${service} → Variables: ${pairs.map(([k, v]) => `${k}=${v}`).join('  ')}`);
  }
}

function setSecret(service, env, key, value) {
  const r = rw(['variable', 'set', key, '--stdin', '--service', service, '--environment', env, '--skip-deploys'], { input: value });
  if (r.ok) ok(`${service}: ${key} (secret) set`);
  else {
    fail(`${service}: could not set ${key}: ${r.stderr.trim()}`);
    manual.push(`${env} → ${service} → Variables → New Variable → ${key} (paste the secret there)`);
  }
}

async function configureVariables(env, neon, ai) {
  step(`Railway: variables in ${env}`);
  if (!neon?.authUrl || !neon?.dataApiUrl) {
    fail(`no Neon URLs for ${env}: run infra/neon-setup first`);
    manual.push(`${env}: run infra/neon-setup, then this script again (Neon URLs missing)`);
    return;
  }
  if (env === 'dev' && JSON.stringify(neon).includes(PROD_ENDPOINT)) {
    throw new Error('the "dev" Neon URLs in infra/neon-urls.local.json point at production; run infra/neon-setup again');
  }
  // Reference variables (${{service.VAR}}) are resolved by Railway, per environment.
  setVars('backend', env, {
    PORT: PORTS.backend,
    NEON_AUTH_URL: neon.authUrl,
    AUTH_ORIGIN: 'https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}',
    CORS_ORIGINS: 'https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}',
  });
  setVars('frontend', env, {
    PORT: PORTS.frontend,
    BACKEND_URL: 'http://${{backend.RAILWAY_PRIVATE_DOMAIN}}:${{backend.PORT}}',
    EXPO_PUBLIC_NEON_AUTH_URL: neon.authUrl,
    EXPO_PUBLIC_NEON_DATA_API_URL: neon.dataApiUrl,
    EXPO_PUBLIC_API_URL: 'https://${{backend.RAILWAY_PUBLIC_DOMAIN}}',
    EXPO_PUBLIC_AI_ASSISTANT: ai ? 'on' : undefined,
  });

  const have = new Set(variableValues('backend', env).keys());
  // dev is a copy of production: a DATABASE_URL that still points at production must be replaced
  // (checked on every run, by value, without printing it).
  const mustReplace = productionLeftovers('backend', env).includes('DATABASE_URL');
  if (mustReplace) warn('dev\'s DATABASE_URL points at PRODUCTION (copied): paste the dev one');
  if (have.has('DATABASE_URL') && !mustReplace) ok('backend: DATABASE_URL already set (not changed)');
  else {
    console.log(c.yellow(`\n  DATABASE_URL of the Neon branch for ${env} (from infra/neon-setup, "Show the connection strings").`));
    console.log(c.yellow('  Needed only for the AI assistant. Enter = skip (you can add it later in the dashboard).'));
    const db = await askSecret(`  DATABASE_URL for ${env}`);
    if (db) setSecret('backend', env, 'DATABASE_URL', db);
    else if (mustReplace) {
      const del = rw(['variable', 'delete', 'DATABASE_URL', '--service', 'backend', '--environment', env]);
      if (del.ok) warn('removed the copied production DATABASE_URL from dev (the dev assistant stays off until you add the dev one)');
      else manual.push(`dev → backend → Variables → DATABASE_URL: replace it with the dev branch connection string`);
    }
  }
  if (ai) {
    for (const key of ai.keys) {
      if (have.has(key)) ok(`backend: ${key} already set (not changed)`);
      else {
        const value = await askSecret(`  ${key} for ${env}`);
        if (value) setSecret('backend', env, key, value);
      }
    }
    if (ai.gatewayUrl) setVars('backend', env, { NEON_AI_GATEWAY_BASE_URL: ai.gatewayUrl });
  }

  // Final check for dev: nothing may still point at the production Neon endpoint.
  for (const service of SERVICES) {
    const left = productionLeftovers(service, env);
    if (!left.length) continue;
    fail(`${env} → ${service}: still pointing at PRODUCTION: ${left.join(', ')}`);
    manual.push(`${env} → ${service} → Variables: replace ${left.join(', ')} with the dev branch values (they contain ${PROD_ENDPOINT})`);
  }
}

function ensureDomains(env) {
  step(`Railway: public domains in ${env}`);
  const domains = {};
  for (const s of SERVICES) {
    const list = rw(['domain', 'list', '--service', s, '--environment', env, '--json']);
    let domain = allStrings(parseJson(list.stdout)).find((x) => /\.up\.railway\.app$/.test(x.replace(/^https?:\/\//, '')));
    if (!domain) {
      const r = rw(['domain', '--service', s, '--environment', env, '--port', PORTS[s], '--json']);
      domain = allStrings(parseJson(r.stdout)).find((x) => /\.up\.railway\.app/.test(x)) ?? r.stdout.match(/[\w.-]+\.up\.railway\.app/)?.[0];
      if (!r.ok || !domain) {
        fail(`${s}: could not generate a domain`);
        manual.push(`${env} → ${s} → Settings → Networking → Generate Domain (port ${PORTS[s]})`);
        continue;
      }
    }
    domains[s] = `https://${domain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
    ok(`${s}: ${domains[s]}`);
  }
  return domains;
}

async function askAi() {
  step('AI assistant');
  console.log('  Without an AI key the app uses the free basic assistant (no cost). You can add a key later.');
  if (!(await yesNo('  Set up the AI assistant now?', false))) return null;
  const kind = await ask('  Which provider: 1 = Anthropic API key, 2 = Neon AI Gateway', '1');
  if (kind === '2') {
    const gatewayUrl = await ask('  NEON_AI_GATEWAY_BASE_URL (public, e.g. https://br-…-api.ai.c-8.us-east-2.aws.neon.tech)');
    return { keys: ['NEON_AI_GATEWAY_TOKEN'], gatewayUrl };
  }
  return { keys: ['ANTHROPIC_API_KEY'] };
}

async function main() {
  ensureLogin();
  ensureProject();
  const neon = neonUrls();
  const ai = await askAi();

  // production first; dev is a copy of it (services + variables), then adjusted.
  if (!environmentNames().has('production')) {
    step('Railway: environment production');
    if (!rw(['environment', 'new', 'production']).ok) throw new Error('could not create the production environment');
  }
  ensureServices('production', ENVIRONMENTS.production);
  configureSources('production', ENVIRONMENTS.production);
  await configureVariables('production', neon.production, ai);

  step('Railway: environment dev');
  // Never create dev without the dev Neon URLs: the copy would keep production's values.
  if (!neon.dev?.authUrl || !neon.dev?.dataApiUrl) {
    throw new Error(
      'infra/neon-urls.local.json has no "dev" Neon URLs. Run infra/neon-setup first (it creates the Neon dev branch and saves them), then run this script again. production is already set up; dev was NOT created.',
    );
  }
  if (!environmentNames().has('dev')) {
    const r = rw(['environment', 'new', 'dev', '--duplicate', 'production', '--json']);
    if (r.ok) ok('created dev as a copy of production');
    else throw new Error(`could not create the dev environment: ${r.stderr.trim()}`);
  } else ok('dev exists');
  const devServices = serviceNames('dev');
  for (const s of SERVICES) {
    if (!devServices.has(s)) manual.push(`dev → the service ${s} is missing: in the dashboard switch to "dev" → + Create → GitHub Repo (${GITHUB_REPO}) → name it ${s}`);
  }
  configureSources('dev', ENVIRONMENTS.dev);
  await configureVariables('dev', neon.dev, ai);

  const domains = { production: ensureDomains('production'), dev: ensureDomains('dev') };

  step('Neon Auth must trust the frontend sites');
  for (const env of Object.keys(ENVIRONMENTS)) {
    const url = domains[env].frontend;
    if (!url) continue;
    if (await yesNo(`  Add ${url} to Neon Auth (${env} branch) now?`, true)) {
      closeIo();
      spawnSync(process.execPath, [join(INFRA, 'neon-setup.mjs'), '--trust', env, url], { stdio: 'inherit', cwd: REPO });
    } else manual.push(`node infra/neon-setup.mjs --trust ${env} ${url}`);
  }

  step('Summary');
  console.log(JSON.stringify(domains, null, 2));
  console.log('\nDeploy: push to GitHub (main → production, dev → dev), or in the dashboard press "Deploy" on each service.');
  console.log('Check:  <backend domain>/health answers {"ok":true,...}; open the frontend domain and sign in.');
  if (manual.length) {
    console.log(c.yellow('\nDo these by hand in the Railway dashboard (infra/README.md explains each one):'));
    for (const m of [...new Set(manual)]) console.log(c.yellow(`  - ${m}`));
  } else console.log(c.green('\nNothing left to do by hand, except checking the items in infra/README.md.'));
}

main()
  .catch((e) => {
    fail(e.message);
    if (manual.length) for (const m of [...new Set(manual)]) console.log(c.yellow(`  - ${m}`));
    process.exitCode = 1;
  })
  .finally(closeIo);
