/* Bütün Node testleri: node test/hepsi.js [ad parçası…]
 * test/*.test.js dosyalarını ayrı ayrı çalıştırır; biri bile düşerse çıkış kodu 1 olur. Paket kurulumu gerekmez. */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const ara = process.argv.slice(2), liste = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!ara.length || ara.some(a => f.includes(a)))).sort();
if (!liste.length) { console.error('Eşleşen test yok.'); process.exit(1); }
let dusen = 0;
for (const f of liste) {
  const t0 = Date.now(), r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 180000, maxBuffer: 64e6 }), n = /^# pass (\d+)/m.exec(r.stdout || '');
  console.log((r.status === 0 ? 'tamam ' : 'DÜŞTÜ ') + f.replace('.test.js', '').padEnd(12) + (n ? n[1] + ' test' : '').padStart(9) + ((Date.now() - t0) / 1000).toFixed(1).padStart(7) + ' sn');
  if (r.status !== 0) { dusen++; console.log(r.stdout + r.stderr + (r.error ? '\n' + r.error.message : '')); }
}
console.log(dusen ? dusen + ' dosya düştü.' : liste.length + ' dosya tamam.');
process.exit(dusen ? 1 : 0);
