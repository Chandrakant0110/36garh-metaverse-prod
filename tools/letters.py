# Outlines of capital letters (Teko Bold, SIL Open Font License) as small polygons for lettering on vehicles -> src/raipur/letters.js
# run:  uv run --with fonttools --with brotli python tools/letters.py
import json
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
f = TTFont('public/cg/teko-700.woff2'); gs = f.getGlyphSet(); cm = f.getBestCmap(); cap = 0; out = {}
def quad(a, b, c, n=4): return [[(1-t)**2*a[k]+2*t*(1-t)*b[k]+t*t*c[k] for k in (0, 1)] for t in [i/n for i in range(1, n+1)]]
def cub(a, b, c, d, n=5): return [[(1-t)**3*a[k]+3*t*(1-t)**2*b[k]+3*t*t*(1-t)*c[k]+t**3*d[k] for k in (0, 1)] for t in [i/n for i in range(1, n+1)]]
for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -.':
    g = cm.get(ord(ch)); pen = DecomposingRecordingPen(gs); gs[g].draw(pen); C = []; P = []
    for op, a in pen.value:
        if op == 'moveTo': P = [list(a[0])]
        elif op == 'lineTo': P.append(list(a[0]))
        elif op == 'curveTo': P += cub(P[-1], *a)
        elif op == 'qCurveTo':
            q = list(a)
            for i in range(len(q)-1):
                e = q[i+1] if i == len(q)-2 else [(q[i][k]+q[i+1][k])/2 for k in (0, 1)]; P += quad(P[-1], q[i], e)
        elif op in ('closePath', 'endPath'):
            r = [p for i, p in enumerate(P) if i == 0 or abs(p[0]-P[i-1][0])+abs(p[1]-P[i-1][1]) > .5]
            if len(r) > 2: C.append(r)
    out[ch] = (gs[g].width, C)
cap = max(p[1] for p in out['H'][1][0])
J = {k: [round(w/cap, 3), [[round(v/cap, 3) for p in c for v in p] for c in C]] for k, (w, C) in out.items()}
open('src/raipur/letters.js', 'w').write('// written by tools/letters.py: capital letters as outlines, one unit high (Teko Bold, SIL Open Font License 1.1)\nexport const LETTERS = '+json.dumps(J, separators=(',', ':'))+';\n')
print(len(J), 'letters', cap)
