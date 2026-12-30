/* StokShizu sunucusu — disk katmanı. Ana dosya aynı zamanda geçerli bir StokShizu yedeğidir (uygulamadan geri yüklenebilir).
 * Yazım: geçici dosya → fsync → yeniden adlandırma. Yarıda kesilirse eski dosya olduğu gibi kalır. */
'use strict';
const fs = require('fs'), fsp = fs.promises, path = require('path');
const Y = require('./yetki.js');
const bekle = ms => new Promise(r => setTimeout(r, ms));
const p2 = n => String(n).padStart(2, '0');
const gun = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());

async function klasorSync(dir) { let h; try { h = await fsp.open(dir, 'r'); await h.sync(); } catch (e) { /* Windows'ta klasör fsync yok */ } finally { if (h) await h.close().catch(() => { }); } }
/** Windows'ta virüs tarayıcısı dosyayı kısa süre tutabilir: birkaç kez denenir. */
async function tasi(a, b) { for (let i = 0; ; i++) { try { return await fsp.rename(a, b); } catch (e) { if (i >= 8 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; await bekle(40 * (i + 1)); } } }
async function guvenliYaz(dosya, veri, mode) {
  const tmp = dosya + '.tmp', h = await fsp.open(tmp, 'w', mode || 0o600);
  try { await h.writeFile(veri); await h.sync(); } finally { await h.close(); }
  await tasi(tmp, dosya); await klasorSync(path.dirname(dosya));
}

class Depo {
  constructor(dir, opt) {
    this.dir = dir; this.opt = Object.assign({ gunluk: 60, saatlik: 48 }, opt);
    this.ana = path.join(dir, 'stok-verisi.json'); this.onceki = path.join(dir, 'stok-verisi.onceki.json');
    this.yedek = path.join(dir, 'yedekler'); this.foto = path.join(dir, 'foto'); this.cop = path.join(this.foto, 'silinen');
    this.rev = 0; this.D = null; this.savedAt = 0; this.uyari = '';
    fs.mkdirSync(this.yedek, { recursive: true }); fs.mkdirSync(this.cop, { recursive: true });
  }
  oku(f) {
    const o = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!o || !o.D || !o.D.items || !Array.isArray(o.D.moves) || Y.zararli(o)) throw new Error('içerik geçersiz');
    return { rev: +o.rev || 0, savedAt: +o.savedAt || 0, D: Y.duzelt(o) };
  }
  yedekler() { return fs.readdirSync(this.yedek).filter(f => /^yedek-.*\.json$/.test(f)).map(f => { const p = path.join(this.yedek, f); return { p, t: fs.statSync(p).mtimeMs }; }).sort((a, b) => b.t - a.t).map(x => x.p); }
  /** Açılış: ana dosya bozuksa kenara ayrılır, sırayla önceki sürüm ve yedekler denenir. Hiçbiri okunamazsa boş BAŞLAMAZ. */
  yukle() {
    const aday = [this.ana, this.onceki].concat(this.yedekler()).filter(f => fs.existsSync(f)); let hata = '';
    for (const f of aday) {
      try {
        const o = this.oku(f); this.D = o.D; this.savedAt = o.savedAt; this.rev = o.rev;
        // Yedekten dönüldüyse sürüm no ileri alınır: açık cihazlar eski sürümü kendi verileriyle karıştırmasın.
        if (f !== this.ana) { this.rev += 1000; this.uyari = 'Ana veri dosyası okunamadı' + (hata ? ' (' + hata + ')' : ' (dosya yok)') + '. Şu dosyadan devam ediliyor: ' + f; if (fs.existsSync(this.ana)) fs.renameSync(this.ana, path.join(this.dir, 'bozuk-' + Date.now() + '.json')); }
        return this;
      } catch (e) { hata = hata || e.message; }
    }
    if (aday.length) throw new Error('Veri dosyaları okunamadı (' + hata + '). Boş veriyle başlanmadı. Klasör: ' + this.dir);
    return this;
  }
  async kaydet(D, zorlaYedek) {
    const rev = this.rev + 1, savedAt = Date.now(), text = JSON.stringify({ app: 'hmstock', ver: D.ver, savedAt, rev, D });
    if (this.D && fs.existsSync(this.ana)) {
      await this.yedekle(zorlaYedek);
      try { await fsp.rm(this.onceki, { force: true }); await fsp.link(this.ana, this.onceki); } catch (e) { await fsp.copyFile(this.ana, this.onceki); }
    }
    await guvenliYaz(this.ana, text);
    this.D = D; this.rev = rev; this.savedAt = savedAt;
    return rev;
  }
  /** Değişiklikten ÖNCEKİ hâl: günde bir, saatte bir; toplu değişiklikte her seferinde. Eskiler silinir. */
  async yedekle(zorla) {
    const d = new Date(), k = gun(d), adlar = ['yedek-' + k + '.json', 'yedek-saat-' + k + '-' + p2(d.getHours()) + '.json'];
    if (zorla) adlar.push('yedek-once-' + k + '-' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '-' + this.rev + '.json');
    for (const a of adlar) { const f = path.join(this.yedek, a); if (fs.existsSync(f)) continue; await fsp.copyFile(this.ana, f + '.tmp'); await tasi(f + '.tmp', f); }
    const l = (await fsp.readdir(this.yedek)).sort();
    const buda = async (re, n) => { const x = l.filter(f => re.test(f)); for (const f of x.slice(0, Math.max(0, x.length - n))) await fsp.rm(path.join(this.yedek, f), { force: true }); };
    await buda(/^yedek-\d{4}-/, this.opt.gunluk); await buda(/^yedek-saat-/, this.opt.saatlik); await buda(/^yedek-once-/, 30);
  }

  /* Fotoğraflar: kimlik yalnızca harf, rakam, - ve _ olabilir; yol parçası taşıyamaz. */
  fotoYol(id) { return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? path.join(this.foto, id.toLowerCase() === id && !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(id) ? id + '.img' : '_' + Buffer.from(id).toString('hex') + '.img') : null; }
  static tur(b) { if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'; if (b.length > 12 && b.toString('latin1', 1, 4) === 'PNG') return 'image/png'; if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'; return ''; }
  async fotoOku(id) { const p = this.fotoYol(id); if (!p) return null; try { return await fsp.readFile(p); } catch (e) { return null; } }
  async fotoYaz(id, b) { const p = this.fotoYol(id), o = await this.fotoOku(id); if (o && o.equals(b)) return; if (o) await this.fotoSil(id); await guvenliYaz(p, b); }
  /** Silinen fotoğraf 30 gün "foto/silinen" klasöründe bekler. */
  async fotoSil(id) { const p = this.fotoYol(id); try { await tasi(p, path.join(this.cop, Date.now() + '-' + path.basename(p))); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } }
  copTemizle() { for (const f of fs.readdirSync(this.cop)) if (parseInt(f, 10) < Date.now() - 30 * 864e5) fs.rmSync(path.join(this.cop, f), { force: true }); }
}
module.exports = { Depo, guvenliYaz };
