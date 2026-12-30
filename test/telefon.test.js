// SSTelefon: köprü sahte bir ShizuNative ile sınanır (tarayıcısız kısım)
'use strict';
const assert = require('assert'), path = require('path'), F = path.join(__dirname, '../www/js/telefon.js');
(async () => {
  const T = () => globalThis.SSTelefon;
  require(F);
  assert.strictEqual(T().native, false);
  assert.strictEqual(T().setReminders([{ id: 1, ts: 5, title: 'a' }]), false);
  assert.strictEqual(T().notifyState(), 'unknown');
  assert.strictEqual(await T().askNotify(), 'unknown');
  assert.strictEqual(await T().startVoice(), '');

  const files = {}, sent = {}; let no = 0, full = false, wait = false;
  globalThis.ShizuNative = {
    version: () => '1', beginFile: (n, m) => { const id = 'd' + (++no); files[id] = { n, m, p: [] }; return id; },
    appendFile: (id, b) => { if (full) return false; files[id].p.push(b); return true; },
    endFile: (id, mode) => { files[id].mode = mode; if (wait) { setTimeout(() => ShizuFile(id, '{"ok":true,"path":"sonra"}'), 5); return '{"ok":false,"wait":true}'; } return JSON.stringify({ ok: true, path: 'İndirilenler/StokShizu/' + files[id].n }); },
    setReminders: j => { sent.r = JSON.parse(j); }, notifyState: () => 'denied', askNotify: () => setTimeout(() => ShizuNotify('granted'), 5),
    startVoice: l => { sent.l = l; setTimeout(() => ShizuVoice('iki saat sat'), 5); }
  };
  assert.strictEqual(T().native, true);
  // Parça sınırını aşan dosya bayt bayt aynı kalır
  const u = new Uint8Array(1000003); for (let i = 0; i < u.length; i++) u[i] = (i * 31 + (i >> 8)) & 255;
  let r = await T().saveBlob('a/b:c.bin', new Blob([u], { type: 'x/y' }));
  assert.ok(r.ok); const f = files.d1;
  assert.strictEqual(f.n, 'a-b-c.bin'); assert.strictEqual(f.m, 'x/y'); assert.ok(f.p.length > 1);
  assert.ok(Buffer.concat(f.p.map(b => Buffer.from(b, 'base64'))).equals(Buffer.from(u)), 'dosya bozuldu');
  assert.ok(Buffer.from(f.p.join(''), 'base64').equals(Buffer.from(u)));
  assert.ok((await T().shareBlob('bos.txt', new Blob([]))).ok); assert.strictEqual(files.d2.mode, 'share');
  full = true; r = await T().saveBlob('x', new Blob(['a'])); assert.strictEqual(r.ok, false); assert.ok(r.error); full = false;
  wait = true; r = await T().saveBlob('x', new Blob(['a'])); assert.deepStrictEqual([r.ok, r.path], [true, 'sonra']); wait = false;
  T().setReminders([{ id: 7, ts: 1e12 + .4, title: 'Taksit', tab: 'cari' }, { id: 8, ts: 0, title: 'x' }, { id: 9, ts: 1e12, title: 'y', tab: '<b>' }]);
  assert.deepStrictEqual(sent.r, [{ id: '7', ts: 1e12, title: 'Taksit', body: '', tab: 'cari' }, { id: '9', ts: 1e12, title: 'y', body: '', tab: 'home' }]);
  assert.strictEqual(await T().askNotify(), 'granted');
  assert.strictEqual(await T().startVoice(), 'iki saat sat'); assert.strictEqual(sent.l, 'tr-TR');
  console.log('tamam');
})().catch(e => { console.error(e); process.exit(1); });
