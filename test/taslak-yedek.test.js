// Bekletilen yarım fişler geri gelir (A08-2); yedek ancak dosya yazılınca "alındı" sayılır. app.js'teki gerçek işlevler.
'use strict';
const A = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../www/js/app.js'), 'utf8'), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); A.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const st = {}, localStorage = { getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const app = () => new Function('localStorage', 'S', 'D', 'DOC_KINDS', 'ui', 'toast', 'WH', 'todayStr', 'setTimeout', 'let ready=true,doc=null,drafts={};' + cut('function docDay()', "\n/* Yarım") + '\n' + cut("const DRAFT='", 'setInterval(draftSave') + cut('function newDoc(', '\nfunction defPrice') + '\nreturn {newDoc,draftSave,draftLoad,get doc(){return doc},get drafts(){return drafts}}')(
  localStorage, { hub: {} }, { items: { A: {}, B: {} } }, { sale: { l: 'Satış' }, rcpt: { l: 'Mal kabul' }, sret: {}, po: {} }, {}, () => { }, () => 'MRK', () => '2026-12-30', () => { });
let a = app(); a.newDoc('sale').lines.push({ sku: 'A', q: 2, price: 5 }, { sku: 'X', q: 1 }); a.newDoc('rcpt').lines.push({ sku: 'B', q: 1 }); a.draftSave();
let b = app(); b.draftLoad(); A.strictEqual(b.doc.kind, 'rcpt'); A.ok(!('parked' in b.doc)); A.deepStrictEqual(b.newDoc('sale').lines, [{ sku: 'A', q: 2, price: 5 }], 'silinmiş ürünün satırı ayıklanır');
b = app(); st['hmstock-taslak'] = JSON.stringify({ kind: 'sale', lines: [{ sku: 'A', q: 1 }] }); b.draftLoad(); A.strictEqual(b.doc.lines.length, 1, 'eski biçim okunur');
b.doc.lines = []; b.draftSave(); b.draftLoad(); 
(async () => {
  let mark = [], res; const run = new Function('saveBlob', 'markBackup', 'stampName', 'S', 'D', 'Blob', 'toastAct', 'toast', 'setTimeout', 'SSSifre', cut('async function saveBackup(', 'async function fullExport()') + cut('async function fullExport()', '/** Yedeği denetler') + 'return fullExport')(async () => { A.strictEqual(mark.length, 0, 'yazım bitmeden işaretlenmez'); return res; }, h => mark.push(h), () => 'x', { pack: () => '{}' }, {}, Blob, (m, l, f) => { A.strictEqual(mark.length, 0); f(); }, () => { }, f => f(), { oku: async () => null });
  res = { ok: false }; await run(); A.deepStrictEqual(mark, []); res = { ok: true }; await run(); A.strictEqual(mark.length, 1); mark = []; res = { ok: null }; await run(); A.strictEqual(mark.length, 1, 'sonucu bilinmeyen indirmede onayla');
  console.log('tamam');
})();
