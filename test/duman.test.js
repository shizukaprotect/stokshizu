// Duman testi: modüller yüklenir, eski marka yoktur, depolama anahtarı korunur
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
for (const f of ['core', 'cari', 'borc', 'insight', 'barcode', 'komut', 'kurt']) assert.ok(require('../www/js/' + f + '.js'), f);
const html = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
assert.ok(!/HmStock|H:M<|HOUR : MINUTE/.test(html), 'eski marka kalmış');
assert.ok(html.includes("IDB_NAME = 'hmstock'"), 'depolama anahtarı değişmiş: eski veriler açılmaz');
console.log('tamam');
