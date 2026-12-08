const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Allow importing Drizzle migration files (.sql).
config.resolver.sourceExts.push('sql');
// Web: expo-sqlite runs SQLite from a .wasm file in a worker.
config.resolver.assetExts.push('wasm');

// Web: the synchronous SQLite API needs SharedArrayBuffer, which browsers allow only on
// cross-origin isolated pages. Expo serves the HTML page before Metro's middleware runs,
// so server.enhanceMiddleware would miss it: add the headers to every dev-server response.
const ISOLATION_HEADERS = {
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
if (!http.ServerResponse.prototype.__financeIsolation) {
  const writeHead = http.ServerResponse.prototype.writeHead;
  http.ServerResponse.prototype.writeHead = function (...args) {
    if (!this.headersSent) {
      for (const [name, value] of Object.entries(ISOLATION_HEADERS)) {
        if (!this.hasHeader(name)) this.setHeader(name, value);
      }
    }
    return writeHead.apply(this, args);
  };
  http.ServerResponse.prototype.__financeIsolation = true;
}

module.exports = config;
