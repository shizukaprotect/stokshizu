/* StokShizu — hafif çalışma: hiçbir çizim ya da animasyon kısılmadan işlemci ve pil korunur.
 *  1) Ekranda görünmeyen bölümlerin sonsuz animasyonları bekletilir (dişliler, nabızlar, yıldızlar);
 *     bölüm ekrana girdiği anda kaldığı yerden sürer — göz hiçbir zaman duran bir animasyon görmez.
 *  2) Sekme / uygulama arka plandayken tuval döngüleri çizim yapmaz (tarayıcı CSS'i zaten bekletir).
 * Görünen animasyonların ucuzlatılması çizim tarafında yapılır: dönen ve kayan parçalar kendi katmanlarında
 * (ekran kartı) döner, ana iş parçacığını yormaz (js/cizim.js katmanlı çizimler, css/hafif.css). */
(function () {
  'use strict';
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
    es.forEach(e => e.target.classList.toggle('k-off', !e.isIntersecting));
  }, { rootMargin: '160px 0px' }) : null;
  const seen = new WeakSet();
  function watch(root) {
    if (!io) return;
    (root || document).querySelectorAll('#main [data-sec],#main .card,#main .kmt').forEach(el => {
      if (seen.has(el)) return; seen.add(el); io.observe(el);
    });
  }
  function boot() {
    watch(document);
    const main = document.getElementById('main');
    let q = 0;
    if (main) new MutationObserver(() => { if (!q) q = requestAnimationFrame(() => { q = 0; watch(main); }); }).observe(main, { childList: true, subtree: true });
  }
  window.SSHafif = { wake() { } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

