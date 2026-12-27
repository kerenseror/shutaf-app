// Small helpers shared by neon-setup.mjs and railway-setup.mjs.
// The CLIs are installed locally in infra/node_modules (pinned in package.json) and started with
// `node <cli.js> ...args` (no shell), so the same code works on Windows, macOS and Linux and no
// argument (a URL with "&", a "${{...}}" Railway reference) is ever mangled by a shell.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

export const INFRA = dirname(fileURLToPath(import.meta.url));
export const REPO = join(INFRA, '..');
const require = createRequire(import.meta.url);

function binPath(pkg, name) {
  const pkgJson = require.resolve(`${pkg}/package.json`);
  const { bin } = JSON.parse(readFileSync(pkgJson, 'utf8'));
  const rel = typeof bin === 'string' ? bin : bin[name];
  return join(dirname(pkgJson), rel);
}

const CLIS = {
  neon: () => binPath('neon', 'neon'),
  railway: () => binPath('@railway/cli', 'railway'),
};

export const c = {
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};

export const step = (s) => console.log(`\n${c.bold('==> ' + s)}`);
export const ok = (s) => console.log(c.green('  ✓ ' + s));
export const warn = (s) => console.log(c.yellow('  ! ' + s));
export const fail = (s) => console.log(c.red('  ✗ ' + s));

/** Mask anything after "KEY=" for variables we consider secret, so logs never show them. */
const SECRET_ARG = /^(DATABASE_URL|ANTHROPIC_API_KEY|NEON_AI_GATEWAY_TOKEN)=/;
const show = (args) => args.map((a) => (SECRET_ARG.test(a) ? a.replace(/=.*/, '=***') : /\s/.test(a) ? JSON.stringify(a) : a)).join(' ');

/**
 * Run a CLI. capture=true returns { ok, stdout, stderr } (nothing printed except the command);
 * capture=false lets the user see and answer it (login, prompts).
 * `input` is written to stdin (for `railway variable set KEY --stdin`), never on the command line.
 */
export function run(cli, args, { capture = true, input, quiet = false } = {}) {
  if (!quiet) console.log(c.dim(`  $ ${cli} ${show(args)}`));
  const res = spawnSync(process.execPath, [CLIS[cli](), ...args], {
    encoding: 'utf8',
    stdio: capture ? ['pipe', 'pipe', 'pipe'] : input === undefined ? 'inherit' : ['pipe', 'inherit', 'inherit'],
    input,
    cwd: REPO, // Railway remembers the linked project per folder: always the repo root
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    maxBuffer: 32 * 1024 * 1024,
  });
  return { ok: res.status === 0, stdout: res.stdout ?? '', stderr: res.stderr ?? '', status: res.status };
}

/** Parse JSON from CLI output (tolerates text before the JSON). */
export function parseJson(text) {
  const t = (text ?? '').trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    const i = Math.min(...['{', '['].map((ch) => (t.indexOf(ch) === -1 ? Infinity : t.indexOf(ch))));
    if (i === Infinity) return null;
    try {
      return JSON.parse(t.slice(i));
    } catch {
      return null;
    }
  }
}

/** Every string value anywhere in a JSON value (depth-first). */
export function allStrings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => allStrings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => allStrings(v, out));
  return out;
}

/** Every object anywhere in a JSON value. */
export function allObjects(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => allObjects(v, out));
  else if (value && typeof value === 'object') {
    out.push(value);
    Object.values(value).forEach((v) => allObjects(v, out));
  }
  return out;
}

let rl = null;
const io = () => (rl ??= createInterface({ input: process.stdin, output: process.stdout }));
export function closeIo() {
  rl?.close();
  rl = null;
}

export async function ask(question, def = '') {
  const answer = (await io().question(`${question}${def ? c.dim(` [${def}]`) : ''}: `)).trim();
  return answer || def;
}

export async function yesNo(question, def = true) {
  const a = (await ask(`${question} (${def ? 'Y/n' : 'y/N'})`)).toLowerCase();
  return a ? a.startsWith('y') : def;
}

/** Ask for a secret without echoing it. Returns '' when the user just presses Enter. */
export async function askSecret(question) {
  closeIo();
  process.stdout.write(`${question} ${c.dim('(the text stays hidden; Enter = skip)')}: `);
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    const r = createInterface({ input: stdin });
    const line = await new Promise((resolve) => r.once('line', resolve));
    r.close();
    return String(line).trim();
  }
  return new Promise((resolve) => {
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          return resolve(value.trim());
        }
        if (ch === '\u0003') process.exit(130);
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}
