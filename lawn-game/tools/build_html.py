# Bundles src/ (in manifest order) + the baked font into one self-contained HTML page.
import sys, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = os.path.join(root, 'src')
files = [l.strip() for l in open(os.path.join(src, 'manifest.txt')) if l.strip()]
js = "'use strict';\n(function () {\nconst B = {};\n" + "\n".join(open(os.path.join(src, f)).read() for f in files) + "\n})();\n"
t = open(os.path.join(root, 'web', 'index.tpl.html')).read()
t = t.replace('/*FONT*/', open(os.path.join(root, 'web', 'font.json')).read()).replace('/*GAME*/', js)
open(sys.argv[1], 'w').write(t)
