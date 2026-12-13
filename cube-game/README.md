# Kubik (working title) — 3D twisty cube puzzle

One WebGL2 page (`web/index.html`) inside a one-Activity WebView shell, built without Gradle:
`tools/build_apk.sh` (needs /opt/android-sdk with platforms;android-35 + build-tools;35.0.0).

- Swipe across a face turns that layer; drag beside the cube orbits it (with inertia).
- Draws only while something moves (battery-friendly on weak phones). ~60 KB APK, fully offline.
- No visible timer during play; time shows only on the "Solved" card. Progress saved in localStorage.
- Debug hash: `#fresh` (ignore save), `#hint`, `#lang=ru|en|az`, `#icon`; `window.__test` hooks for screenshots.
