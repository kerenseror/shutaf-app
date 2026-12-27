/** @jest-environment node */
// The frontend server (server/serve.js): static files + SPA fallback + /api/* proxy to the backend.
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createFrontendServer } = require('../serve') as {
  createFrontendServer: (o: { distDir: string; backendUrl?: string }) => http.Server;
};

interface Res {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function request(base: string, p: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
  return new Promise<Res>((resolve, reject) => {
    const req = http.request(base + p, { method: init.method ?? 'GET', headers: init.headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end(init.body);
  });
}

async function listen(server: http.Server) {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

let dist: string;
let backend: http.Server;
let backendUrl: string;
let seen: { method?: string; url?: string; headers: http.IncomingHttpHeaders; body: string }[] = [];
const servers: http.Server[] = [];

beforeAll(async () => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'shutaf-dist-'));
  fs.mkdirSync(path.join(dist, '_expo/static/js/web'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>app</title>');
  fs.writeFileSync(path.join(dist, '_expo/static/js/web/entry-abc.js'), 'console.log(1)');
  fs.writeFileSync(path.join(os.tmpdir(), 'secret-outside.txt'), 'nope');

  backend = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body });
      res.setHeader('set-cookie', ['a=1; Path=/; HttpOnly', 'b=2; Path=/']);
      res.setHeader('set-auth-jwt', 'jwt');
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
  });
  backendUrl = await listen(backend);
});

afterAll(async () => {
  for (const s of [...servers, backend]) await new Promise((r) => s.close(r));
  fs.rmSync(dist, { recursive: true, force: true });
});

async function start(backend?: string) {
  const s = createFrontendServer({ distDir: dist, backendUrl: backend ?? '' });
  servers.push(s);
  return listen(s);
}

describe('frontend server', () => {
  it('serves files, with long cache for hashed bundles', async () => {
    const base = await start();
    const js = await request(base, '/_expo/static/js/web/entry-abc.js');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toContain('javascript');
    expect(js.headers['cache-control']).toContain('immutable');
    const index = await request(base, '/');
    expect(index.body).toContain('<title>app</title>');
    expect(index.headers['cache-control']).toBe('no-cache');
  });

  it('falls back to index.html for app routes, 404 for missing files', async () => {
    const base = await start();
    const route = await request(base, '/sign-in?x=1');
    expect(route.status).toBe(200);
    expect(route.body).toContain('<title>app</title>');
    expect((await request(base, '/missing.js')).status).toBe(404);
  });

  it('never serves files outside dist', async () => {
    const base = await start();
    for (const p of ['/../secret-outside.txt', '/%2e%2e/secret-outside.txt', '/..%2Fsecret-outside.txt']) {
      const res = await request(base, p);
      expect(res.body).not.toContain('nope');
    }
  });

  it('/api answers 503 when BACKEND_URL is not set', async () => {
    const base = await start();
    const res = await request(base, '/api/auth/get-session');
    expect(res.status).toBe(503);
  });

  it('forwards /api/* with cookies, body and forwarded headers; passes every Set-Cookie back', async () => {
    seen = [];
    const base = await start(backendUrl);
    const res = await request(base, '/api/auth/sign-in/email?y=2', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: '__Secure-neon-auth.session_token=s', connection: 'keep-alive' },
      body: '{"email":"a@b.c"}',
    });
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toEqual(['a=1; Path=/; HttpOnly', 'b=2; Path=/']);
    expect(res.headers['set-auth-jwt']).toBe('jwt');
    const got = seen[0];
    expect(got.method).toBe('POST');
    expect(got.url).toBe('/api/auth/sign-in/email?y=2');
    expect(got.body).toBe('{"email":"a@b.c"}');
    expect(got.headers.cookie).toBe('__Secure-neon-auth.session_token=s');
    expect(got.headers['x-forwarded-host']).toBe(base.replace('http://', ''));
    expect(got.headers['x-forwarded-proto']).toBe('http');
  });

  it('keeps the proto set by the Railway edge', async () => {
    seen = [];
    const base = await start(backendUrl);
    await request(base, '/api/assistant', { method: 'POST', headers: { 'x-forwarded-proto': 'https' }, body: '{}' });
    expect(seen[0].headers['x-forwarded-proto']).toBe('https');
  });

  it('502 when the backend is down', async () => {
    const base = await start('http://127.0.0.1:9');
    const res = await request(base, '/api/auth/get-session');
    expect(res.status).toBe(502);
  });

  it('health check', async () => {
    const base = await start();
    expect((await request(base, '/healthz')).body).toBe('ok');
  });
});
