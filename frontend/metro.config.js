// Metro config for the Expo app. The only addition: during `npx expo start --web` (local dev),
// /api/* is forwarded to the local backend (BACKEND_URL, default http://localhost:8787), the
// same way server/serve.js does it on Railway. So the web app calls /api/auth and
// /api/assistant on its own origin in dev and in production.
const { getDefaultConfig } = require('expo/metro-config');
const { createApiProxy } = require('./server/proxy');

const config = getDefaultConfig(__dirname);
const proxy = createApiProxy(process.env.BACKEND_URL || 'http://localhost:8787');
const original = config.server?.enhanceMiddleware;

config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    const inner = original ? original(middleware, server) : middleware;
    return (req, res, next) => {
      if (req.url === '/api' || req.url?.startsWith('/api/')) return proxy(req, res);
      return inner(req, res, next);
    };
  },
};

module.exports = config;
