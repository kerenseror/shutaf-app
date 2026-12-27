// Forwards /api/* to the backend, streaming both ways. No dependencies (node:http/https only).
// Used by server/serve.js (Railway frontend service, production) and metro.config.js (local
// `npx expo start --web`), so the web app always calls /api/* on its own origin and the Neon
// Auth session cookie stays first-party. The auth logic itself lives only in backend/.
'use strict';

const http = require('node:http');
const https = require('node:https');

// Hop-by-hop headers (RFC 9110 §7.6.1) are never forwarded.
const HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function first(value) {
  const v = Array.isArray(value) ? value[0] : value;
  return v ? String(v).split(',')[0].trim() : '';
}

/**
 * @param {string} backendUrl e.g. http://backend.railway.internal:8080 (no trailing slash needed)
 * @returns {(req: import('http').IncomingMessage, res: import('http').ServerResponse) => void}
 */
function createApiProxy(backendUrl) {
  const target = new URL(backendUrl);
  const client = target.protocol === 'https:' ? https : http;
  const basePath = target.pathname.replace(/\/+$/, '');

  return function proxy(req, res) {
    const headers = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (!HOP.has(key) && key !== 'host' && value !== undefined) headers[key] = value;
    }
    // Tell the backend which origin the browser sees (its auth proxy sends it to Neon Auth).
    headers['x-forwarded-host'] = first(req.headers['x-forwarded-host']) || req.headers.host || '';
    headers['x-forwarded-proto'] = first(req.headers['x-forwarded-proto']) || (req.socket.encrypted ? 'https' : 'http');
    const forwardedFor = [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ');
    if (forwardedFor) headers['x-forwarded-for'] = forwardedFor;

    const upstream = client.request(
      {
        protocol: target.protocol,
        hostname: target.hostname.replace(/^\[|\]$/g, ''),
        port: target.port || undefined,
        method: req.method,
        path: basePath + req.url,
        headers,
        timeout: 90_000,
      },
      (upRes) => {
        const out = {};
        for (const [key, value] of Object.entries(upRes.headers)) {
          if (!HOP.has(key) && value !== undefined) out[key] = value; // set-cookie stays an array
        }
        res.writeHead(upRes.statusCode || 502, upRes.statusMessage, out);
        upRes.pipe(res);
      },
    );
    upstream.on('timeout', () => upstream.destroy(new Error('backend timeout')));
    upstream.on('error', (err) => {
      if (res.headersSent) return res.destroy(err);
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'bad_gateway', message: `Backend unreachable: ${err.message}` }));
    });
    req.pipe(upstream);
  };
}

module.exports = { createApiProxy };
