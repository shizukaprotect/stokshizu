// Telefonu merkeze bağlama: bağlantı metni, anahtarın yalnızca o adreste kullanılması
'use strict';
const assert = require('assert'), D = {}; let hub = '', reload = 0;
globalThis.window = globalThis; globalThis.location = { reload() { reload++; } };
globalThis.localStorage = { getItem: k => (k in D ? D[k] : null), setItem: (k, v) => { D[k] = String(v); }, removeItem: k => { delete D[k]; } };
globalThis.SSStore = { hub: { get base() { return hub; } }, setSession() { delete D['hmstock-oturum']; } };
let istenen = null; globalThis.SSTelefon = { native: true, hasHub: () => true, setHub: a => { istenen = a; } };
require('../www/js/merkez.js'); const M = globalThis.SSMerkez, T = 'abcdefghijklmnop_-1234', U = 'https://192.168.1.20:8443';
assert.deepStrictEqual(M.parse(' ' + U + '/?t=' + T + ' '), { base: U, t: T }); assert.strictEqual(M.parse('192.168.1.20:8443/?t=' + T).base, U);
for (const x of ['', 'http://192.168.1.20:8480/?t=' + T, 'javascript:alert(1)', 'https://a:b@192.168.1.20', U + '/?t=<x>', '8690101000010 x']) assert.ok(M.parse(x).err, x);
const yaz = u => { const y = { toast() { }, openSheet() { }, scanSheet: f => f(u) }; globalThis.document = { querySelector: () => ({}) }; M.act('mktara', y); };
hub = 'https://eski:1'; D['hmstock-token'] = 'eskianahtar'; yaz(U + '/?t=' + T);
assert.strictEqual(istenen, U); assert.strictEqual(M.token(), 'eskianahtar', 'telefonda onaylanmadan anahtar değişmemeli');
hub = U; assert.strictEqual(M.token(), T); assert.ok(!D['hmstock-token-yeni']); yaz(U + '/?t=' + T + '2'); assert.strictEqual(reload, 1); assert.strictEqual(M.token(), T + '2');
console.log('merkez: tamam');
