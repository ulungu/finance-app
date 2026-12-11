/**
 * Serves dist/ the way the hosting does (headers from dist/_headers, index.html for app routes): npm run serve:web
 * Listens on this computer only (127.0.0.1), not on the local network.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const port = Number(process.env.PORT) || 8090;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

/** The "/*" block of _headers (the only one the site uses). */
function readHeaders() {
  const file = path.join(dist, '_headers');
  const headers = {};
  if (!fs.existsSync(file)) return headers;
  let inBlock = false;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      inBlock = line.trim() === '/*';
      continue;
    }
    const i = line.indexOf(':');
    if (inBlock && i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return headers;
}

const extra = readHeaders();
// Plain http on localhost: HSTS would only confuse the browser.
delete extra['Strict-Transport-Security'];

http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(dist, url);
    const inside = file === dist || file.startsWith(dist + path.sep);
    if (!inside || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', ...extra });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
