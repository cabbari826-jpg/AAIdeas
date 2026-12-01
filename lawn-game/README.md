# Lawn Seasons (codename Biçin) — cozy mowing game prototype

A cozy job game: drive a ride-on mower and mow procedurally generated lawns.
The world is rendered at native resolution with pixel-sized "marks" painted into
the materials (Monet palette, Van Gogh brushstroke flow, wind gusts).

- `docs/DESIGN.md` — game design document. `docs/ENGINE.md` — engine layers, modes, Rust port plan.
- `src/` — the game, split into `core/` (pure simulation), `render/` (WebGL2), `ui/`, `platform/`. Order in `src/manifest.txt`.
- `web/index.tpl.html` + `web/font.json` — page template and bitmap font baked from Press Start 2P (SIL OFL, see `tools/OFL-PressStart2P.txt`).
- `app/` — thin Android shell (one Activity with a WebView), ~37 KB APK.
- `tools/build_html.py web/index.html` — bundles `src/` into one page.
- `tools/build_apk.sh` — builds `build/lawnseasons-debug.apk` with aapt2/javac/d8 (no Gradle).
- `tools/test_core.js` — headless determinism test of the core.
- `tools/shot.js` — screenshots in headless Chromium. Hash params: `seed=N`, `lang=ru|az|en`, `demo=0.45`, `done=1|2`, `stick=1`.
