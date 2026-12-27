// The frontend service on Railway: serves the Expo web build (dist/, `web.output: "single"`)
// with an SPA fallback, and forwards /api/* to the backend over Railway's private network
// (BACKEND_URL, e.g. http://backend.railway.internal:8080). Same origin for the browser, so
// the Neon Auth cookie is first-party (*.up.railway.app is a public suffix: frontend and backend
// on two subdomains would be cross-site). No dependencies.
//
//   npm run build   → dist/   (EXPO_PUBLIC_* are read at BUILD time)
//   npm start       → node server/serve.js   (PORT, BACKEND_URL at run time)
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createApiProxy } = require('./proxy');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

/** Resolve a URL path to a file inside distDir, or null (never escapes distDir). */
function resolveFile(distDir, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const file = path.resolve(distDir, '.' + path.posix.normalize('/' + decoded));
  if (file !== distDir && !file.startsWith(distDir + path.sep)) return null;
  try {
    return fs.statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

function serveFile(req, res, file, cache) {
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const { size } = fs.statSync(file);
  res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': type, 'content-length': size, 'cache-control': cache });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/**
 * @param {{ distDir?: string, backendUrl?: string }} [options]
 */
function createFrontendServer(options = {}) {
  const distDir = path.resolve(options.distDir || path.join(__dirname, '..', 'dist'));
  const backendUrl = options.backendUrl ?? process.env.BACKEND_URL ?? '';
  const proxy = backendUrl ? createApiProxy(backendUrl) : null;
  const indexFile = path.join(distDir, 'index.html');

  return http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/api' || urlPath.startsWith('/api/')) {
      if (!proxy) {
        return send(res, 503, JSON.stringify({ error: 'not_configured', message: 'BACKEND_URL is not set' }), {
          'content-type': 'application/json',
        });
      }
      return proxy(req, res);
    }
    if (urlPath === '/healthz') return send(res, 200, 'ok', { 'content-type': 'text/plain' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method Not Allowed', { allow: 'GET, HEAD' });

    const file = resolveFile(distDir, urlPath);
    if (file) {
      const hashed = urlPath.startsWith('/_expo/static/') || urlPath.startsWith('/assets/');
      return serveFile(req, res, file, hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
    // A missing file with an extension (e.g. /x.js) is a real 404; anything else is an app route.
    if (path.posix.extname(urlPath)) return send(res, 404, 'Not Found', { 'content-type': 'text/plain' });
    if (!fs.existsSync(indexFile)) {
      return send(res, 500, 'dist/index.html is missing: run `npm run build` first', { 'content-type': 'text/plain' });
    }
    return serveFile(req, res, indexFile, 'no-cache');
  });
}

module.exports = { createFrontendServer, resolveFile };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createFrontendServer();
  // No host = all IPv6 + IPv4 addresses where available (Railway), else 0.0.0.0.
  server.listen(port, process.env.HOST || undefined, () => {
    console.log(
      `shutaf-frontend on port ${port}; /api/* -> ${process.env.BACKEND_URL || '(BACKEND_URL not set: /api answers 503)'}`,
    );
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
