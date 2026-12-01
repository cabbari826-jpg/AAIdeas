import sys, os
d = os.path.join(os.path.dirname(__file__), '..', 'web')
t = open(os.path.join(d, 'index.tpl.html')).read()
t = t.replace('/*FONT*/', open(os.path.join(d, 'font.json')).read()).replace('/*GAME*/', open(os.path.join(d, 'game.js')).read())
open(sys.argv[1], 'w').write(t)
