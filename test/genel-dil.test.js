/* Görünen metinlerde "saat" yalnız zaman ya da saat görseli anlamında geçebilir. Yeni bir metin buraya takılırsa:
 * ürün demek istiyorsa "ürün" yazın; gerçekten zaman ya da kadran görseliyse ifadeyi IZIN listesine ekleyin.
 * Stok Kurdu, komut ve tanıma dosyaları ayrı işte düzenleniyor (AYRI); o iş birleşince listeden çıkarın. */
'use strict';
const fs = require('fs'), path = require('path'), www = path.join(__dirname, '../www');
const AYRI = ['kurt.js', 'komut.js', 'tanima.js'], VERI = ['dil-en.js', 'icon-pack.js', 'sky-data.js', 'pdf-yazi-veri.js'];
const YASAK = /(^|[^a-zçğıöşü])(saat|kordon|kadran|kronograf|mekanizma)|casio|seiko|rolex|omega|tissot|citizen|swatch|presage/i;
/** dosya → izin verilen tam ifadeler */
const IZIN = {
  'app.js': ['günlük ciro kadranı', 'Saate göre renk', 'saate göre renk', 'Satış saatleri için', ' kadran', 'Saat', 'saat', 'kadran'],
  'kilavuz.js': ['saatini siz seçersiniz', 'Saate göre renk', 'günün saatine göre'], 'vitrin.js': ['aria-label="Saat"'], 'charts.js': ['Ay kadranı'], 'hatirlat-ui.js': ['<label>Saat<', 'Bildirim saati'], 'kasa-ui.js': [' saatinden beri'],
  'cizim.js': ['mekanizması', 'Akıllı saat', 'Cep saati', 'Kadın saati', 'Kordon', 'Kronograf', 'kordon'],
  'sektor.js': ['saat', 'Takı ve saat', 'Kol saati', 'Kordon', 'Saatlere özel alanlar', 'kasa çapı ve kadran rengi, fotoğrafsız saatlerde saat çizimi', 'Kadran rengi'],
  'kilavuz.js': ['saatini siz seçersiniz', 'Saate göre renk', 'günün saatine göre'],
  'index.html': []
};
// Tek sözcüklük izinler yalnız metnin tamamı buysa geçerlidir: varsayılan kategori adı, kod anahtarı, içe aktarma sütunu, renk eki.
const TAM = new Set(['Saat', 'saat', 'kadran', ' kadran', 'kordon']);

/** JS kaynağındaki metin sabitleri; yorumlar ve düzenli ifadeler atlanır. */
function strings(src) {
  const out = []; let i = 0, last = '', line = 1; const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); line += src.slice(i, e).split('\n').length - 1; i = e + 2; continue; }
    if (c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(last) || last === '' || /(^|\W)(return|typeof|case)$/.test(src.slice(Math.max(0, i - 8), i).trimEnd()))) {
      let cls = false; i++; while (i < n && (cls || src[i] !== '/')) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; last = '/'; continue;
    }
    if (c === "'" || c === '"' || c === '`') { let s = ''; const l0 = line; i++; while (i < n && src[i] !== c) { if (src[i] === '\\') { i++; } if (src[i] === '\n') line++; s += src[i]; i++; } i++; out.push([l0, s]); last = "'"; continue; }
    last = c; i++;
  }
  return out;
}
/** Görünmeyen kısımlar: kimlik, sınıf ve data-* değerleri, tireli/alt çizgili anahtarlar. */
const visible = s => (/^[a-zçğıöşü0-9#.]+([-_][\wçğıöşü]*)+$/.test(s) ? '' : s.replace(/\b(id|class|for|data-[a-z-]+)="[^"]*("|$)/g, ''));

const bad = [], used = {}; let count = 0;
function check(f, line, s) {
  count++; let t = visible(s); if (!YASAK.test(t)) return;
  for (const a of IZIN[f] || []) if (TAM.has(a) ? t === a : t.includes(a)) { (used[f] = used[f] || new Set()).add(a); t = TAM.has(a) ? '' : t.split(a).join(' '); }
  if (YASAK.test(t)) { const m = YASAK.exec(t); bad.push(f + ':' + line + ': …' + t.slice(Math.max(0, m.index - 40), m.index + 60) + '…'); }
}
for (const f of fs.readdirSync(path.join(www, 'js'))) if (f.endsWith('.js') && !VERI.includes(f) && !AYRI.includes(f)) strings(fs.readFileSync(path.join(www, 'js', f), 'utf8')).forEach(x => check(f, x[0], x[1]));
fs.readFileSync(path.join(www, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').split('\n').forEach((l, i) => check('index.html', i + 1, l));
for (const f of fs.readdirSync(path.join(www, 'css'))) if (f.endsWith('.css')) for (const m of fs.readFileSync(path.join(www, 'css', f), 'utf8').matchAll(/content:\s*"([^"]*)"/g)) check(f, 0, m[1]);
for (const f in IZIN) for (const a of IZIN[f]) if (!(used[f] && used[f].has(a))) bad.push('Kullanılmayan izin: ' + f + ' "' + a + '"');

// tarayıcının kendisi: örnek kaynakta yakalaması gerekenler
const T = strings("a='Saat ekle';// 'saat'\nb=/'saat/.test(x);c=\"hmstock-saat-renk\";d=`Bu saatler`");
if (T.length !== 3 || !YASAK.test(visible(T[0][1])) || YASAK.test(visible(T[1][1])) || T[2][1] !== 'Bu saatler' || count < 3000) bad.push('tarayıcı çalışmıyor: ' + JSON.stringify(T) + ' ' + count);
if (bad.length) { console.error('Ürün yerine saat dili kalmış:\n' + bad.join('\n')); process.exit(1); }
console.log('genel-dil.test.js: ' + count + ' metin tarandı, tamam');
