const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Allow importing Drizzle migration files (.sql).
config.resolver.sourceExts.push('sql');
// Web: expo-sqlite runs SQLite from a .wasm file in a worker.
config.resolver.assetExts.push('wasm');
// Web: the synchronous SQLite API needs SharedArrayBuffer, which browsers allow only on isolated pages.
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
