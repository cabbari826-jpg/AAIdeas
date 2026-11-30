# Şüşə — glass launcher (prototype)

Android home screen where every app icon sits on glass tinted with the app's own colour.
Working name; the final name and icon come later. Lives here temporarily, like the
crossword; it moves to its own repository later.

- Pages: page one = clock, weather and calendar cards, four favourite apps; the next pages
  hold all other apps (4 x 5), alphabetically. No app drawer: everything is on the home screen.
- Dock (phone, messages, browser, camera) and search stay at the bottom on every page.
- Long press an app: shortcuts, glass colour, app info, hide, uninstall.
  Long press empty space: settings (glass, wallpaper, text colour, hidden apps).
- Glass = the launcher's own wallpaper, blurred once at quarter size and drawn behind each
  element at its window position (works on every Android version, cheap on old phones).
- Icons: the app's monochrome (themed) icon in white on Android 13+; apps without one keep
  their coloured logo on a lighter tint.
- Weather: Open-Meteo, prototype only (its free tier is non-commercial).

Build: `./gradlew assembleDebug`. Screenshots: `./gradlew testDebugUnitTest -Proborazzi.test.record=true`
(written to `app/screenshots/`). CI publishes pre-releases `steklo-N` (asset `steklo.apk`);
newest: https://github.com/cabbari826-jpg/AAIdeas/releases?q=steklo

## 0.2
- Icons keep the original colour, picture icons get their white drawing pulled out.
- Apps open by growing from the icon; swipe down opens the notification shade, swipe up opens search.
- Weather card tap asks for location or refreshes.
- "Жидкое стекло" switch (Android 13+).
- Widgets page left of the home screen.

## 0.3
- Sturdier icon processing (bad monochrome layers ignored, plates peeled, readable glass).
- Page swipes no longer stolen by the shade swipe.
- "Отправить значки для проверки" in settings (prototype).

## 0.4
- Icons match the originals more closely and are cached on disk; Pixel-style app launch animation.
- Status bar options, automatic text colour, system language (az / ru / en, others fall back to en).
- Liquid glass refracts properly on any wallpaper.
- Widgets live on the home pages among the icons (2×2, 4×2, 4×4) and can be stacked and swiped up/down.
- Own glass widgets: battery of connected devices, player, photo, note, internet speed, calendar, weather, date.
- Player: follows the playing app, output and source buttons, play time and progress (fill or edge line), the app's two key colours.
- One app palette everywhere: full colours on icons, two key colours on the player and island.
- Dynamic island (waterdrop and hole cutouts); over-all-apps island (premium).
- Clock: 8 fonts, weight, liquid glass digits; editor on long press.
- Volumetric wallpaper (premium): the photo's subject stands in front of the clock (on-device ML Kit).
- 120 Hz and a smoothness / battery benchmark in settings.

## 0.5
- «Оформление» screen: wallpaper, clock, volumetric wallpaper, icons and glass in one place (long press on the clock or on an empty spot).
- Clock styles swipe in a live preview: 4 digital (Классика, Линия, Стопка, Карточки) and 16 analog faces, incl. complications (date, moon phase, phone and headphone battery) and an open-heart movement.
- 29 clock fonts picked by the owner (28 OFL + Roboto); weight, size, colour (auto, wallpaper's two colours, white, black, own), liquid glass, soft shadow with a strength setting.
- Smooth menu and window animations, with a switch to turn them off.
- Icon engine smooths jagged edges; third-party icon packs (Nova / ADW format).
- Liquid lens: shared and cached, smoother rim; clock app icon shows the real time; graphite glass for many-colour icons.
- «Премиум (тест)» switch in test builds.

## 0.6
- Widgets: drag and drop (hold, then move); per-widget choices in the long-press menu: calendar «Сегодня»/«Месяц», player progress fill/edge. The date card is folded into the calendar.
- Player resumes the app that played last instead of asking for a source.
- Island: opens on a tap just below the camera too (the status bar takes taps over the camera); the open music card has a seek bar.
- Long press on the clock edits only the clock; full pages sit on strongly blurred wallpaper; menus fade in place instead of growing from the corner; Inter is the default clock font.
- Settings → Островок → «Убрать двойные уведомления»: the apps the island showed, each opening its Android notification page to switch off pop-ups.

## 0.10
- Icons: logos with lettering or several colours keep their own art; Google's many-colour logos get one graphite glass; round logos sit centred in a clean circle; small old square icons fill the tile. Icons are processed once more after the update.
- Icons and widgets go anywhere on the grid, and to another page: hold them at the screen's edge and the page turns.
- New widget list (sheet from below, search, live previews, each app's widgets in their real sizes, «Добавить виджет»). Third-party widgets are rounded like ours and keep their allowed sizes.
- Clock panel widget: dial, a second city, battery and Wi‑Fi / Bluetooth / data switches.
- Photo widget: many photos, memories from this day in past years, or the whole gallery.
- Glass clocks: one soft edge (no second outline in the digits), the same light on every digit. Stack dots fade after flipping.
- Island: one window, a margin above apps, music and a stopwatch together in one pill, a smooth close, no longer stuck on music after the app closes. Player widget no longer stuck on an old song.
- Search: «Отмена», pull down, tap beside or Back closes it; the search bar can be hidden from home.
- Bluetooth: only reads connected devices, explained before Android asks.

## 0.9
- The clock is placed like a widget: hold it for its menu (three sizes, its style, move up or down) or drag it to another row.
- Widgets drop on any cell of the grid (the nearest free one if it is taken). Holding a widget lifts it; its menu opens only after holding still a little longer.
- Widget list: previews only show the widget, a tap adds it (the photo widget could not be added). The note ends typing with «Готово», a tap elsewhere, Back or a page change.
- Icons beside a widget keep the usual row spacing. The 4×4 speed card shows the last minute as a graph, download, upload and ping. The battery card finds connected Bluetooth devices through Android's audio profiles and the charge they report.
- Island: a margin from the screen's top, the same margin round the camera, a round cover inset equally; opens and closes quickly with a spring, stays between tracks and while seeking; the over-apps window no longer resizes on every frame.
- «Высокие» clock nearly the full width.

## 0.8
- Two clocks made of glass: «Высокие» (narrow numerals filling the clock's height) and «Объём» (heavy numerals of thick glass, light on their edges, the wallpaper bent more near them). A «Стекло» slider goes from clear glass to solid colour, for these and any liquid-glass clock.
- Glass numerals are drawn from one merged outline: no more lines inside digits such as the 4.
- Island: while it shows something, the home screen hides Android's status bar and draws the time and battery itself, so taps over the camera reach the island.
- Tapping the player widget opens the app that is playing.

## 0.7
- First start: icons are made on one low-priority thread, dock and favourites first, and reach the screen in batches (one by one redrew every page and stuttered); the colour check per icon runs there too, not on the screen's thread.
- Smoothness test: asks Android 15+ for the high refresh rate (automated page turns were voted 60 Hz), reports the rate the screen really ran at and main-thread time per frame, no pauses between page turns.
- Glass and volumetric clocks no longer rebuild on every frame of a page turn.
