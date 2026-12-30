/* StokShizu — hareket katmanı (yalnızca görünüm).
 * Uygulama koduna bağlı değildir; ekrandaki değişiklikleri izler ve şunları ekler:
 *  1) Panel ve rapor rakamları eski değerden yeni değere sayarak gelir.
 *     Animasyon bitince yazı, uygulamanın yazdığı metnin birebir aynısı olur.
 *  2) Başarılı işlem bildiriminde onay işareti çizilir.
 *  3) Giriş animasyonları için her öğeye sıra numarası (--i) verilir; gecikmeyi design.css hesaplar.
 *  4) Kartlarda imleci izleyen yumuşak ışık (.spot, --mx/--my).
 *  5) Düğmelere basınca dokunulan yerden yayılan dalga.
 * Windows'ta "animasyonları göster" kapalıysa sayma, ışık ve dalga devre dışıdır. */
(function () {
  'use strict';
  const reduce = () => document.documentElement.classList.contains('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const SEL = '.kpi .v, .hero .kv2 b, .trend-h .v, .tile .v, .hero2 .big';
  const last = new Map();                       // etiket -> son gösterilen sayı
  const NUM = /-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?/g;
  const parse = t => Number(t.replace(/\./g, '').replace(',', '.'));
  const ease = t => 1 - Math.pow(1 - t, 3);

  function keyOf(el) {
    const box = el.closest('.kpi, .tile, .hero2 .hi, .hero .kv2 > div, .trendcard > .trend-h > div') || el.parentElement;
    const lab = box && box.querySelector('.l, small');
    return (document.querySelector('.nav [aria-current="page"]') || {}).textContent + '|' + (lab ? lab.textContent : '');
  }
  function animate(el) {
    if (el.dataset.mv) return;
    el.dataset.mv = '1';
    const text = el.textContent, m = text.match(NUM);
    if (!m || m.length !== 1) return;              // "2 / 1 / 1" gibi çok sayılı metinlere dokunma
    const raw = m[0], to = parse(raw);
    if (!isFinite(to)) return;
    const k = keyOf(el), from = last.has(k) ? last.get(k) : 0;
    last.set(k, to);
    if (from === to || reduce()) return;
    const dec = (raw.split(',')[1] || '').length;
    const fmt = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const t0 = performance.now(), dur = Math.min(900, 380 + Math.log10(Math.abs(to - from) + 1) * 120);
    // yalnızca ilk metin düğümünü değiştir; alt öğeler (ör. küçük grafik) yerinde kalsın
    const node = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.includes(raw));
    if (!node) return;
    const nPre = node.textContent.slice(0, node.textContent.indexOf(raw)), nPost = node.textContent.slice(node.textContent.indexOf(raw) + raw.length);
    function step(now) {
      if (!node.isConnected) return;
      const p = Math.min(1, (now - t0) / dur), v = from + (to - from) * ease(p);
      node.textContent = p < 1 ? nPre + fmt.format(v) + nPost : nPre + raw + nPost;
      if (p < 1) requestAnimationFrame(step);
    }
    node.textContent = nPre + fmt.format(from) + nPost;   // ilk kare: yeni değer bir an bile görünmesin
    requestAnimationFrame(step);
  }
  function scan(root) { (root.querySelectorAll ? root.querySelectorAll(SEL) : []).forEach(animate); }

  /* Sıra numaraları: aynı kaptaki kardeşler 0, 1, 2… (en fazla 14; sonrası aynı anda gelir). */
  const ORDER = ['#main > *', '#main > .list > *', '.hero svg line', '.trendcard svg rect'];
  function order() {
    for (const sel of ORDER) {
      const seen = new Map();
      document.querySelectorAll(sel).forEach(el => {
        const p = el.parentNode, i = seen.get(p) || 0;
        seen.set(p, i + 1);
        el.style.setProperty('--i', Math.min(i, sel.includes('line') ? 60 : 14));
      });
    }
  }

  /* İmleci izleyen ışık: yalnızca fare/kalem ile ve hareket azaltma kapalıyken. */
  const SPOT = 'button.row, .tx, .tile, .card.panel, .kpi, .hero2, .trendcard';
  function spot(e) {
    if (e.pointerType === 'touch' || reduce()) return;
    const el = e.target.closest && e.target.closest(SPOT);
    if (!el) return;
    if (!el.classList.contains('spot')) el.classList.add('spot');
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }

  /* Dalga: dokunulan noktadan yayılır; öğenin kendi görünümüne dokunmaz, iş bitince silinir. */
  // Üst çubuk düğmeleri ve menü hariç: bildirim sayısı ve menü çizgisi düğmenin dışına taşar, dalga onları keserdi.
  const RIP = '.btn, .chip, .fab, .seg button, .paysel button';
  function ripple(e) {
    if (reduce() || e.button > 0) return;
    const el = e.target.closest && e.target.closest(RIP);
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    const s = document.createElement('span');
    s.className = 'rip';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('rip-host');
    el.appendChild(s);
    s.addEventListener('animationend', () => s.remove());
  }

  /* Giriş animasyonları yalnızca sekme değişince ve açılışta oynar; kasada her barkod okutuşta ekran oynamasın. */
  let enterT = 0;
  function enter(ms) { document.body.classList.add('enter'); clearTimeout(enterT); enterT = setTimeout(() => document.body.classList.remove('enter'), ms || 1500); }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-a="tab"],[data-a="rtab"],[data-a="txmode"],[data-a="gorep"]')) enter(); }, true);

  function boot() {
    enter(2200);
    const main = document.getElementById('main');
    if (main) {
      new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches(SEL)) animate(n); scan(n); } }); })
        .observe(main, { childList: true, subtree: true });
      new MutationObserver(order).observe(main, { childList: true });
      scan(main);
      order();
    }
    document.addEventListener('pointermove', spot, { passive: true });
    document.addEventListener('pointerdown', ripple, { passive: true });
    // Bildirim: başarılı işlemde onay işareti
    const toast = document.getElementById('toast');
    if (toast) {
      const OK = /kaydedildi|eklendi|güncellendi|oluşturuldu|içe aktarıldı|kapatıldı|açıldı|yüklendi|alındı|silindi|iptal edildi|kopyalandı|başarılı/i;
      let busy = false;
      new MutationObserver(() => {
        if (busy) return;
        const good = toast.classList.contains('on') && OK.test(toast.textContent) && !/edilemedi|başarısız|yüklenemedi|kaydedilemedi|okunamadı/i.test(toast.textContent);
        toast.classList.toggle('ok', good);
        if (good && !toast.querySelector('.tk')) {
          busy = true;
          toast.insertAdjacentHTML('afterbegin', '<svg class="tk" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M6 10.4l2.6 2.6L14.2 7.4"/></svg>');
          busy = false;
        }
      }).observe(toast, { childList: true, attributes: true, attributeFilter: ['class'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

