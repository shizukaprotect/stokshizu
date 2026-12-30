// Tek dosyalık sürüm (tools/tek-dosya.js): kaynağın birebir aynısı, eksiksiz ve dışarıya bağımsız.
'use strict';
const assert = require('assert'), test = require('node:test'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const kok = path.join(__dirname, '..'), oku = (...p) => fs.readFileSync(path.join(kok, ...p), 'utf8');
const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'paket-')); process.on('exit', () => fs.rmSync(gecici, { recursive: true, force: true }));
for (const d of ['www', 'tools']) fs.cpSync(path.join(kok, d), path.join(gecici, d), { recursive: true });
execFileSync(process.execPath, [path.join(gecici, 'tools/tek-dosya.js')]);
const yeni = fs.readFileSync(path.join(gecici, 'dist/index.html'), 'utf8'), sayfa = oku('www', 'index.html');

test('dist/index.html kaynakla aynı', () => { const f = path.join(kok, 'dist/index.html'); assert.ok(fs.existsSync(f) && fs.readFileSync(f, 'utf8') === yeni, 'dist eski. Çalıştırın: node tools/tek-dosya.js'); });
test('sayfadaki her betik, aynı sırada ve değişmeden pakettedir', () => {
  const l = [...sayfa.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]); assert.ok(l.length > 20); let yer = 0;
  for (const f of l) { const i = yeni.indexOf('<script>/* ' + f + ' */\n' + oku('www', f) + '</script>', yer); assert.ok(i >= yer, f); yer = i + 1; }
});
test('sayfadaki her stil pakettedir', () => { for (const [, f] of sayfa.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) assert.ok(yeni.includes('<style>/* ' + f + ' */'), f); });
test('www/js ve www/css içinde sayfaya bağlanmamış dosya yok', () => { for (const d of ['js', 'css']) for (const f of fs.readdirSync(path.join(kok, 'www', d))) assert.ok(sayfa.includes('"' + d + '/' + f + '"'), d + '/' + f + ' index.html içinde yok'); });
test('pakette yerel dosyaya ya da ağa giden bağlantı kalmadı', () => {
  const govde = yeni.replace(/<script>[\s\S]*?<\/script>/g, '');
  assert.deepEqual([...govde.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="(?!data:)([^"]*)"/g)].map(m => m[1]), []);
  assert.deepEqual([...govde.matchAll(/url\(["']?(?!data:|#|%23)([^"')]+)/g)].map(m => m[1]), []);
});
test('betik içinde sayfayı erken bitirecek </script> yok', () => assert.equal((yeni.match(/<script\b/g) || []).length, (yeni.match(/<\/script>/g) || []).length));
