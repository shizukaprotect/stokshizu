// Tek dosyaya yazılan içerik politikası: her betiğin özeti var, satır içi izin yok, düz dosyada kapalı
'use strict';
const A = require('assert'), T = require('../tools/tek-dosya.js'), crypto = require('crypto');
const plain = T.build(); A.ok(!plain.includes('Content-Security-Policy'));
const h = T.withCsp(plain), p = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(h)[1], s = /script-src ([^;]+)/.exec(p)[1];
A.ok(!/unsafe|\*|https:/.test(s), 'betiklerde yalnız özet'); A.ok(h.indexOf('Content-Security-Policy') < h.indexOf('<script'), 'politika ilk betikten önce');
const all = [...h.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]; A.ok(all.length > 30);
for (const m of all) { A.ok(!/<script[^>]*\ssrc=/.test(m[0].slice(0, 200))); A.ok(s.includes(crypto.createHash('sha256').update(m[1]).digest('base64'))); }
for (const u of ['cdn.jsdelivr.net', 'latest.currency-api.pages.dev', 'api.frankfurter.dev']) A.ok(p.includes('https://' + u), u);
A.ok(!/\son(click|load|error|input|change)\s*=\s*["']/i.test(plain.replace(/<script[\s\S]*?<\/script>/g, '')), 'satır içi olay yok');
console.log('tamam');
