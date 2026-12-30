// Kendi Excel/CSV modülümüz: yazdığını geri okur, dış araçların dosyalarını okur, bozuk dosyada durur
'use strict';
const { test, assert } = require('./yardimci/dukkan.js'), E = require('../www/js/excel.js'), zlib = require('zlib'), cp = require('child_process');
const enc = s => new TextEncoder().encode(s);

test('yazılan dosya aynen geri okunur', () => {
  const r = [['SKU', 'Ürün', 'Fiyat'], ['0012', 'Şık "ğüı" <b>&amp;', 18.375], ['=1+1', ' boşluklu ', -3], [null, 'satır\nsonu', 0]];
  const o = E.read(E.write(r, 'A/B:C', [10, 20, 8]));
  assert.deepEqual(o.map(x => Array.from(x, v => v == null ? null : v)), r); assert.strictEqual(typeof o[1][0], 'string');
});
test('sıkıştırma açma, zlib ile aynı sonucu verir', () => {
  const src = Buffer.alloc(300000); for (let i = 0; i < src.length; i++) src[i] = i % 7 ? (i * i >> 5) & 63 : 65;
  for (const level of [0, 1, 6, 9]) for (const n of [0, 1, 500, src.length]) { const s = src.subarray(0, n); assert.ok(Buffer.from(E.inflate(zlib.deflateRawSync(s, { level }), n)).equals(s), level + '/' + n); }
  const f = zlib.deflateRawSync(Buffer.from('aaaaabbbbbaaaaa'), { strategy: zlib.constants.Z_FIXED }); assert.strictEqual(Buffer.from(E.inflate(f, 15)).toString(), 'aaaaabbbbbaaaaa');
});
test('CSV: ayraç, tırnak, satır sonu ve Türkçe kodlama', () => {
  assert.deepEqual(E.read(enc('a;b\r\n"x;""y""";2,5\r\n')), [['a', 'b'], ['x;"y"', '2,5']]);
  assert.deepEqual(E.read(enc('a,b\n1,"iki\nsatır"')), [['a', 'b'], ['1', 'iki\nsatır']]);
  assert.deepEqual(E.read(Uint8Array.from([0xDE, 0xFD, 0x6B, 9, 0x31])), [['Şık', '1']]);
  assert.deepEqual(E.read(enc('sep=;\na,b;c\n')), [['a,b', 'c']]);
});
test('başlıklar: yinelenen, boş ve tehlikeli adlar', () => {
  const r = E.toRows([['A', 'A', '', '__proto__'], ['', '', '', ''], [1, 2, 3, 4]]);
  assert.strictEqual(r.length, 1); assert.deepEqual(Object.keys(r[0]), ['A', 'A_1', '__EMPTY', '__proto__']); assert.strictEqual({}.polluted, undefined); assert.strictEqual(Object.getPrototypeOf(r[0]), null);
});
test('bozuk, eski ve şişirilmiş dosyalar anlaşılır hata verir', () => {
  const ok = E.write([['a'], ['b']], 'S');
  assert.throws(() => E.read(ok.subarray(0, 80)), /bozuk/); assert.throws(() => E.read(Uint8Array.from([0xD0, 0xCF, 1])), /xls/); assert.throws(() => E.read(enc('<html>')), /web sayfası/);
  assert.throws(() => E.inflate(zlib.deflateRawSync(Buffer.from('abc')), 9e8), /büyük/); assert.throws(() => E.inflate(Uint8Array.from([7]), 5), /bozuk/);
  for (let i = 0; i < 400; i++) { const x = Uint8Array.from(ok); x[(i * 37) % x.length] ^= 1 + i % 255; try { E.read(x); } catch (e) { assert.ok(e instanceof Error); } }
});
const py = cp.spawnSync('python3', ['-c', 'import openpyxl']);
test('openpyxl ile karşılıklı okuma', { skip: py.status !== 0 && 'openpyxl yok' }, () => {
  const run = (c, i) => { const r = cp.spawnSync('python3', ['-c', c], { input: i, maxBuffer: 1e8 }); assert.strictEqual(r.status, 0, String(r.stderr)); return r.stdout; };
  const b = run("import openpyxl,io,sys,datetime\nw=openpyxl.Workbook();s=w.active;s.append(['SKU','Ürün','KDV','Not']);s.append(['0012','Şık',0.2,None]);s['C2'].number_format='0%';s['F3']='uzak';s['A5']=True;w.create_sheet('İki');b=io.BytesIO();w.save(b);sys.stdout.buffer.write(b.getvalue())");
  const o = E.read(new Uint8Array(b)); assert.strictEqual(o[1][0], '0012'); assert.strictEqual(o[1][1], 'Şık'); assert.strictEqual(o[1][2], 0.2); assert.strictEqual(o[2][5], 'uzak'); assert.strictEqual(o[4][0], 'evet');
  const t = run("import openpyxl,io,sys,json\nw=openpyxl.load_workbook(io.BytesIO(sys.stdin.buffer.read()));s=w.active;print(json.dumps([s.title,[[c.value for c in r] for r in s.iter_rows()],s['A2'].data_type]))", Buffer.from(E.write([['Ad', 'Say'], ['=1+1', 2.5]], 'Rapor', [12, 5])));
  assert.deepEqual(JSON.parse(t), ['Rapor', [['Ad', 'Say'], ['=1+1', 2.5]], 's']);
});
