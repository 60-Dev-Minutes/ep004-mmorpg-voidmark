const fs = require('node:fs');
const crypto = require('node:crypto');
const hash = crypto.createHash('sha256');
const worker = fs.readFileSync('client/service-worker.js', 'utf8');
hash.update(worker);
const files = [];
for (const file of fs.readdirSync('dist', { recursive: true }).sort()) {
  if (file === 'service-worker.js' || !fs.statSync('dist/' + file).isFile()) continue;
  hash.update(file).update(fs.readFileSync('dist/' + file));
  files.push(file === 'index.html' ? '/' : '/' + file);
}
for (const file of ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon.svg']) {
  hash.update(fs.readFileSync('client/' + file));
  files.push(file === 'index.html' ? '/classic' : '/' + file);
}
fs.writeFileSync(
  'dist/service-worker.js',
  worker
    .replace('voidmark-static-dev', 'voidmark-static-' + hash.digest('hex').slice(0, 16))
    .replace(/const files = \[[^\]]*\]/, 'const files = ' + JSON.stringify(files)),
);
