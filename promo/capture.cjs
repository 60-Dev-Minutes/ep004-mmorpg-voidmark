// Render with the local game client, not an account on the live realm.
const { chromium } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http');
const esbuild = require('esbuild');
const player = require('../src/services/playerService'),
  world = require('../src/services/worldService');
const { state } = require('../src/services/store');
const root = path.resolve(__dirname, '..'),
  dir = process.env.FRAMES || '/tmp/vmfilm';
fs.mkdirSync(dir, { recursive: true });
const vertical = process.env.VERTICAL === '1';
const { PORT = 0, MODE = 'proof', FIRST = 0, LAST = vertical ? 539 : 959 } = process.env;

function flight() {
  const account = { accountId: 1, username: 'Vega' };
  state.accounts.set(1, account);
  const { characterId: id } = player.createCharacter(account, { name: 'Vega', faction: 'AURORA_LEAGUE' });
  state.activeConnections.set(id, {});
  const nav = player.getNavigation(id);
  const shots = [];
  const snap = () =>
    JSON.parse(JSON.stringify({ pilot: player.summarizeCharacter(id), world: world.getWorldSnapshot(id) }));
  world.moveCharacterToNode(id, 'PLANET_0_0');
  for (let n = 0; n < 165 && !nav.docked; n++) {
    world.simulateWorldStep(200);
    shots.push(snap());
  }
  if (!nav.docked) throw Error('No landing');
  const landing = snap(),
    mines = [];
  for (let i = 0; i < 2; i++) {
    player.getRuntime(id).mineCooldownUntil = 0;
    const mine = world.mineAtCurrentLocation(id, 'copper_ore');
    mines.push({ ...snap(), mine });
  }
  return { shots: shots.slice(80, 124), landing, mines };
}

async function main() {
  const client =
    fs.readFileSync(path.join(root, 'flight/main.ts'), 'utf8').split('function frame(t: number)')[0] +
    "\nexport {space,sync,hud,status,school,notify}; export function live(){ connected=true; status('Online',true); }";
  const result = await esbuild.build({
    entryPoints: [path.join(__dirname, 'reel.js')],
    write: false,
    bundle: true,
    format: 'iife',
    outdir: dir,
    loader: { '.woff2': 'dataurl', '.woff': 'dataurl' },
    plugins: [
      {
        name: 'replay',
        setup(b) {
          b.onLoad({ filter: /flight\/main\.ts$/ }, () => ({
            contents: client,
            loader: 'ts',
            resolveDir: path.join(root, 'flight'),
          }));
          b.onLoad({ filter: /flight\/space\.ts$/ }, (args) => ({
            contents: fs.readFileSync(args.path, 'utf8') + '\nexport {globe, rocks};',
            loader: 'ts',
            resolveDir: path.join(root, 'flight'),
          }));
        },
      },
    ],
  });
  const html = fs
    .readFileSync(path.join(root, 'flight/index.html'), 'utf8')
    .replace(
      '<script type="module" src="/main.ts"></script>',
      '<link rel="stylesheet" href="/bundle.css"><script src="/bundle.js"></script>',
    );
  const routes = {
    '/icon.svg': fs.readFileSync(path.join(root, 'client/icon.svg')),
    '/manifest.webmanifest': '{}',
    '/': html,
    '/bundle.js': result.outputFiles.find((f) => f.path.endsWith('.js')).contents,
    '/bundle.css': result.outputFiles.find((f) => f.path.endsWith('.css')).contents,
    '/run.json': JSON.stringify(flight()),
  };
  for (const a of ['astra', 'veil', 'lumen'])
    routes['/art/' + a + '.jpg'] = fs.readFileSync(path.join(root, 'flight/public/art/' + a + '.jpg'));
  const server = http.createServer((req, res) => {
    if (!Object.hasOwn(routes, req.url)) return res.writeHead(404).end();
    res.writeHead(200, {
      'content-type':
        req.url === '/'
          ? 'text/html'
          : req.url.endsWith('css')
            ? 'text/css'
            : req.url.endsWith('.js')
              ? 'text/javascript'
              : req.url.endsWith('.json')
                ? 'application/json'
                : 'image/jpeg',
    });
    res.end(routes[req.url]);
  });
  await new Promise((r) => server.listen(Number(PORT), '127.0.0.1', r));
  const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await b.newPage(
      vertical
        ? { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5 }
        : { viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 },
    );
    page.on('pageerror', (e) => console.error(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 160));
    });
    await page.addInitScript(() => {
      let seed = 2401;
      Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.waitForFunction(() => window.ready, {}, { timeout: 12000 });
    if (MODE === 'news') {
      const still = await page.evaluate(() => window.reel(-2));
      fs.writeFileSync(path.join(root, 'flight/frontier.webp'), Buffer.from(still.split(',')[1], 'base64'));
      return;
    }
    if (!vertical) {
      const cover = await page.evaluate(() => window.reel(-1));
      fs.writeFileSync(
        path.join(__dirname, 'Voidmark-Cover.jpg'),
        Buffer.from(cover.split(',')[1], 'base64'),
      );
    }
    const proof = vertical
      ? [17, 47, 65, 109, 137, 168, 189, 225, 246, 258, 280, 295, 311, 324, 353, 401, 446, 505]
      : [
          12, 58, 107, 145, 211, 252, 285, 313, 356, 390, 443, 473, 513, 568, 608, 637, 662, 689, 712, 732,
          755, 780, 822, 847, 884, 939,
        ];
    const frames =
      MODE === 'proof'
        ? proof.filter((n) => n >= FIRST && n <= LAST)
        : Array.from({ length: LAST - FIRST + 1 }, (_, i) => i + Number(FIRST));
    const begin = Date.now();
    for (const n of frames) {
      const file = path.join(
        dir,
        (vertical ? (MODE === 'proof' ? 'q' : 'v') : MODE === 'proof' ? 'p' : 'f') +
          String(n).padStart(4, '0') +
          '.jpg',
      );
      const data = await page.evaluate((n) => window.reel(n), n);
      if (data) fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
      else await page.screenshot({ path: file, type: 'jpeg', quality: 96, animations: 'disabled' });
      if (n % 60 === 0 || n === frames.at(-1)) console.log(n, ((Date.now() - begin) / 1000).toFixed(2));
    }
  } finally {
    await b.close();
    server.close();
  }
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
