# Biçin — lawn-mowing prototype

A calm game: drive a ride-on mower over one small lawn until it is all mown.
3D scene rendered at ~180 px height and upscaled with nearest-neighbour,
toon shading with pixel-snapped noise, shadow maps, ragged foliage edges.

- `web/game.js` — the whole game (WebGL2, no libraries). `web/font.json` — bitmap font baked from Press Start 2P (SIL OFL, see `tools/OFL-PressStart2P.txt`).
- `app/` — thin Android shell (one Activity with a WebView), ~30 KB APK.
- `tools/build_apk.sh` — builds `build/bicin-debug.apk` with aapt2/javac/d8 (no Gradle).
- `tools/shot.js` — screenshots in headless Chromium. Hash params: `lang=ru|az|en`, `demo=0.45` (pre-mow), `done=1`, `stick=1`.
