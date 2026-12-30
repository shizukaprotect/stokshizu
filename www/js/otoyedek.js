/* StokShizu — otomatik yedek (SSOtoYedek). Yalnız telefondaki uygulamada: kullanıcının seçtiği klasöre ya da dosyaya yazar.
 * Uygulama kapalıyken veri değişmez; bu yüzden günün ilk açılışında, önceki günün bütün kayıtlarıyla alınır. Son 14 yedek kalır. */
(function (root) {
  'use strict';
  const KEY = 'stokshizu-otoyedek', T = () => root.SSTelefon; let X = null, suruyor = false;
  const oku = () => { try { return JSON.parse(root.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const yaz = o => { try { root.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } };
  const var_ = () => !!(T() && T().hasFolder());
  /** Bugün alınmamışsa alır. zorla: "Şimdi al" düğmesi. */
  async function calis(zorla) {
    if (suruyor || !var_() || !X.ready() || X.hub()) return null; const f = T().folder(); if (!f.ok) return null;
    const s = oku(), gun = X.todayStr(); if (!zorla && (s.gun === gun || (s.hata && Date.now() - s.ts < 36e5))) return null;
    suruyor = true;
    try {
      const b = await root.SSSifre.yedek(new Blob([X.pack()], { type: 'application/json' })), r = await T().autoBlob('stokshizu-otomatik-' + gun + (root.SSSifre.acikMi() ? '.shizu' : '.json'), b);
      if (!r.ok) throw new Error(r.error || 'yazılamadı');
      yaz({ gun, ts: Date.now(), yer: r.path || f.name || '' }); X.markBackup('Otomatik yedek'); if (zorla) X.toast('Yedek alındı: ' + (r.path || f.name)); return true;
    } catch (e) {
      const m = String(e.message || e); yaz({ gun: s.gun, ts: Date.now(), yer: s.yer, hata: m }); X.toast('Otomatik yedek alınamadı: ' + m + '. Ayarlar → Yedek’ten yeri yeniden seçin.', 8000); return false;
    } finally { suruyor = false; X.renderSet(); }
  }
  function html() {
    if (!var_()) return ''; const f = T().folder(), s = oku(), e = X.esc;
    if (!f.ok) return '<div class="sg-row bk-pass"><span class="sg-i">' + X.phI('folder-open') + '</span><div class="grow"><b>Otomatik yedek kapalı</b><div class="row-s">Bir yer seçin; her gün ilk açılışta oraya yedek alınır.</div><div class="btn-row"><button class="btn primary" data-a="oysec" data-v="klasor">Klasör seç</button><button class="btn" data-a="oysec" data-v="dosya">Google Drive’da dosya seç</button></div></div></div>';
    return '<div class="sg-row bk-pass"><span class="sg-i ' + (s.hata ? 'warn' : 'ok') + '">' + X.phI(s.hata ? 'warning-circle' : 'check-circle') + '</span><div class="grow"><b>Otomatik yedek açık</b><div class="row-s">Yer: <b>' + e(f.name || 'seçili ' + (f.kind === 'dosya' ? 'dosya' : 'klasör')) + '</b>' + (f.kind === 'dosya' ? ' · her gün aynı dosyanın üzerine yazılır' : ' · son 14 yedek kalır') + (s.hata ? '<br>Son deneme olmadı: ' + e(s.hata) : s.gun ? '<br>Son otomatik yedek: ' + e(X.fmtDate(s.gun)) : '') +
      (root.SSSifre.acikMi() ? '' : '<br>Yedek parolasız yazılıyor. Klasör buluta gidiyorsa yukarıdan parola koyun.') + '</div><div class="btn-row"><button class="btn" data-a="oysimdi">Şimdi al</button><button class="btn" data-a="oysec" data-v="' + e(f.kind) + '">Yeri değiştir</button><button class="btn" data-a="oykapat">Kapat</button></div></div></div>';
  }
  function act(a, v) {
    if (a === 'oysec') T().pickFolder(v).then(r => { if (!r.ok) { if (r.error) X.toast(r.error, 6000); return; } X.audit('Otomatik yedek yeri seçildi', '', r.name || ''); X.persist(); yaz({}); calis(true); X.renderSet(); });
    else if (a === 'oysimdi') calis(true); else if (a === 'oykapat') { T().dropFolder(); yaz({}); X.audit('Otomatik yedek kapatıldı', '', ''); X.persist(); X.renderSet(); X.toast('Otomatik yedek kapatıldı. Alınmış yedekler duruyor.'); } else return false;
    return true;
  }
  function init(ctx) { X = ctx; if (!var_()) return; setTimeout(() => calis(), 9000); setInterval(() => calis(), 36e5); root.document.addEventListener('visibilitychange', () => { if (!root.document.hidden) setTimeout(() => calis(), 3000); }); }
  root.SSOtoYedek = { init, html, act, calis };
})(typeof window !== 'undefined' ? window : globalThis);
