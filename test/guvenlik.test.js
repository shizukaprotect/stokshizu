// Güvenlik denetiminde bulunanlar: uydurma ödeme şekli ve kur, denetim taşması, bozuk yedek, sunucu sayfasının betik politikası
'use strict';
const A = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const C = require('../www/js/core.js'), Y = require('../sunucu/yetki.js'), T = require('../tools/tek-dosya.js'), { Depo } = require('../sunucu/depo.js');
const kop = o => JSON.parse(JSON.stringify(o)), X = '<img src=x>';
const eski = () => { const D = Y.duzelt({}); D.cfg.rates.USD = 40; D.items.A = { sku: 'A', model: 'A', unit: 'Adet', vat: 20, active: true, serial: false }; D.prices.A = { buy: 1, sell: 2, cur: 'TRY' }; D.parties.M1 = { id: 'M1', kind: 'cus', name: 'M' };
  D.moves.push({ id: 'm1', ts: Date.now() - 1e6, ty: 'in', rs: 'Diğer', sku: 'A', wh: 'MRK', q: 9, uc: 1, vat: 20 }); return Y.duzelt(kop(D)); };
const den = (D, n) => { for (let i = 0; i < (n || 1); i++) D.audit.unshift({ id: C.uid() + i, ts: Date.now(), act: 'x', sku: '', det: '', by: 'K' }); };
const dene = (rol, f) => { const o = eski(), D = Y.duzelt(kop(Y.gor(o, rol))); f(D); return Y.uygula(o, Y.duzelt(kop(D)), { role: rol, names: ['K'] }).err; };
const fis = e => D => { D.cari.push(Object.assign({ id: 'c1', no: 'THS-000001', kind: 'tah', ts: Date.now(), party: 'M1', amt: 10, cur: 'TRY', status: 'posted', method: 'nakit' }, e)); D.seq.THS = 1; den(D); };
const satis = (d, m) => D => { const b = Object.assign({ id: 'd1', kind: 'sale', no: 'SAT-000001', ts: Date.now(), party: 'M1', wh: 'MRK', cur: 'TRY', fx: 1, lines: [{ sku: 'A', q: 1, price: 2, vat: 20 }], status: 'posted', pay: 'nakit', by: 'K' }, d); D.docs.d1 = b; const h = C.docMoves(D, b)[0]; Object.assign(h, { wh: 'MRK' }, m); D.moves.push(h); D.seq.SAT = 1; den(D); };

for (const r of ['kasiyer', 'personel']) {
  A.ok(!dene(r, fis())); A.ok(!dene(r, fis({ dcur: 'USD', dfx: 40 }))); A.ok(!dene(r, satis()));
  for (const e of [{ method: 'kayip' }, { method: X }, { method: { a: 1 } }, { method: 'constructor' }, { dcur: 'USD', dfx: -1 }, { dcur: 'USD' }, { dfx: 40 }]) A.ok(dene(r, fis(e)), r + ' fiş ' + JSON.stringify(e));
  A.ok(/depo/.test(dene(r, satis({ wh: X })))); for (const m of [{ cur: 'USD' }, { cur: 'USD', fx: 9 }, { fx: 9 }]) A.ok(/uyuşmuyor/.test(dene(r, satis(null, m))), JSON.stringify(m));
  A.ok(!dene(r, D => den(D, 900))); A.ok(/denetim satırı/.test(dene(r, D => den(D, 1001))));
}
A.ok(/kurla aynı/.test(dene('kasiyer', fis({ dcur: 'USD', dfx: 0.01 }))), 'kasiyer borcun döviz karşılığını uyduramaz');

/* Bozuk yedek: açılışı ya da raporları durdurmaz */
{ const D = eski(); D.prices.B = X; D.prices.C = 5; D.cari = [{ id: 'a', kind: 'tah', party: 'M1', amt: 5, ts: X, due: X, voidTs: X }, { id: 'b', kind: 'tah', party: 'M1', amt: 5, ts: '1700000000000' }]; D.moves[0].fts = X; D.moves[0].fx = X; D.audit = [{ id: 'z', ts: X, act: 'x' }]; D.periods = [{ ym: '2020-01', end: 1, closedAt: 1, profit: X }];
  const R = Y.duzelt(kop(D)); A.ok(!R.prices.B && !R.prices.C); A.strictEqual(R.cari.length, 2, 'para kaydı atılmaz'); A.strictEqual(R.cari[0].ts, 0); A.strictEqual(R.cari[1].ts, 1700000000000); A.ok(!JSON.stringify(R).includes(X)); C.buildIndex(R); A.ok(Y.esit(R, Y.duzelt(kop(R)))); }

/* Sayfa politikası */
const duz = T.build(), and = T.withCsp(duz, true), con = h => /connect-src ([^;]+)/.exec(/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(h)[1])[1].split(' ');
A.ok(con(and).includes('https:'), 'telefondaki sayfa merkeze bağlanabilmeli'); A.ok(!con(T.withCsp(duz)).includes('https:'));
A.ok(!/<[a-z][^<>]*\son[a-z]+=\\?["']/i.test(duz.replace(/\/\* vendor[\s\S]*?<\/script>/g, '')), 'betik içinde üretilen satır içi olay da politika altında çalışmaz');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-guv-')), html = path.join(dir, 'i.html'); fs.writeFileSync(html, '<script>var a=1</script><p>x</p>');
  const S = require('../sunucu/sunucu.js').baslat({ veri: dir, httpPort: 0, html }), port = (await S.ac()).http;
  const al = (m, p, h, b) => new Promise((ok, no) => { const q = http.request({ port, host: '127.0.0.1', method: m, path: p, headers: Object.assign(b ? { 'content-type': 'application/json' } : {}, h) }, r => { let t = ''; r.on('data', c => { t += c; }); r.on('end', () => ok({ s: r.statusCode, h: r.headers, j: (() => { try { return JSON.parse(t); } catch (e) { return null; } })() })); }); q.on('error', no); q.end(b && JSON.stringify(b)); });
  const p = (await al('GET', '/')).h['content-security-policy'], s = /script-src ([^;]+)/.exec(p)[1];
  A.strictEqual(s, "'sha256-" + crypto.createHash('sha256').update('var a=1').digest('base64') + "'");
  // öykünücüdeki uygulama da bu bilgisayardan bağlanır: yerel sayılmaz, anahtar istenir
  A.strictEqual((await al('GET', '/api/state', { origin: 'https://appassets.androidplatform.net' })).s, 401); A.strictEqual((await al('GET', '/api/state')).s, 200);
  // listeden düşen denetim satırı ayrı dosyada kalır
  const y = (await al('POST', '/api/setup', null, { username: 'yon', name: 'K', password: 'deneme-1234' })).j.session, D = eski(), g = (base, d) => al('POST', '/api/state?base=' + base, { 'x-hm-session': y }, { app: 'hmstock', ver: d.ver, savedAt: 1, D: d });
  den(D); Object.assign(D.audit[0], { act: 'Yedekten geri yüklendi', det: 'İlk satır' }); A.strictEqual((await g(0, D)).s, 200); D.audit = D.audit.slice(); den(D, 5000); A.strictEqual((await g(1, D)).s, 200);
  A.ok(!S.depo.D.audit.some(a => a.det === 'İlk satır')); A.ok(/İlk satır/.test(fs.readFileSync(path.join(dir, 'denetim-arsiv.log'), 'utf8')));
  for (const k of ['con', 'nul', 'com1']) A.ok(!new RegExp('^' + k + '\\.', 'i').test(path.basename(S.depo.fotoYol(k))), 'Windows aygıt adı'); A.ok(/f1\.img$/.test(S.depo.fotoYol('f1')));
  await S.kapat(); fs.rmSync(dir, { recursive: true }); console.log('guvenlik: tamam');
})().catch(e => { console.error(e); process.exit(1); });
