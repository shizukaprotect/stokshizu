#!/usr/bin/env node
/* Bu bilgisayar için kendinden imzalı TLS sertifikası üretir (openssl gerekmez).
 * Kullanım: node sunucu/sertifika.js [klasör]   → sertifika.pem, anahtar.pem */
'use strict';
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const tlv = (t, ...p) => { const b = Buffer.concat(p), n = b.length; let l; if (n < 128) l = Buffer.from([n]); else { const h = Buffer.from(n.toString(16).padStart(n > 0xffff ? 6 : n > 0xff ? 4 : 2, '0'), 'hex'); l = Buffer.concat([Buffer.from([0x80 | h.length]), h]); } return Buffer.concat([Buffer.from([t]), l, b]); };
const seq = (...p) => tlv(0x30, ...p), oid = h => tlv(6, Buffer.from(h, 'hex')), bit = b => tlv(3, Buffer.from([0]), b), T = tlv(1, Buffer.from([0xff]));
const tarih = d => tlv(0x17, Buffer.from(d.toISOString().slice(2).replace(/[-:T]|\.\d+/g, '')));
const ek = (o, kritik, v) => seq(oid(o), ...(kritik ? [T] : []), tlv(4, v));
function uret(ipler, adlar) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const alg = seq(oid('2a864886f70d01010b'), tlv(5)), ad = seq(tlv(0x31, seq(oid('550403'), tlv(0x0c, Buffer.from('StokShizu sunucusu')))));
  const sn = crypto.randomBytes(16); sn[0] = (sn[0] & 0x7f) | 1;
  const san = seq(...adlar.map(a => tlv(0x82, Buffer.from(a))), ...ipler.map(i => tlv(0x87, Buffer.from(i.split('.').map(Number)))));
  const now = Date.now(), tbs = seq(tlv(0xa0, tlv(2, Buffer.from([2]))), tlv(2, sn), alg, ad, seq(tarih(new Date(now - 864e5)), tarih(new Date(now + 820 * 864e5))), ad, publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, seq(ek('551d13', true, seq()), ek('551d0f', true, tlv(3, Buffer.from([5, 0xa0]))), ek('551d25', false, seq(oid('2b06010505070301'))), ek('551d11', false, san))));
  const der = seq(tbs, alg, bit(crypto.sign('sha256', tbs, privateKey)));
  return { cert: '-----BEGIN CERTIFICATE-----\n' + der.toString('base64').replace(/.{1,64}/g, '$&\n') + '-----END CERTIFICATE-----\n', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}
module.exports = { uret };
if (require.main === module) {
  const dir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'sunucu-veri')); fs.mkdirSync(dir, { recursive: true });
  const ip = ['127.0.0.1'].concat(Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address));
  const h = os.hostname().toLowerCase(), r = uret(ip, ['localhost'].concat(/^[a-z0-9.-]+$/.test(h) ? [h, h + '.local'] : []));
  fs.writeFileSync(path.join(dir, 'anahtar.pem'), r.key, { mode: 0o600 }); fs.writeFileSync(path.join(dir, 'sertifika.pem'), r.cert);   // .bat sertifikaya bakar: o en son yazılır
  console.log('Sertifika üretildi (820 gün geçerli): ' + dir + '\nAdresler: ' + ip.join(', '));
}
