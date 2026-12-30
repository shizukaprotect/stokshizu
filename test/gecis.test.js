// Sayfa geçişi: ağır geçiş yalnız ölçüm iki kez kötü çıkınca hafifler (A13-4)
'use strict';
const A = require('assert'), P = require.resolve('../www/js/gecis.js');
const load = v => { const st = { v }; global.self = { localStorage: { getItem: () => st.v, setItem: (k, x) => { st.v = x; } } }; delete require.cache[P]; return [require(P), st]; };
let [G, st] = load(null); A.ok(!G.lite());
G.note(33); G.note(5); A.ok(!G.lite(), 'tek takılma yetmez'); G.note(33); G.note(33); G.note(6); A.ok(!G.lite()); G.note(6); A.ok(G.lite()); A.ok(+st.v > 0, 'saklanır');
A.ok(load(String(Date.now() - 864e5))[0].lite()); A.ok(!load(String(Date.now() - 8 * 864e5))[0].lite(), 'bir hafta sonra yeniden ölçülür'); A.ok(!load('bozuk')[0].lite());
console.log('tamam');
