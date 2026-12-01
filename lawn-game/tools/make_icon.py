# 24x24 pixel-art launcher icon: mown stripes + a little red mower, scaled 6x.
from PIL import Image
import sys
S = 24
im = Image.new("RGB", (S, S))
A, B = (118, 170, 66), (148, 196, 82)
for y in range(S):
    for x in range(S):
        im.putpixel((x, y), A if (y // 4) % 2 == 0 else B)
# tall grass at the bottom
for x in range(S):
    h = 5 + (x * 7 % 3)
    for y in range(S - h, S):
        im.putpixel((x, y), (52, 96, 36) if (x + y) % 3 else (176, 198, 80))
art = [
    "....hhhh....",
    "...hHHHHh...",
    "....ssss....",
    "..kbbbbbbk..",
    "..kbbbbbbk..",
    ".rrrrrrrrrr.",
    ".rRRRRRRRRr.",
    "krrrrrrrrrrk",
    "krrrrrrrrrrk",
    "kddddddddddk",
]
pal = {"h": (226, 192, 104), "H": (240, 214, 130), "s": (238, 190, 150), "b": (76, 106, 172), "r": (210, 68, 50),
       "R": (236, 98, 70), "k": (40, 40, 44), "d": (70, 80, 76)}
ox, oy = 6, 7
for j, row in enumerate(art):
    for i, c in enumerate(row):
        if c in pal: im.putpixel((ox + i, oy + j), pal[c])
im = im.resize((S * 6, S * 6), Image.NEAREST)
im.save(sys.argv[1])
im.resize((S * 8, S * 8), Image.NEAREST).save(sys.argv[2])
