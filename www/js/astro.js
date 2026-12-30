/* StokShizu — gökbilim hesapları (saf fonksiyonlar, DOM yok; Node testleri de kullanır).
 * Yöntem: Meeus "Astronomical Algorithms" düşük doğruluklu formülleri. Doğruluk: Güneş ~0,01°,
 * Ay ~1° (evre zamanı birkaç saat içinde), gün doğumu/batımı ~2 dk. Arayüzün gökyüzü ve vitrin için yeterli.
 * Açılar derece; zaman Unix ms (UTC). Azimut kuzeyden doğuya ölçülür. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSAstro = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;
  const norm = a => ((a % 360) + 360) % 360;
  const sin = a => Math.sin(a * RAD), cos = a => Math.cos(a * RAD);

  /** Jülyen günü. */
  const jd = ts => ts / 864e5 + 2440587.5;
  /** Greenwich ortalama yıldız zamanı (derece). */
  function gmst(ts) {
    const d = jd(ts) - 2451545, T = d / 36525;
    return norm(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000);
  }
  /** Yerel yıldız zamanı (derece); lon doğu pozitif. */
  const lst = (ts, lon) => norm(gmst(ts) + lon);
  /** Ekliptiğin eğikliği (derece). */
  const obliq = ts => 23.439291 - 0.0130042 * (jd(ts) - 2451545) / 36525;

  /** Ekliptik (λ, β) → ekvatoral (ra, dec). */
  function eclToEq(lam, bet, ts) {
    const e = obliq(ts);
    const ra = Math.atan2(sin(lam) * cos(e) - Math.tan(bet * RAD) * sin(e), cos(lam)) * DEG;
    const dec = Math.asin(sin(bet) * cos(e) + cos(bet) * sin(e) * sin(lam)) * DEG;
    return { ra: norm(ra), dec };
  }
  /** Ekvatoral → yatay (alt, az) bir gözlemci için. */
  function altAz(ra, dec, lat, lstDeg) {
    const H = lstDeg - ra;
    const alt = Math.asin(sin(dec) * sin(lat) + cos(dec) * cos(lat) * cos(H)) * DEG;
    const az = norm(Math.atan2(-cos(dec) * sin(H), sin(dec) * cos(lat) - cos(dec) * sin(lat) * cos(H)) * DEG);
    return { alt, az };
  }

  /** Güneşin konumu: görünür ekliptik boylamı ve ekvatoral koordinatları. */
  function sun(ts) {
    const d = jd(ts) - 2451545;
    const g = norm(357.529 + 0.98560028 * d), q = norm(280.459 + 0.98564736 * d);
    const lam = norm(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
    return Object.assign({ lam }, eclToEq(lam, 0, ts));
  }
  /** Ayın konumu (ana pertürbasyon terimleriyle). */
  function moon(ts) {
    const d = jd(ts) - 2451545;
    const L = norm(218.316 + 13.176396 * d), M = norm(134.963 + 13.064993 * d), F = norm(93.272 + 13.229350 * d);
    const Ms = norm(357.529 + 0.98560028 * d), D = norm(297.850 + 12.190749 * d);
    const lam = norm(L + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M) - 0.186 * sin(Ms) - 0.114 * sin(2 * F));
    const bet = 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * D - F);
    return Object.assign({ lam, bet }, eclToEq(lam, bet, ts));
  }

  const PHASES = ['Yeni Ay', 'Büyüyen hilal', 'İlk dördün', 'Büyüyen şişkin ay', 'Dolunay', 'Küçülen şişkin ay', 'Son dördün', 'Küçülen hilal'];
  /** Ay evresi: angle 0 = yeni ay, 180 = dolunay; illum 0…1 aydınlanan kısım; age gün; waxing büyüyor mu. */
  function moonPhase(ts) {
    const a = norm(moon(ts).lam - sun(ts).lam);
    const illum = (1 - cos(a)) / 2;
    const idx = Math.floor(norm(a + 22.5) / 45) % 8;
    return { angle: a, illum, age: a / 360 * 29.530588853, waxing: a < 180, name: PHASES[idx], index: idx };
  }

  /** Güneşin yüksekliği ve gökyüzü durumu: gündüz, sivil / denizci / astronomik alacakaranlık, gece. */
  function sky(ts, lat, lon) {
    const s = sun(ts), h = altAz(s.ra, s.dec, lat, lst(ts, lon)).alt;
    const state = h > -0.833 ? 'gunduz' : h > -6 ? 'sivil' : h > -12 ? 'denizci' : h > -18 ? 'astronomik' : 'gece';
    return { sunAlt: h, state };
  }

  /** Bir günün (yerel tarihin, tzMin = UTC'den dakika farkı) gün doğumu ve batımı (Unix ms) — 2 dk adımla arayıp aradeğerler. */
  function sunTimes(ts, lat, lon, tzMin) {
    const off = (tzMin == null ? -new Date(ts).getTimezoneOffset() : tzMin) * 6e4;
    const day0 = Math.floor((ts + off) / 864e5) * 864e5 - off;
    const h = t => { const s = sun(t); return altAz(s.ra, s.dec, lat, lst(t, lon)).alt + 0.833; };
    let rise = null, set = null, prev = h(day0);
    for (let t = day0 + 12e4; t <= day0 + 864e5; t += 12e4) {
      const cur = h(t);
      if (prev < 0 && cur >= 0 && rise == null) rise = t - 12e4 + 12e4 * (-prev / (cur - prev));
      if (prev >= 0 && cur < 0 && set == null) set = t - 12e4 + 12e4 * (prev / (prev - cur));
      prev = cur;
    }
    return { rise: rise && Math.round(rise), set: set && Math.round(set) };
  }

  /** Türkiye'nin büyük şehirleri (vitrin ve gökyüzü konumu için). */
  const CITIES = {
    'İstanbul': [41.0082, 28.9784], 'Ankara': [39.9334, 32.8597], 'İzmir': [38.4237, 27.1428], 'Bursa': [40.1885, 29.0610],
    'Antalya': [36.8969, 30.7133], 'Adana': [37.0000, 35.3213], 'Konya': [37.8746, 32.4932], 'Gaziantep': [37.0662, 37.3833],
    'Kayseri': [38.7312, 35.4787], 'Eskişehir': [39.7767, 30.5206], 'Samsun': [41.2928, 36.3313], 'Trabzon': [41.0015, 39.7178],
    'Diyarbakır': [37.9144, 40.2306], 'Erzurum': [39.9043, 41.2679], 'Van': [38.5012, 43.3730], 'Mersin': [36.8121, 34.6415],
    'Kocaeli': [40.8533, 29.8815], 'Denizli': [37.7765, 29.0864], 'Muğla': [37.2153, 28.3636], 'Edirne': [41.6771, 26.5557]
  };

  return { RAD, DEG, norm, jd, gmst, lst, obliq, eclToEq, altAz, sun, moon, moonPhase, sky, sunTimes, PHASES, CITIES };
});

