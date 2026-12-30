/* StokShizu sunucusu — kullanıcılar, oturumlar, eşleştirme anahtarı ve deneme sınırı. */
'use strict';
const fs = require('fs'), crypto = require('crypto'), { promisify } = require('util');
const { guvenliYaz } = require('./depo.js');
const scrypt = promisify(crypto.scrypt), SP = { N: 32768, r: 8, p: 1, maxmem: 80 * 1048576 };
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const ayni = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());
const ROLLER = ['yonetici', 'personel', 'kasiyer'], GUN = 864e5;
class Hata extends Error { constructor(kod, m) { super(m); this.kod = kod; } }

class Hesap {
  constructor(dosya) {
    this.dosya = dosya; this.d = { ver: 1, token: crypto.randomBytes(24).toString('base64url'), enabled: false, users: {}, sessions: {} };
    // Bozuk dosya "hesap yok" sayılmaz: sunucu açılmaz.
    if (fs.existsSync(dosya)) this.d = Object.assign(this.d, JSON.parse(fs.readFileSync(dosya, 'utf8')));
    this.users = new Map(Object.entries(this.d.users)); this.sessions = new Map(Object.entries(this.d.sessions));
    this.dene = new Map(); this.hashte = 0; this.sira = Promise.resolve();
  }
  yaz() {
    const run = () => { for (const [k, s] of this.sessions) if (s.exp < Date.now()) this.sessions.delete(k); return guvenliYaz(this.dosya, JSON.stringify(Object.assign({}, this.d, { users: Object.fromEntries(this.users), sessions: Object.fromEntries(this.sessions) }), null, 1)); };
    return this.sira = this.sira.then(run, run);
  }
  get varMi() { return this.users.size > 0; }
  get acik() { return this.varMi && this.d.enabled; }
  tokenUyar(t) { return !!t && t.length < 200 && ayni(t, this.d.token); }
  async hash(pw, salt) {
    if (this.hashte >= 12) throw new Hata(429, 'Çok fazla giriş denemesi var. Biraz sonra tekrar deneyin.');
    this.hashte++; try { return (await scrypt(pw, Buffer.from(salt, 'hex'), 32, SP)).toString('hex'); } finally { this.hashte--; }
  }
  async parola(pw) { if (typeof pw !== 'string' || [...pw].length < 8 || pw.length > 200) throw new Hata(400, 'Parola en az 8 karakter olmalı.'); const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: await this.hash(pw, salt) }; }
  async dogru(u, pw) { const h = await this.hash(typeof pw === 'string' && pw.length <= 200 ? pw : '', u ? u.salt : '00'.repeat(16)); return ayni(h, u ? u.hash : '') && !!u && u.active; }

  /* Deneme sınırı: sayaç parola hesaplanmadan ÖNCE artar; aynı anda gönderilen denemeler de sayılır. */
  sinir(ip, ad) {
    const now = Date.now(), l = [['k' + ip + '|' + ad, 5, 15 * 60e3], ['i' + ip, 30, 15 * 60e3], ['u' + ad, 50, 60e3]];
    if (this.dene.size > 5000) for (const [k, x] of this.dene) if (now - x.t > 36e5) this.dene.delete(k);
    for (const [k] of l) { const x = this.dene.get(k); if (x && x.until > now) throw new Hata(429, 'Çok fazla hatalı deneme. ' + Math.ceil((x.until - now) / 1000) + ' saniye sonra tekrar deneyin.'); }
    for (const [k, n, enCok] of l) { let x = this.dene.get(k); if (!x || now - x.t > 36e5) this.dene.set(k, x = { n: 0, until: 0 }); x.n++; x.t = now; if (x.n >= n) x.until = now + Math.min(enCok, 30e3 * 2 ** (x.n - n)); }
    return () => { this.dene.delete(l[0][0]); for (const i of [1, 2]) { const x = this.dene.get(l[i][0]); if (x) x.n = Math.max(0, x.n - 1); } };
  }
  gorunum(u) { return { username: u.username, name: u.name, role: u.role, active: u.active, lastLogin: u.lastLogin || 0 }; }
  oturumAc(u, hatirla) { const t = crypto.randomBytes(32).toString('base64url'), now = Date.now(), sure = hatirla ? 30 * GUN : GUN / 2; this.sessions.set(sha(t), { u: u.username, ts: now, sure, exp: now + sure, names: [u.name] }); return t; }
  /** Geçerli oturum → { user, s, key }. Kullanıldıkça uzar, en çok 30 gün. */
  oturum(t) {
    if (!t || t.length > 200) return null; const key = sha(t), s = this.sessions.get(key), now = Date.now(); if (!s) return null;
    const user = this.users.get(s.u);
    if (s.exp < now || !user || !user.active) { this.sessions.delete(key); return null; }
    const exp = Math.min(now + s.sure, s.ts + 30 * GUN); if (exp - s.exp > 6e5) { s.exp = exp; this.yaz().catch(() => { }); }
    return { user, s, key };
  }
  kapat(ad, haric) { for (const [k, s] of this.sessions) if (s.u === ad && k !== haric) this.sessions.delete(k); }
  async giris(ip, ad, pw, hatirla) {
    ad = String(ad || '').trim().toLowerCase().slice(0, 64); const tamam = this.sinir(ip, ad), u = this.users.get(ad);
    if (!await this.dogru(u, pw)) throw new Hata(401, 'Kullanıcı adı ya da parola yanlış.');
    tamam(); u.lastLogin = Date.now(); const session = this.oturumAc(u, hatirla); await this.yaz(); return { session, user: this.gorunum(u) };
  }
  adDenet(name, haric) { name = String(name || '').trim().replace(/\s+/g, ' '); if (!name || name.length > 60) throw new Hata(400, 'Ad soyad yazın.'); for (const u of this.users.values()) if (u.username !== haric && u.name.toLocaleLowerCase('tr-TR') === name.toLocaleLowerCase('tr-TR')) throw new Hata(409, 'Bu ad başka bir kullanıcıda var. Kayıtlar karışmasın diye farklı yazın.'); return name; }
  async ekle(b) {
    const username = String(b.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{1,31}$/.test(username)) throw new Hata(400, 'Kullanıcı adı 2–32 karakter olmalı; yalnızca İngilizce küçük harf, rakam, nokta ve tire.');
    if (this.users.has(username)) throw new Hata(409, 'Bu kullanıcı adı zaten var.');
    if (!ROLLER.includes(b.role)) throw new Hata(400, 'Rol geçersiz.');
    const name = this.adDenet(b.name), h = await this.parola(b.password);
    if (this.users.has(username)) throw new Hata(409, 'Bu kullanıcı adı zaten var.');
    const u = Object.assign({ username, name, role: b.role, active: true, lastLogin: 0, created: Date.now() }, h); this.users.set(username, u); return u;
  }
  async kur(b) { if (this.varMi) throw new Hata(403, 'Yönetici hesabı zaten var.'); const u = await this.ekle(Object.assign({}, b, { role: 'yonetici' })); if (this.users.size > 1) { this.users.delete(u.username); throw new Hata(403, 'Yönetici hesabı zaten var.'); } this.d.enabled = true; u.lastLogin = Date.now(); const session = this.oturumAc(u, true); await this.yaz(); return { session, user: this.gorunum(u) }; }
  async guncelle(ad, b, o) {
    const u = this.users.get(ad); if (!u) throw new Hata(404, 'Kullanıcı bulunamadı.');
    const name = b.name != null ? this.adDenet(b.name, ad) : u.name, role = b.role != null ? b.role : u.role, active = b.active != null ? !!b.active : u.active;
    if (!ROLLER.includes(role)) throw new Hata(400, 'Rol geçersiz.');
    const h = b.password ? await this.parola(b.password) : {};
    if (u.role === 'yonetici' && u.active && (role !== 'yonetici' || !active) && ![...this.users.values()].some(x => x !== u && x.role === 'yonetici' && x.active)) throw new Hata(409, 'En az bir etkin yönetici kalmalı.');
    if (role !== u.role || !active) this.kapat(ad); else if (b.password) this.kapat(ad, o && o.user === u ? o.key : '');
    if (name !== u.name) for (const s of this.sessions.values()) if (s.u === ad) s.names = [name, ...s.names].slice(0, 5);   // açık ekran eski adla kayıt gönderebilir
    Object.assign(u, { name, role, active }, h); await this.yaz(); return this.gorunum(u);
  }
  async parolaDegistir(ip, o, b) { const tamam = this.sinir(ip, o.user.username); if (!await this.dogru(o.user, b.current)) throw new Hata(403, 'Mevcut parola yanlış.'); Object.assign(o.user, await this.parola(b.new)); tamam(); this.kapat(o.user.username, o.key); await this.yaz(); }
}
module.exports = { Hesap, Hata, sha };
