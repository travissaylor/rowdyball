"""Builds the game's two typefaces from strokes defined here. Output: src/ui/rowdy-block.woff2 and rowdy-gothic.woff2.

Needs fonttools, brotli and shapely. Every glyph is original to this repo.
"""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

H = 700


def build(name, path, W, w, c, track, narrow):
    h = w / 2
    L, R, B, T = h, W - h, h * narrow, H - h * narrow
    M = H / 2
    X = W / 2

    def st(*pts, wd=None):
        return LineString(pts).buffer((wd or w) / 2, cap_style='flat', join_style='mitre', mitre_limit=2.5)

    ring = lambda l, r, b, t: st((l, M), (l, t - c), (l + c, t), (r - c, t), (r, t - c), (r, b + c), (r - c, b), (l + c, b), (l, b + c), (l, M + 1))
    v = lambda x, a=0, b=H: st((x, a), (x, b))
    hz = lambda y, a=0, b=W: st((a, y), (b, y), wd=w * narrow)
    dot = lambda x, y, s=1.05: box(x - h * s, y - h * s, x + h * s, y + h * s)
    g = {}
    clip = box(-50, 0, 2000, H)
    g['A'] = (st((L, 0), (L, T - c * 1.6), (L + c * 1.4, T), (R - c * 1.4, T), (R, T - c * 1.6), (R, 0)), hz(M * 0.72, L, R)), W
    g['B'] = (v(L), st((L, T), (R - c, T), (R - c * .25, T - c * .8), (R - c * .25, M + c * .8), (R - c, M), (L, M)), st((R - c, M), (R, M - c), (R, B + c), (R - c, B), (L, B)), st((L, M), (R - c, M))), W
    g['C'] = (st((R, M + h * 1.15), (R, T - c), (R - c, T), (L + c, T), (L, T - c), (L, B + c), (L + c, B), (R - c, B), (R, B + c), (R, M - h * 1.15)),), W
    g['D'] = (v(L), st((L, T), (R - c * 1.3, T), (R, T - c * 1.3), (R, B + c * 1.3), (R - c * 1.3, B), (L, B))), W
    g['E'] = (v(L), hz(T, 0, W * .92), hz(B, 0, W * .92), hz(M, 0, W * .8)), W * .92
    g['F'] = (v(L), hz(T, 0, W * .92), hz(M * .96, 0, W * .8)), W * .9
    g['G'] = (st((R, T - c * 1.1), (R - c, T), (L + c, T), (L, T - c), (L, B + c), (L + c, B), (R - c, B), (R, B + c), (R, M + h * .2)), hz(M - h * .3, X, W)), W
    g['H'] = (v(L), v(R), hz(M, 0, W)), W
    g['I'] = (v(h),), w
    g['J'] = (st((R * .95, H), (R * .95, B + c), (R * .95 - c, B), (L + c, B), (L, B + c), (L, M * .75)),), W * .95
    k = st((L + h * .3, M * .86), (R + h * .25, H + 60)), st((X * .95, M * 1.0), (R + h * .35, -60))
    g['K'] = (v(L), k[0].intersection(clip), k[1].intersection(clip)), W * 1.06
    g['L'] = (v(L), hz(B, 0, W * .88)), W * .88
    mw = W * 1.36
    g['M'] = (v(h), v(mw - h), st((h * .9, H + 30), (mw / 2, M * .62), (mw - h * .9, H + 30)).intersection(clip)), mw
    g['N'] = (v(L), v(R), st((L * .9, H + 40), (R + h * .1, -40)).intersection(clip)), W
    g['O'] = (ring(L, R, B, T),), W
    g['P'] = (v(L), st((L, T), (R - c, T), (R, T - c), (R, M * .82 + c), (R - c, M * .82), (L, M * .82))), W
    g['Q'] = (ring(L, R, B, T), st((X, M * .62), (R + h * 1.1, -h * .4)).intersection(clip)), W * 1.03
    g['R'] = (v(L), st((L, T), (R - c, T), (R, T - c), (R, M * .92 + c), (R - c, M * .92), (L, M * .92)), st((X, M * .95), (R + h * .15, -50)).intersection(clip)), W * 1.03
    S = [(R, T - c * 1.25), (R - c, T), (L + c, T), (L, T - c), (L, M + c * .9), (L + c, M), (R - c, M), (R, M - c * .9), (R, B + c), (R - c, B), (L + c, B), (L, B + c * 1.25)]
    g['S'] = (st(*S),), W
    g['T'] = (v(W * .48), hz(T, 0, W * .96)), W * .96
    g['U'] = (st((L, H), (L, B + c), (L + c, B), (R - c, B), (R, B + c), (R, H)),), W
    g['V'] = (st((L * .85, H + 40), (X, h * .9), (R + h * .15, H + 40)).intersection(clip),), W
    ww = W * 1.44
    g['W'] = (st((h * .8, H + 30), (ww * .28, h * .4), (ww / 2, H * .78), (ww * .72, h * .4), (ww - h * .8, H + 30)).intersection(clip),), ww
    g['X'] = (st((L * .7, -40), (R + h * .3, H + 40)).intersection(clip), st((L * .7, H + 40), (R + h * .3, -40)).intersection(clip)), W
    g['Y'] = (v(X, 0, M), st((L * .7, H + 40), (X, M * .92), (R + h * .3, H + 40)).intersection(clip)), W
    g['Z'] = (hz(T, 0, W * .96), hz(B, 0, W * .96), st((L * .9, B - h), (R * .98, T + h)).intersection(box(0, 0, W * .96, H))), W * .96
    g['zero'] = g['O']
    g['one'] = (v(W * .42), st((0, T - c * 1.3), (W * .3, T), (W * .42, T)), ), W * .62
    g['two'] = (st((L, T - c * 1.4), (L, T - c), (L + c, T), (R - c, T), (R, T - c), (R, M + c * .6), (L, B + c * .9), (L, B)), hz(B, 0, W)), W
    g['three'] = (st((L, T - c * 1.3), (L + c, T), (R - c, T), (R, T - c), (R, M + c), (R - c, M), (X * .8, M)), st((X * .8, M), (R - c, M), (R, M - c), (R, B + c), (R - c, B), (L + c, B), (L, B + c * 1.3))), W
    g['four'] = (v(R * .92), st((L * 1.0, H), (L * 1.0, M * .74), (W, M * .74), )), W
    g['five'] = (hz(T, 0, W * .95), st((L, T), (L, M * 1.12), (R - c, M * 1.12), (R, M * 1.12 - c), (R, B + c), (R - c, B), (L + c, B), (L, B + c * 1.3))), W
    g['six'] = (st((R, T - c * 1.2), (R - c, T), (L + c, T), (L, T - c), (L, B + c), (L + c, B), (R - c, B), (R, B + c), (R, M * 1.08 - c), (R - c, M * 1.08), (L, M * 1.08)),), W
    g['seven'] = (hz(T, 0, W * .96), st((R * .97, T), (W * .34, -40)).intersection(clip)), W * .96
    g['eight'] = (ring(L, R, B, T), hz(M, L, R)), W
    g['nine'] = (st((L, B + c * 1.2), (L + c, B), (R - c, B), (R, B + c), (R, T - c), (R - c, T), (L + c, T), (L, T - c), (L, M * .92 + c), (L + c, M * .92), (R, M * .92)),), W
    g['period'] = (dot(h, h),), w
    g['comma'] = (dot(h, h), Polygon([(0, 0), (w, 0), (w * .45, -h * 1.5), (0, -h * 1.5)])), w
    g['colon'] = (dot(h, h * 1.4), dot(h, M * 1.25)), w
    g['exclam'] = (dot(h, h), Polygon([(-w * .06, H), (w * 1.06, H), (w * .82, w * 1.45), (w * .18, w * 1.45)])), w
    g['question'] = (dot(X * .92, h), st((L, T - c * 1.3), (L, T - c), (L + c, T), (R - c, T), (R, T - c), (R, M + c), (X * .92, M * .8), (X * .92, w * 1.4))), W
    g['quotesingle'] = (box(0, H - w * 1.3, w * .8, H),), w * .8
    g['quotedbl'] = (box(0, H - w * 1.2, w * .7, H), box(w * 1.05, H - w * 1.2, w * 1.75, H)), w * 1.75
    g['hyphen'] = (box(0, M - h * narrow, W * .55, M + h * narrow),), W * .55
    g['plus'] = (box(0, M - h * .8, W * .8, M + h * .8), box(W * .4 - h * .8, M - W * .4, W * .4 + h * .8, M + W * .4)), W * .8
    g['slash'] = (st((h * .5, -40), (W * .62, H + 40)).intersection(clip),), W * .7
    g['numbersign'] = (st((W * .3, 0), (W * .4, H), wd=w * .6), st((W * .65, 0), (W * .75, H), wd=w * .6), box(0, H * .27, W, H * .27 + w * .6), box(0, H * .6, W, H * .6 + w * .6)), W
    g['percent'] = (st((W * .2, -20), (W * .85, H + 20), wd=w * .5).intersection(clip), box(0, H - w * 1.15, w * .95, H), box(W * 1.05 - w * .95, 0, W * 1.05, w * 1.15)), W * 1.05
    g['ampersand'] = (st((R * 1.05, M * .8), (R * .9, B + c), (R * .9 - c, B), (L + c, B), (L, B + c), (L, M * .8), (R * .8, M * 1.3), (R * .8, T - c * .6), (R * .8 - c, T), (L + c, T), (L, T - c), (L + h * .3, M * 1.3), (R * 1.15, -30)).intersection(clip),), W * 1.1
    g['parenleft'] = (st((w * 1.35, T + h * narrow), (h, T - c), (h, B + c), (w * 1.35, B - h * narrow)),), w * 1.5
    g['parenright'] = (st((w * .15, T + h * narrow), (w * 1.5 - h, T - c), (w * 1.5 - h, B + c), (w * .15, B - h * narrow)),), w * 1.5
    g['asterisk'] = (box(W * .3 - h * .6, H - W * .62, W * .3 + h * .6, H), st((0, H - W * .5), (W * .6, H - W * .14), wd=w * .6), st((W * .6, H - W * .5), (0, H - W * .14), wd=w * .6)), W * .6
    g['periodcentered'] = (dot(h, M),), w
    names = {**{ch: ch for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'}, **dict(zip('0123456789', 'zero one two three four five six seven eight nine'.split())), '.': 'period', ',': 'comma', ':': 'colon', '!': 'exclam', '?': 'question', "'": 'quotesingle', '\u2019': 'quotesingle', '"': 'quotedbl', '-': 'hyphen', '+': 'plus', '/': 'slash', '#': 'numbersign', '%': 'percent', '&': 'ampersand', '(': 'parenleft', ')': 'parenright', '*': 'asterisk', '\u00b7': 'periodcentered'}
    glyphs, metrics = {}, {}
    empty = TTGlyphPen(None).glyph()
    for n in ('.notdef', 'space'):
        glyphs[n], metrics[n] = empty, (int(W * .42), 0)
    for n, (parts, adv) in g.items():
        shape = unary_union([p.buffer(0) for p in parts]).simplify(0.5)
        pen = TTGlyphPen(None)
        for poly in (shape.geoms if hasattr(shape, 'geoms') else [shape]):
            for i, r in enumerate([poly.exterior, *poly.interiors]):
                pts = [(round(x + track / 2), round(y)) for x, y in r.coords[:-1]]
                if r.is_ccw == (i == 0):
                    pts.reverse()
                pen.moveTo(pts[0])
                for q in pts[1:]:
                    pen.lineTo(q)
                pen.closePath()
        glyphs[n], metrics[n] = pen.glyph(), (round(adv + track), round(shape.bounds[0] + track / 2))
    cmap = {ord(k): n for k, n in names.items()}
    cmap.update({ord(k.lower()): n for k, n in names.items() if k.isalpha()})
    cmap[32] = 'space'; cmap[160] = 'space'
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs); fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=800, descent=-200); fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200, sCapHeight=700, sxHeight=700); fb.setupPost()
    fb.font.flavor = 'woff2'; fb.save(path)


out = sys.argv[1] if len(sys.argv) > 1 else 'src/ui'
build('Rowdy Block', f'{out}/rowdy-block.woff2', 470, 168, 62, 34, .82)
build('Rowdy Gothic', f'{out}/rowdy-gothic.woff2', 380, 92, 52, 62, .96)
