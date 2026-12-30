#!/usr/bin/env python3
"""www/js/pdf-yazi-veri.js dosyasını üretir: DM Sans'ın (www/assets/dmsans.woff, değişken yazı tipi) 400 ve 700
kalınlıkta sabit, küçültülmüş TrueType kopyaları. Yalnız yazı tipi değişince çalıştırılır; fontTools ister.
Kullanım: python3 tools/pdf-yazi-uret.py"""
import base64, io, json, os, zlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'www/assets/dmsans.woff')
faces, cmap = [], None
for wght in (400, 700):
    f = TTFont(SRC)
    loc = {a.axisTag: a.defaultValue for a in f['fvar'].axes}
    loc['wght'] = wght
    f = instantiateVariableFont(f, loc)
    o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = []; o.glyph_names = False
    o.drop_tables += ['GDEF', 'GPOS', 'GSUB', 'STAT', 'OS/2', 'name', 'gasp', 'DSIG']
    s = subset.Subsetter(o); s.populate(unicodes=[u for u in f.getBestCmap() if u >= 32]); s.subset(f)
    cm = {u: f.getGlyphID(g) for u, g in sorted(f.getBestCmap().items())}
    assert cmap in (None, cm); cmap = cm
    k = 1000 / f['head'].unitsPerEm; h = f['hhea']; hd = f['head']
    adv = [round(f['hmtx'][g][0] * k) for g in f.getGlyphOrder()]
    f.flavor = None; b = io.BytesIO(); f.save(b); raw = b.getvalue()
    faces.append({'len': len(raw), 'w': adv, 'asc': round(h.ascent * k), 'desc': round(h.descent * k),
                  'box': [round(v * k) for v in (hd.xMin, hd.yMin, hd.xMax, hd.yMax)], 'z': base64.b64encode(zlib.compress(raw, 9)).decode()})
    print(wght, loc, len(raw), 'bayt,', len(adv), 'harf şekli,', len(faces[-1]['z']), 'karakter')
runs = []   # [ilk kod, ilk şekil, adet]
for u, g in cmap.items():
    if runs and u == runs[-1][0] + runs[-1][2] and g == runs[-1][1] + runs[-1][2]: runs[-1][2] += 1
    else: runs.append([u, g, 1])
out = ("/* StokShizu — PDF yazı tipi verisi. ÜRETİLMİŞ DOSYA, elle değiştirmeyin: tools/pdf-yazi-uret.py\n"
       " * DM Sans (SIL Open Font License 1.1, assets/OFL-DMSans.txt), 400 ve 700 kalınlık. z: zlib ile sıkıştırılmış TrueType, base64. */\n"
       "(function(r){const v=" + json.dumps({'cmap': runs, 'faces': faces}, separators=(',', ':')) +
       ";if(typeof module==='object'&&module.exports)module.exports=v;else r.SSPdfYaziVeri=v})(typeof self!=='undefined'?self:this);\n")
open(os.path.join(ROOT, 'www/js/pdf-yazi-veri.js'), 'w', encoding='utf8').write(out)
print(len(out), 'bayt; eksik:', [c for c in 'ğĞşŞıİöÖüÜçÇâîû€₺−–—…·×“”’→' if ord(c) not in cmap])
