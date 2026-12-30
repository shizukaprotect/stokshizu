/* StokShizu — ek ürün ikonları: icon-pack.js ile aynı 256 birimlik ızgara, 16 birim çizgi ve soluk katman (.pd).
 * StokShizu için çizildi. icon-pack.js üretilen bir dosya olduğu için ekler burada durur. */
(function (root) {
  'use strict';
  const A = ' fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"';
  const p = d => '<path d="' + d + '"' + A + '/>', two = d => '<path class="pd" d="' + d + '"/>' + p(d), dot = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="10"/>';
  Object.assign(root.SSPh || (root.SSPh = {}), {
    pants: two('M72 32h112l16 192h-48l-24-120-24 120H56z') + p('M68 72h120'),
    dress: two('M96 28v28l-8 48-40 116h160L168 104l-8-48V28') + p('M96 56q32 28 64 0M88 104h80'),
    basket: two('M32 104h192l-20 112H52z') + p('M72 104l40-68M184 104l-40-68M104 136v48M152 136v48'),
    bottle: two('M104 72c0 24-24 28-24 60v76a16 16 0 0 0 16 16h64a16 16 0 0 0 16-16v-76c0-32-24-36-24-60z') + p('M104 72V32h48v40M80 144h96M80 188h96'),
    fruit: two('M128 88c-20-16-76-16-76 44 0 48 32 92 56 92 10 0 12-6 20-6s10 6 20 6c24 0 56-44 56-92 0-60-56-60-76-44z') + p('M128 88c0-24 8-44 32-56'),
    bread: two('M64 48h128a36 36 0 0 1 12 70v78a12 12 0 0 1-12 12H64a12 12 0 0 1-12-12v-78a36 36 0 0 1 12-70z') + p('M104 88l-16 32M152 88l-16 32'),
    lipstick: two('M80 128h96v88a8 8 0 0 1-8 8H88a8 8 0 0 1-8-8z') + p('M100 128V64l56-32v96M80 168h96'),
    hammer: two('M56 40h96c28 0 48 16 56 40h-56v24H56z') + p('M92 104v112a12 12 0 0 0 24 0V104'),
    wrench: two('M208 72l-36 36-24-24 36-36c-32-14-72 8-72 48 0 8 1 14 4 20l-72 68a20 20 0 0 0 28 28l68-72c40 14 84-22 68-68z'),
    bolt: two('M80 32h96l20 32-20 32H80L60 64z') + p('M100 96v112l28 20 28-20V96M100 132l56 20M100 168l56 20'),
    paint: two('M40 40h152v56H40z') + p('M192 68h28v52h-92v32') + two('M112 152h32v72h-32z'),
    bulb: two('M128 28a72 72 0 0 0-44 129c9 8 12 15 12 27h64c0-12 3-19 12-27a72 72 0 0 0-44-129z') + p('M104 224h48'),
    ruler: two('M24 88h208v80H24z') + p('M64 88v36M104 88v24M144 88v36M184 88v24'),
    laptop: two('M52 56h152v112H52z') + p('M24 200h208M108 88h40'),
    toy: two('M92 96a48 48 0 0 1 72 0 56 56 0 1 1-72 0z') + '<circle cx="76" cy="60" r="24"' + A + '/><circle cx="180" cy="60" r="24"' + A + '/>' + dot(108, 124) + dot(148, 124) + p('M112 160q16 14 32 0')
  });
})(typeof self !== 'undefined' ? self : this);
