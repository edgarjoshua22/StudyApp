const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = __dirname, out = process.argv[2] || '/tmp/kit3d';
const ANIMS = { idle: 32, cheer: 24, sad: 24, wave: 24, walk: 16, peek: 40 };
const only = process.argv[3];
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : path.join(root, 'index.html')).pipe(res);
}).listen(0, async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 480, height: 560 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message)); p.on('console', (m) => console.log('console', m.text()));
  await p.goto(`http://localhost:${srv.address().port}/index.html`);
  await p.waitForFunction('window.ready === true', null, { timeout: 30000 });
  for (const [name, n] of Object.entries(ANIMS)) {
    if (only && only !== name) continue;
    fs.mkdirSync(`${out}/${name}`, { recursive: true });
    for (let i = 0; i < n; i++) {
      const url = await p.evaluate(([a, k, m]) => window.renderFrame(a, k, m), [name, i, n]);
      fs.writeFileSync(`${out}/${name}/${String(i).padStart(3, '0')}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(name, n);
  }
  await b.close(); srv.close();
});
