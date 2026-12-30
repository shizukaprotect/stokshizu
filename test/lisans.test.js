// Her paket dosyası LISANSLAR.txt'te anılır ve bilgi tek dosyaya da girer
'use strict';
const A = require('assert'), fs = require('fs'), path = require('path'), W = path.join(__dirname, '../www');
const t = fs.readFileSync(W + '/assets/LISANSLAR.txt', 'utf8'), rd = f => fs.readFileSync(W + '/' + f, 'utf8');
for (const f of fs.readdirSync(W + '/vendor')) A.ok(t.includes('www/vendor/' + f), f + ' lisans listesinde yok');
for (const f of fs.readdirSync(W + '/assets').filter(f => /\.(woff2?|ttf|otf)$/.test(f))) A.ok(t.includes('www/assets/' + f), f);
for (const f of fs.readdirSync(W + '/css')) for (const m of rd('css/' + f).matchAll(/@font-face\{font-family:"([^"]+)"/g)) A.ok(t.includes(m[1] + ' yazı tipi'), m[1]);
const v = /\.version="(0\.\d+\.\d+)"/.exec(rd('vendor/xlsx.full.min.js')); A.ok(t.includes('Sürüm    : ' + v[1]), 'SheetJS sürümü güncel değil');
const h = require('../tools/tek-dosya.js').build(); A.ok(h.includes('Kazuhiko Arase, http') && h.includes('SIL OPEN FONT LICENSE Version 1.1') && /-->\s*$/.test(h));
console.log('tamam');
