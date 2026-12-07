# Bakes Press Start 2P (SIL OFL 1.1, by CodeMan38) into a 1-bit bitmap font
# for the pixel UI, sampled on the font's own 8x8 grid. Glyphs are trimmed to
# their used width (proportional spacing). Adds the Azerbaijani schwa.
import json, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
F, OUT = sys.argv[1], sys.argv[2]
font = TTFont(F); gs = font.getGlyphSet(); cmap = font.getBestCmap()
PX = 125.0
def contours(name):
    pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
    out, cur = [], []
    for op, args in pen.value:
        if op == 'moveTo': cur = [args[0]]
        elif op in ('lineTo', 'qCurveTo', 'curveTo'): cur.extend(a for a in args if a is not None)
        elif op in ('closePath', 'endPath'):
            if cur: out.append(cur); cur = []
    return out
def wind(cs, x, y):
    w = 0
    for c in cs:
        for i in range(len(c)):
            (x1, y1), (x2, y2) = c[i], c[(i + 1) % len(c)]
            cr = (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1)
            if y1 <= y < y2 and cr > 0: w += 1
            elif y2 <= y < y1 and cr < 0: w -= 1
    return w
chars = [chr(c) for c in range(32, 127)] + list("ÇçĞğİıÖöŞşÜüÄäÉé") + [chr(c) for c in range(0x410, 0x450)] + ["Ё", "ё"]
glyphs = {}
ROWS = range(8, -3, -1)  # 11 rows: 1 above cap, 8 em rows, 2 descender
for ch in chars:
    if ord(ch) not in cmap: continue
    cs = contours(cmap[ord(ch)])
    rows = []
    for j in ROWS:
        r = 0
        for i in range(8):
            if wind(cs, (i + 0.5) * PX, (j + 0.5) * PX): r |= 1 << i
        rows.append(r)
    used = 0
    for r in rows: used |= r
    if ch == ' ': glyphs[ch] = [4, rows]; continue
    lo = (used & -used).bit_length() - 1
    glyphs[ch] = [used.bit_length() - lo, [r >> lo for r in rows]]
def flip(w, rows):
    nz = [i for i, r in enumerate(rows) if r]; rows = rows[:]
    rows[nz[0]:nz[-1] + 1] = [int(format(r, "0%db" % w)[::-1], 2) for r in reversed(rows[nz[0]:nz[-1] + 1])]
    return rows
def art(rows, top):
    bits = [int(r[::-1].replace("#", "1").replace(".", "0"), 2) for r in rows]
    return [len(rows[0]), [0] * top + bits + [0] * (11 - top - len(rows))]
# schwa drawn by hand so it does not read as "a" at 1x
glyphs["ə"] = art([".###...", "....##.", ".....##", "#######", "##...##", ".#####."], 2)
glyphs["Ə"] = art([".#####.", "##...##", ".....##", "#######", "##...##", "##...##", ".#####."], 1)
# capital umlauts: the font squeezes them to lowercase height; redraw at 6 rows with dots above the cap line
glyphs["Ö"] = art([".##.##.", ".......", ".#####.", "##...##", "##...##", "##...##", "##...##", ".#####."], 0)
glyphs["Ü"] = art([".##.##.", ".......", "##...##", "##...##", "##...##", "##...##", "##...##", ".#####."], 0)
# square metres on the job notes
glyphs["²"] = art([".##.", "#..#", "..#.", ".#..", "####"], 0)
# story text (0.30): guillemets, dashes, ellipsis, curly quotes
glyphs["«"] = art(["..#..#", ".#..#.", "#..#..", ".#..#.", "..#..#"], 3)
glyphs["»"] = art(["#..#..", ".#..#.", "..#..#", ".#..#.", "#..#.."], 3)
glyphs["—"] = art(["########"], 5)
glyphs["–"] = art(["######"], 5)
glyphs["…"] = art(["##.##.##", "##.##.##"], 6)
glyphs["’"] = art([".##", ".##", "##."], 1)
glyphs["‘"] = art(["##.", "##.", ".##"], 1)
glyphs["“"] = art(["##.##", "##.##", ".#..#"], 1)
glyphs["”"] = art(["##.##", "##.##", "#..#."], 1)
json.dump(glyphs, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
for ch in (sys.argv[3] if len(sys.argv) > 3 else ""):
    w, rows = glyphs[ch]; print(ch, w)
    for r in rows: print("".join("#" if r >> i & 1 else "." for i in range(w)))
