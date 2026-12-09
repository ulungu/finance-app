/**
 * After `expo export -p web`: Expo puts library assets (fonts, the SQLite .wasm) under
 * dist/assets/node_modules/…, and static hosts (Cloudflare Pages among them) skip folders named
 * node_modules on upload, so the site would get 404s for them. Move the folder and fix the links.
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const to = path.join(dist, 'assets', 'vendor');

if (fs.existsSync(from)) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.renameSync(from, to);
}

let fixed = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|html|css|json)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      if (!text.includes('/assets/node_modules/')) continue;
      fs.writeFileSync(full, text.split('/assets/node_modules/').join('/assets/vendor/'));
      fixed++;
    }
  }
}
walk(dist);

const left = [];
(function find(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) e.name === 'node_modules' ? left.push(path.join(dir, e.name)) : find(path.join(dir, e.name));
  }
})(dist);
if (left.length) {
  console.error('fix-web-export: node_modules folders still in dist:', left);
  process.exit(1);
}
console.log(`fix-web-export: links fixed in ${fixed} file(s)`);
