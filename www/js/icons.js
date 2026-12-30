/* StokShizu — ikonlar (yalnızca görünüm). Çizimler icon-pack.js'tedir (SSPh): Phosphor Icons duotone (MIT) ve
 * aynı ızgarada çizilmiş StokShizu ikonları. Burada hangi işin hangi ikonu kullandığı ve kategori eşlemesi durur.
 * svg(ad, sınıf) → <svg class="ph …" viewBox="0 0 256 256">; soluk katmanın (.pd) ve çizginin rengini CSS verir. */
(function (root) {
  'use strict';
  const P = () => root.SSPh || {};
  function svg(name, cls) {
    const body = P()[name] || P().package || '';
    return '<svg class="ph' + (cls ? ' ' + cls : '') + '" viewBox="0 0 256 256" aria-hidden="true">' + body + '</svg>';
  }
  /** Gezinme sekmeleri */
  const NAV = { home: 'gauge', stock: 'package', tx: 'arrows-left-right', cari: 'address-book', report: 'chart-line-up', set: 'gear-six' };
  /** Üst çubuk düğmeleri */
  const HDR = { srch: 'magnifying-glass', ai: 'sparkle', scan: 'barcode', bell: 'bell-simple' };
  /** Görünüm düğmesi */
  const THEME = { dark: 'moon-stars', light: 'sun', auto: 'circle-half' };
  /** Kategori anahtarı → ikon */
  const CAT = {
    watch: 'watch', smartwatch: 'smartwatch', clock: 'clock', strap: 'strap', chip: 'cpu', headphones: 'headphones', phone: 'device-mobile',
    battery: 'battery-charging', cable: 'plug', bag: 'handbag', wallet: 'wallet', backpack: 'backpack', gem: 'diamond', ring: 'ring',
    necklace: 'necklace', bracelet: 'bracelet', glasses: 'eyeglasses', shirt: 't-shirt', shoe: 'sneaker', cup: 'coffee', thermos: 'thermos',
    drop: 'drop', perfume: 'spray-bottle', book: 'book', pencil: 'pencil', box: 'package',
    pants: 'pants', dress: 'dress', basket: 'basket', bottle: 'bottle', fruit: 'fruit', bread: 'bread', clean: 'spray-bottle', lipstick: 'lipstick',
    hammer: 'hammer', tool: 'wrench', bolt: 'bolt', paint: 'paint', bulb: 'bulb', ruler: 'ruler', laptop: 'laptop', toy: 'toy'
  };
  /** Ürünün kategorisi + model adından ikon anahtarı. Özel olanlar önce (akıllı saat → saat; kolye → aksesuar); hiçbiri uymazsa kutu.
   *  Türkçe ünsüz yumuşaması da tutulur: gözlük/gözlüğü, kulaklık/kulaklığı, yüzük/yüzüğü. */
  const CAT_RULES = [
    [/akıllı saat|akilli saat|akıllı bileklik|akilli bileklik|smart ?watch/, 'smartwatch'],
    [/duvar saat|masa saat|çalar saat|calar saat|guguk/, 'clock'],
    [/kordon|kayış|kayis|strap/, 'strap'],
    [/saat|watch|kronograf|kronometre/, 'watch'],
    [/kulakl[ıi][kğg]|earbud|headphone|airpods/, 'headphones'],
    [/telefon|phone|tablet/, 'phone'],
    [/powerbank|şarj|sarj|batarya|\bpil\b/, 'battery'],
    [/kablo(?!suz)|adaptör|adaptor|\busb\b/, 'cable'],
    [/bilgisayar|dizüstü|laptop/, 'laptop'],
    [/elektron|klavye|mouse|hoparlör|hoparlor/, 'chip'],
    [/sırt çanta|sirt canta|sırt|sirt|backpack/, 'backpack'],
    [/cüzdan|cuzdan|kartlık|kartlik/, 'wallet'],
    [/çanta|canta|valiz/, 'bag'],
    [/kolye/, 'necklace'],
    [/yüzü[kğ]|yuzu[kg]/, 'ring'],
    [/bilekli[kğ]|bilezi[kğ]/, 'bracelet'],
    [/gözlü[kğ]|gozlu[kg]/, 'glasses'],
    [/aksesuar|takı|taki|küpe|kupe/, 'gem'],
    [/ayakkabı|ayakkabi|sneaker|\bbot\b|terlik/, 'shoe'],
    [/pantolon|eşofman|şalvar|tayt/, 'pants'],
    [/elbise|(^|[\s/])etek/, 'dress'],
    [/giyim|tekstil|tişört|tisort|gömlek|gomlek|mont|ceket|kazak/, 'shirt'],
    [/termos/, 'thermos'],
    [/parfüm|parfum/, 'perfume'],
    [/makyaj|(^|\s)ruj|rimel|(^|\s)oje/, 'lipstick'],
    [/temizlik|deterjan/, 'clean'],
    [/kozmetik|bakım|bakim|krem/, 'drop'],
    [/kitap|defter|ajanda/, 'book'],
    [/cetvel|(^|\s)ölçüm|şerit metre/, 'ruler'],
    [/oyuncak|peluş/, 'toy'],
    [/kalem|kırtasiye|kirtasiye/, 'pencil'],
    [/elektrikli alet|matkap/, 'tool'],
    [/el alet|çekiç|tornavida|pense/, 'hammer'],
    [/(^|\s)vida|cıvata|somun|(^|\s)dübel/, 'bolt'],
    [/aydınlatma|ampul|lamba/, 'bulb'],
    [/(^|\s)boya(?!ma)/, 'paint'],
    [/meyve|sebze|manav/, 'fruit'],
    [/(^|\s)fırın|ekmek|pasta(?=$|\s)/, 'bread'],
    [/içecek|gazoz|ayran|(^|\s)süt(?=$|\s)/, 'bottle'],
    [/mutfak|bardak|kupa|fincan|(^|[\s/&,])ev($|[\s/&,])/, 'cup'],
    [/gıda|bakliyat|atıştırmalık|(^|\s)market/, 'basket']
  ];
  function catKey(cat, model) {
    const t = ((cat || '') + ' ' + (model || '')).toLocaleLowerCase('tr-TR');
    for (const [re, k] of CAT_RULES) if (re.test(t)) return k;
    return 'box';
  }
  /** Statik HTML'deki <i data-ph="ad"> yer tutucularını ikonla değiştirir. */
  function fill(rootEl) { (rootEl || document).querySelectorAll('[data-ph]').forEach(el => { el.outerHTML = svg(el.getAttribute('data-ph'), el.getAttribute('data-phc') || ''); }); }
  root.SSIcons = { svg, fill, NAV, HDR, THEME, CAT, catKey };
})(typeof self !== 'undefined' ? self : this);

