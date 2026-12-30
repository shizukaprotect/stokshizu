/* www/ klasörünü tek bir HTML dosyasında birleştirir (APK paketleyiciye yüklemek için).
 * Kullanım: node tools/tek-dosya.js [--android] [--csp | --csp=kapali]  ->  dist/index.html
 *   --csp      sayfaya sıkı içerik politikası (CSP) yazar: yalnız bu dosyadaki betikler (SHA-256 özetiyle) çalışır.
 *   --android  kendi Android uygulamamız (android-app) için: CSP kendiliğinden açıktır. Düz dosyada kapalıdır.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff': 'font/woff' };
const dataUri = f => 'data:' + MIME[path.extname(f)] + ';base64,' + fs.readFileSync(path.join(www, f)).toString('base64');
const text = f => {
  const t = fs.readFileSync(path.join(www, f), 'utf8');
  return f.endsWith('.css') ? t.replace(/url\("\.\.\/(assets\/[\w.-]+)"\)/g, (_, a) => 'url("' + dataUri(a) + '")') : t;
};

function build() {
  return text('index.html')
    .replace(/<link rel="stylesheet" href="([^":]+)">/g, (_, f) => '<style>/* ' + f + ' */\n' + text(f) + '</style>')
    .replace(/<script src="([^":]+)"><\/script>/g, (_, f) => '<script>/* ' + f + ' */\n' + text(f) + '</script>')
    .replace(/(<link rel="[^"]*icon"[^>]*href=")(icons\/[^"]+)"/g, (_, a, f) =>
      a + dataUri(f) + '"')
    .replace(/<\/html>\s*$/, () => '</html>\n<!--\n' + ['LISANSLAR', 'OFL-DMSans', 'LISANS-maskot'].map(f => text('assets/' + f + '.txt').replace(/--+/g, '==')).join('\n\n') + '\n-->\n');   // lisans bilgisi dosyayla birlikte gider
}

/** Sayfanın gittiği dış adresler: app.js RATE_SOURCES (kur kaynakları). Yeni kaynak eklenince politika kendiliğinden genişler. */
function hosts() {
  const m = /const RATE_SOURCES\s*=\s*\[([\s\S]*?)\n\];/.exec(text('js/app.js'));
  if (!m) throw new Error('app.js içinde RATE_SOURCES bulunamadı; CSP yazılamadı.');
  return [...new Set([...m[1].matchAll(/url:'(https:\/\/[^/']+)/g)].map(x => x[1]))];
}
/** merkez: sayfa dükkândaki sunucuya da bağlanabilsin. Adresi derlemede bilinmez; telefonda hangi adrese gidilebileceğini
 *  Adres.java iki yerde tek tek denetler (yanıt başlığındaki politika ve istek süzgeci). */
/** Politikayı <meta charset>'in hemen arkasına koyar: ondan sonraki her betik özetle denetlenir. */
function withCsp(html, merkez) {
  html = html.replace(/\r\n?/g, '\n');                    // tarayıcı da satır sonlarını böyle okur; özet tutsun
  const sums = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
  const csp = ["default-src 'none'", 'script-src ' + [...new Set(sums)].join(' '), "style-src 'unsafe-inline'", 'img-src data: blob:', 'font-src data:', 'media-src data: blob:',
    "connect-src 'self' data: blob: " + hosts().join(' ') + (merkez ? ' https:' : ''), "worker-src 'none'", "frame-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
  const at = '<meta charset="utf-8">'; if (html.split(at).length !== 2) throw new Error('index.html içinde tek bir ' + at + ' olmalı.');
  return html.replace(at, () => at + '\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">');
}

if (require.main === module) {
  const arg = process.argv.slice(2), bad = arg.find(a => !['--android', '--csp', '--csp=kapali'].includes(a));
  if (bad) { console.error('Bilinmeyen seçenek: ' + bad); process.exit(2); }
  const csp = !arg.includes('--csp=kapali') && (arg.includes('--csp') || arg.includes('--android')), html = csp ? withCsp(build(), arg.includes('--android')) : build();
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
  console.log('dist/index.html yazıldı (' + (html.length / 1e6).toFixed(2) + ' MB' + (csp ? ', CSP açık' : '') + ')');
}
module.exports = { build, withCsp };
