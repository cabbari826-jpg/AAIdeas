package com.aaideas.launcher

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.click
import androidx.compose.ui.test.performTouchInput
import android.content.ComponentName
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import com.aaideas.launcher.ui.glass
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import com.aaideas.launcher.data.IconProcessor
import com.aaideas.launcher.data.PlacedWidget
import com.aaideas.launcher.data.WidgetChoice
import com.aaideas.launcher.ui.GlassAppIcon
import com.aaideas.launcher.ui.HOME_PAGE
import androidx.compose.runtime.remember
import com.aaideas.launcher.ui.WidgetPickerOverlay
import androidx.activity.ComponentActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.runtime.key
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableIntStateOf
import com.aaideas.launcher.data.Bench
import com.aaideas.launcher.ui.BenchResultOverlay
import com.aaideas.launcher.ui.DynamicIsland
import com.aaideas.launcher.ui.GlassActions
import com.aaideas.launcher.ui.GlassWidget
import com.aaideas.launcher.ui.IslandContent
import com.aaideas.launcher.ui.IslandDemo
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.core.graphics.PathParser
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.aaideas.launcher.data.AppEntry
import com.aaideas.launcher.data.GlassIcon
import com.aaideas.launcher.data.HomeLayout
import com.aaideas.launcher.data.Prefs
import com.aaideas.launcher.data.Wallpaper
import com.aaideas.launcher.data.WallpaperKind
import com.aaideas.launcher.data.WeatherNow
import com.aaideas.launcher.ui.AppMenuOverlay
import com.aaideas.launcher.ui.Backdrop
import com.aaideas.launcher.ui.GlassStyle
import com.aaideas.launcher.ui.HomeScreen
import com.aaideas.launcher.ui.HomeUi
import com.aaideas.launcher.ui.Ink
import com.aaideas.launcher.ui.LocalBackdrop
import com.aaideas.launcher.ui.LocalGlass
import com.aaideas.launcher.ui.LocalInk
import com.aaideas.launcher.ui.SettingsOverlay
import com.aaideas.launcher.ui.SettingsUi
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Screenshots for the owner (no emulator here): ./gradlew testDebugUnitTest -Proborazzi.test.record=true */
private typealias L = com.aaideas.launcher.ui.ClockLook
private typealias D = com.aaideas.launcher.ui.ClockDesign
private typealias T = com.aaideas.launcher.ui.ClockTone
private typealias F = com.aaideas.launcher.ui.ClockFont

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "ru-w412dp-h892dp-xxhdpi", sdk = [35])
class ScreenshotTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    @org.junit.Before fun zone() { java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("Asia/Baku")) }

    private val glyphs = mapOf(
        "phone" to "M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
        "msg" to "M4 5h16v11H9l-5 4z",
        "web" to "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18",
        "cam" to "M3 8h4l2-3h6l2 3h4v11H3zM12 9.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z",
        "photo" to "M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM3 17l5-5 4 4 3-3 6 6",
        "mail" to "M3 5h18v14H3zM3 7l9 6 9-6",
        "map" to "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 7.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z",
        "music" to "M9 18V5l11-2v13M6.5 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM17.5 13.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z",
        "note" to "M5 3h10l4 4v14H5zM9 10h6M9 14h6M9 18h4",
        "cal" to "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
        "card" to "M3 6h18v12H3zM3 10h18M7 15h3",
        "video" to "M7 5h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4zM10 9l5 3-5 3z",
        "bag" to "M5 8h14l-1 13H6zM9 8a3 3 0 0 1 6 0",
        "star" to "M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z",
        "heart" to "M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z",
        "book" to "M4 4h7v16H4zM13 4h7v16h-7z",
        "clock" to "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2",
        "folder" to "M3 6h6l2 2h10v11H3z",
        "calc" to "M5 3h14v18H5zM8 7h8M8 12h1M15 12h1M8 16h1M15 16h1",
        "gear" to "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3",
    )

    private fun glyph(name: String, size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val path = PathParser.createPathFromPathData(glyphs.getValue(name))
        // Themed icons fill about the middle half of the tile.
        path.transform(Matrix().apply { setScale(size * 0.5f / 24f, size * 0.5f / 24f); postTranslate(size * 0.25f, size * 0.25f) })
        Canvas(bmp).drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE; style = Paint.Style.STROKE; strokeWidth = size * 0.04f
            strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
        })
        return bmp
    }

    private val sample = listOf(
        Triple("Телефон", "phone", 0xFF22A35A), Triple("Сообщения", "msg", 0xFF3B82F6), Triple("Браузер", "web", 0xFF0EA5E9), Triple("Камера", "cam", 0xFF6B7280),
        Triple("Галерея", "photo", 0xFFF59E0B), Triple("Почта", "mail", 0xFFEF4444), Triple("Карты", "map", 0xFF10B981), Triple("Музыка", "music", 0xFFEC4899),
        Triple("Банк", "card", 0xFF0F766E), Triple("Видео", "video", 0xFFDC2626), Triple("Заметки", "note", 0xFFEAB308), Triple("Календарь", "cal", 0xFF6366F1),
        Triple("Маркет", "bag", 0xFF16A34A), Triple("Избранное", "star", 0xFFF59E0B), Triple("Здоровье", "heart", 0xFFE11D48), Triple("Книги", "book", 0xFFA16207),
        Triple("Часы", "clock", 0xFF334155), Triple("Файлы", "folder", 0xFF2563EB), Triple("Калькулятор", "calc", 0xFFF97316), Triple("Настройки", "gear", 0xFF64748B),
    )
    // The clock app has a real clock package, so its icon shows the live time.
    private fun pkgOf(k: String) = if (k == "clock") "com.google.android.deskclock" else "p.$k"
    private val apps = sample.map { (n, k, _) -> AppEntry("p.$k/.A#0", n, ComponentName(pkgOf(k), "p.$k.A"), null) }
    private val icons = sample.associate { (_, k, c) -> "p.$k/.A#0" to GlassIcon(glyph(k, 180).asImageBitmap(), c.toInt(), true) }
    private val layout = HomeLayout.arrange(apps, listOf("p.phone", "p.msg", "p.web", "p.cam"), listOf("p.photo", "p.mail", "p.map", "p.music"), emptySet())

    /** A summer sky with clouds, saved small and blown up, as a low-quality phone photo is. */
    private fun skyPhoto(w: Int, h: Int): android.graphics.Bitmap {
        val sw = w / 4; val sh = h / 4
        val small = android.graphics.Bitmap.createBitmap(sw, sh, android.graphics.Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(small)
        c.drawPaint(android.graphics.Paint().apply { shader = android.graphics.LinearGradient(0f, 0f, 0f, sh.toFloat(), 0xFF0B4DB8.toInt(), 0xFF5DA0E8.toInt(), android.graphics.Shader.TileMode.CLAMP) })
        val cloud = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE }
        val rnd = java.util.Random(7)
        repeat(26) {
            val x = rnd.nextFloat() * sw; val y = sh * (0.08f + rnd.nextFloat() * 0.5f)
            repeat(5) { k -> c.drawCircle(x + k * sw * 0.035f, y - (if (k % 2 == 1) sw * 0.02f else 0f), sw * (0.03f + rnd.nextFloat() * 0.025f), cloud) }
        }
        c.drawRect(0f, sh * 0.62f, sw.toFloat(), sh.toFloat(), android.graphics.Paint().apply { color = 0xFF4E6B3A.toInt() })
        // Thin dark lines (wires, branches): where a stretched photo shows its steps.
        val wire = android.graphics.Paint().apply { color = 0xFF1A2230.toInt(); strokeWidth = 1f }
        for (i in 0 until 6) c.drawLine(0f, sh * (0.1f + i * 0.09f), sw.toFloat(), sh * (0.18f + i * 0.07f), wire)
        val jpg = java.io.ByteArrayOutputStream().also { small.compress(android.graphics.Bitmap.CompressFormat.JPEG, 35, it) }.toByteArray()
        val back = android.graphics.BitmapFactory.decodeByteArray(jpg, 0, jpg.size)
        return android.graphics.Bitmap.createScaledBitmap(back, w, h, true)
    }

    @Composable
    private fun Frame(kind: WallpaperKind = WallpaperKind.SEA, sky: Boolean = false, tint: Float = 0.9f, ink: Ink? = null, content: @Composable () -> Unit) {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val w = 1236; val h = 2676
        val wall = if (sky) remember { skyPhoto(w, h) } else Wallpaper.render(ctx, kind, w, h)
        val blurred = Wallpaper.blurred(wall, 11, 3f)
        val frosted = remember { Wallpaper.blurred(wall, 70, 3f).asImageBitmap() }
        Box(Modifier.fillMaxSize()) {
            Image(wall.asImageBitmap(), null, contentScale = ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
            CompositionLocalProvider(
                LocalBackdrop provides Backdrop(blurred.asImageBitmap(), IntSize(w, h), sharp = wall.asImageBitmap(), frosted = frosted),
                LocalGlass provides GlassStyle(0.11f, tint),
                LocalInk provides (ink ?: if (kind == WallpaperKind.NIGHT || sky) Ink(Color.White, Color(0x59000000)) else Ink(Color(0xFF1B1F24), Color(0x59FFFFFF))),
            ) { com.aaideas.launcher.ui.WithUiFont { content() } }
        }
    }

    private val homeDefaults = listOf(
        PlacedWidget(listOf(-(16 + 7)), 0, com.aaideas.launcher.data.WidgetSize.SMALL),
        PlacedWidget(listOf(-(32 + 8)), 0, com.aaideas.launcher.data.WidgetSize.SMALL),
    )

    @Composable
    private fun HomeContent(page: Int = HOME_PAGE, showDefault: Boolean = false, widgets: List<PlacedWidget> = homeDefaults, clockRows: Int = com.aaideas.launcher.ui.ClockDesign.LINE.rows, clockAt: Int = 0, spots: (List<List<com.aaideas.launcher.data.HomeGrid.Item>>) -> Map<String, com.aaideas.launcher.data.HomeGrid.Spot> = { emptyMap() }) {
        val pages = remember(widgets) {
            val base = com.aaideas.launcher.data.HomeGrid.pack(layout.favourites + layout.rest, widgets, clockRows, clockAt)
            com.aaideas.launcher.data.HomeGrid.pack(layout.favourites + layout.rest, widgets, clockRows, clockAt, spots(base))
        }
        val pager = rememberPagerState(initialPage = page) { pages.size }
        HomeScreen(
            HomeUi(
                layout, icons, emptyMap(), 60.dp, true, 1795711200000L,
                WeatherNow("Баку", 12, 14, 8, "Облачно"), false, null, showDefault,
                { _, _ -> }, { _, _ -> }, {}, {}, {}, {}, {}, {}, {},
                pages = pages,
                widget = { id, mod -> GlassWidget(id, GlassActions(demo = true), {}, mod) },
            ),
            pager,
        )
    }

    @Test fun home() {
        rule.setContent { Frame { HomeContent() } }
        rule.onRoot().captureRoboImage("screenshots/home.png")
    }

    @Test fun page2() {
        rule.setContent { Frame { HomeContent(page = HOME_PAGE + 1) } }
        rule.onRoot().captureRoboImage("screenshots/page2.png")
    }

    @Test fun menu() {
        rule.setContent {
            Frame {
                HomeContent()
                AppMenuOverlay(apps[7], Rect(939f, 1086f, 1119f, 1266f), icons[apps[7].key], null, 60.dp, emptyList(), {}, {}, {}, {}, {}, {})
            }
        }
        rule.onRoot().captureRoboImage("screenshots/menu.png")
    }

    @Test fun settings() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { SettingsOverlay(SettingsUi(prefs, previews, emptyList(), false, {}, {}, {}, {})) } }
        rule.onRoot().captureRoboImage("screenshots/settings.png")
    }

    /** Widgets on the home pages among the icons: 2×2 and 4×2, one a stack (dots on the right). */
    @Test fun widgets() {
        val S = com.aaideas.launcher.data.WidgetSize.SMALL; val W = com.aaideas.launcher.data.WidgetSize.WIDE
        val placed = listOf(
            PlacedWidget(listOf(-(16 + 7)), 0, S), PlacedWidget(listOf(-(32 + 8)), 0, S),
            PlacedWidget(listOf(-(48 + 2), -(64 + 1)), 1, W),
            PlacedWidget(listOf(-(80 + 4)), 1, S), PlacedWidget(listOf(-(96 + 6)), 1, S),
        )
        rule.setContent { Frame { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/widgets.png")
    }

    /** Main page with a player instead of weather and date; another page with small widgets. */
    @Test fun widgets2() {
        val S = com.aaideas.launcher.data.WidgetSize.SMALL; val W = com.aaideas.launcher.data.WidgetSize.WIDE
        val placed = listOf(PlacedWidget(listOf(-(16 + 2)), 0, W))
        rule.setContent { Frame { HomeContent(widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/widgets2.png")
    }

    /** Two ways to show how far the track has played: the glass fills with the app's colour, or a line runs round the edge. */
    @Test fun playerFill() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.FILL, "gradient", gradientPalette)
    @Test fun playerEdge() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.EDGE, "gradient", gradientPalette)
    @Test fun playerFill4() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.FILL, "four", fourPalette)
    @Test fun playerEdge4() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.EDGE, "four", fourPalette)
    @Test fun playerFillSpotify() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.FILL, "spotify", spotifyPalette)
    @Test fun playerEdgeSpotify() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.EDGE, "spotify", spotifyPalette)
    /** Like Spotify: green circle, black around it. */
    private val spotifyPalette get() = com.aaideas.launcher.ui.Palette(Color(0xFF1DB954), null,
        field(3, 3) { x, y -> if (x == 1 && y == 1) 0xFF1DB954.toInt() else if (x == 1 || y == 1) 0xFF1AA34A.toInt() else 0xFF121212.toInt() })
    @Test fun playerPlain() = playerProgress(com.aaideas.launcher.ui.PlayerProgress.FILL, "none", null)

    /** An icon's colour picture, as IconProcessor makes it: small, drawn stretched and soft. */
    private fun field(w: Int, h: Int, f: (Int, Int) -> Int): androidx.compose.ui.graphics.ImageBitmap =
        android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888).apply { for (y in 0 until h) for (x in 0 until w) setPixel(x, y, f(x, y)) }.asImageBitmap()

    /** Like Instagram: purple to pink to orange. */
    private val gradientPalette get() = com.aaideas.launcher.ui.Palette(Color(0xFFD62976), Color(0xFFFA7E1E),
        field(3, 3) { x, y -> listOf(0xFF6A3FC8.toInt(), 0xFFB5307F.toInt(), 0xFFD62976.toInt(), 0xFFE9503F.toInt(), 0xFFF58529.toInt())[x + y] })
    /** Like Google Photos: four colours in four corners. */
    private val fourPalette get() = com.aaideas.launcher.ui.Palette(Color(0xFF4285F4), null,
        field(2, 2) { x, y -> listOf(0xFFEA4335.toInt(), 0xFF4285F4.toInt(), 0xFFFBBC05.toInt(), 0xFF34A853.toInt())[y * 2 + x] })

    private fun playerProgress(st: com.aaideas.launcher.ui.PlayerProgress, tag: String, palette: com.aaideas.launcher.ui.Palette?) {
        val S = com.aaideas.launcher.data.WidgetSize.SMALL; val W = com.aaideas.launcher.data.WidgetSize.WIDE
        val placed = listOf(PlacedWidget(listOf(-(16 + 2)), 1, W), PlacedWidget(listOf(-(32 + 2)), 1, S), PlacedWidget(listOf(-(48 + 4)), 1, S))
        rule.setContent { Frame { androidx.compose.runtime.CompositionLocalProvider(
            com.aaideas.launcher.ui.LocalPlayerProgress provides st,
            com.aaideas.launcher.ui.LocalAppPalette provides { _: String -> palette },
        ) { HomeContent(page = 1, widgets = placed) } } }
        rule.onRoot().captureRoboImage("screenshots/player-${st.name.lowercase()}-$tag.png")
    }

    /** «Оформление»: the clock preview and the four designs on top, then wallpaper, icons, glass. */
    @Test fun styleTop() = style(false)
    @Test fun styleScrolled() = style(true)

    private fun style(scrolled: Boolean) {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx).apply { changeClockDesign(com.aaideas.launcher.ui.ClockDesign.CLASSIC); changeClockGlass(true); changeClockFont(com.aaideas.launcher.ui.ClockFont.SYNE); changeClockWeight(800) }
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame {
            com.aaideas.launcher.ui.StyleOverlay(com.aaideas.launcher.ui.StyleUi(prefs, previews, true, {}, {}, listOf("pack.a" to "Delta Icons", "pack.b" to "Lines Free"), now = clockNow))
        } }
        if (scrolled) rule.onAllNodes(androidx.compose.ui.test.hasScrollAction())[0].performTouchInput { swipeUp(startY = bottom * 0.9f, endY = top + bottom * 0.1f, durationMillis = 600) }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("screenshots/style-${if (scrolled) "scrolled" else "top"}.png")
    }

    private val clockNow = 1795970400000L // 29.11.2026, 20:40 in Baku

    /** Each clock design on the home screen, in each colour. */
    @Test fun clockClassicAuto() = homeClock("classic-auto", L(D.CLASSIC))
    @Test fun clockClassicGlass() = homeClock("classic-glass", L(D.CLASSIC, glass = true, font = F.SYNE, weight = 800))
    @Test fun clockClassicGlassWall() = homeClock("classic-glass-wall", L(D.CLASSIC, T.WALL, glass = true, font = F.ONEST, weight = 800, scale = 120))
    @Test fun clockLineWall() = homeClock("line-wall", L(D.LINE, T.WALL))
    @Test fun clockStackWall() = homeClock("stack-wall", L(D.STACK, T.WALL))
    @Test fun clockStackOwn() = homeClock("stack-own", L(D.STACK, T.OWN, font = F.FRAUNCES, weight = 700, hue = 25, intensity = 70))
    @Test fun clockCardsAuto() = homeClock("cards-auto", L(D.CARDS))
    @Test fun clockCardsGlass() = homeClock("cards-glass", L(D.CARDS, T.WHITE, glass = true, font = F.TEKO))
    @Test fun clockStackDoto() = homeClock("stack-doto", L(D.STACK, T.WHITE, font = F.DOTO, weight = 900))

    @Test fun clockGlassInter() = homeClock("glass-inter", L(D.CLASSIC, glass = true, font = F.INTER, weight = 400))
    @Test fun clockGlassOutfit() = homeClock("glass-outfit", L(D.CLASSIC, glass = true, font = F.OUTFIT, weight = 300))

    @Test fun clockTall() = homeClock("tall", L(D.TALL))
    @Test fun clockTallNight() = homeClock("tall-night", L(D.TALL), WallpaperKind.NIGHT)
    @Test fun clockTallSolid() = homeClock("tall-solid", L(D.TALL, clear = 20), WallpaperKind.NIGHT)
    @Test fun clockBold() = homeClock("bold", L(D.BOLD))
    @Test fun clockBoldNight() = homeClock("bold-night", L(D.BOLD), WallpaperKind.NIGHT)
    @Test fun clockBoldSand() = homeClock("bold-sand", L(D.BOLD, tone = com.aaideas.launcher.ui.ClockTone.WALL), WallpaperKind.SAND)

    /** The clock editor on a glass design: the material row gives way to the glass ↔ solid slider. */
    @Test fun clockEditGlass() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        prefs.changeClockDesign(D.TALL)
        val previews = listOf(WallpaperKind.SEA).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { com.aaideas.launcher.ui.StyleOverlay(com.aaideas.launcher.ui.StyleUi(prefs, previews, true, {}, {}, now = clockNow, clockOnly = true)) } }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("screenshots/clock-edit-glass.png")
        prefs.changeClockDesign(D.CLASSIC)
    }

    @Test fun clockTallSky() = homeClock("tall-sky", L(D.TALL), sky = true)

    private fun homeClock(tag: String, look: L, kind: WallpaperKind = WallpaperKind.SEA, sky: Boolean = false) {
        rule.setContent { Frame(kind, sky) { androidx.compose.runtime.CompositionLocalProvider(com.aaideas.launcher.ui.LocalClockLook provides look) { HomeContent(clockRows = look.rows) } } }
        rule.onRoot().captureRoboImage("screenshots/clock-$tag.png")
    }

    /** All sixteen analog faces at 10:09:36, the way watches are photographed. */
    @Test fun analogFaces() {
        rule.setContent { Frame { androidx.compose.runtime.CompositionLocalProvider(com.aaideas.launcher.ui.LocalFrozenTime provides clockAnalogTime) {
            androidx.compose.foundation.layout.Column(Modifier.fillMaxSize().padding(top = 30.dp, start = 8.dp, end = 8.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(14.dp)) {
                for (row in com.aaideas.launcher.ui.AnalogFace.entries.chunked(4)) androidx.compose.foundation.layout.Row(Modifier.fillMaxWidth(), horizontalArrangement = androidx.compose.foundation.layout.Arrangement.SpaceEvenly) {
                    for (f in row) androidx.compose.foundation.layout.Column(horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally) {
                        com.aaideas.launcher.ui.AnalogClock(f, 92.dp)
                        androidx.compose.material3.Text(androidx.compose.ui.res.stringResource(f.title), fontSize = 10.sp, color = Color(0xFF1B1F24))
                    }
                }
            }
        } } }
        rule.onRoot().captureRoboImage("screenshots/analog-faces.png")
    }
    @Test fun analogHomeComplications() = analogHome(com.aaideas.launcher.ui.AnalogFace.COMPLICATIONS)
    @Test fun analogHomeOpenHeart() = analogHome(com.aaideas.launcher.ui.AnalogFace.OPEN_HEART)
    @Test fun analogHomeMarks() = analogHome(com.aaideas.launcher.ui.AnalogFace.MARKS)
    private fun analogHome(f: com.aaideas.launcher.ui.AnalogFace) {
        val look = L(D.ANALOG, analog = f)
        rule.setContent { Frame { androidx.compose.runtime.CompositionLocalProvider(com.aaideas.launcher.ui.LocalClockLook provides look, com.aaideas.launcher.ui.LocalFrozenTime provides clockAnalogTime) { HomeContent(clockRows = look.rows) } } }
        rule.onRoot().captureRoboImage("screenshots/analog-home-${f.name.lowercase()}.png")
    }
    private val clockAnalogTime = 1795932576000L // 29.11.2026, 10:09:36 in Baku

    /** Every clock font, one under another (the font row of «Оформление» shows the same). */
    @Test fun clockFonts() {
        rule.setContent { Frame {
            androidx.compose.foundation.layout.Column(Modifier.fillMaxSize().padding(top = 24.dp, start = 12.dp, end = 12.dp)) {
                for (row in F.entries.chunked(2)) androidx.compose.foundation.layout.Row {
                    for (f in row) androidx.compose.foundation.layout.Column(Modifier.weight(1f).padding(bottom = 6.dp), horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally) {
                        androidx.compose.material3.Text("20:40", style = androidx.compose.ui.text.TextStyle(fontSize = 34.sp, fontFamily = f.family(f.clamp(500)), fontWeight = androidx.compose.ui.text.font.FontWeight(f.clamp(500)), color = Color(0xFF1B1F24)))
                        androidx.compose.material3.Text(f.label, fontSize = 10.sp, color = Color(0xFF1B1F24))
                    }
                }
            }
        } }
        rule.onRoot().captureRoboImage("screenshots/clock-fonts.png")
    }

    /**
     * Volumetric wallpaper on the owner's own photo: DEPTH_WALL is the photo and DEPTH_FG its
     * cut-out (made off the phone for the test; on the phone ML Kit makes it). Neither is in the repo.
     */
    @Test fun depthPlain() = depth("depth-plain", com.aaideas.launcher.ui.ClockLook(com.aaideas.launcher.ui.ClockDesign.STACK), true)
    @Test fun depthGlass() = depth("depth-glass", com.aaideas.launcher.ui.ClockLook(com.aaideas.launcher.ui.ClockDesign.CLASSIC, glass = true), true)
    @Test fun depthOff() = depth("depth-off", com.aaideas.launcher.ui.ClockLook(com.aaideas.launcher.ui.ClockDesign.STACK), false)

    private fun depth(name: String, style: com.aaideas.launcher.ui.ClockLook, on: Boolean) {
        val wallPath = System.getenv("DEPTH_WALL") ?: return
        val fgPath = System.getenv("DEPTH_FG") ?: return
        val w = 1236; val h = 2676
        fun crop(b: android.graphics.Bitmap): android.graphics.Bitmap {
            val s = maxOf(w / b.width.toFloat(), h / b.height.toFloat())
            val out = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888)
            android.graphics.Canvas(out).drawBitmap(b, android.graphics.Matrix().apply { setScale(s, s); postTranslate((w - b.width * s) / 2, (h - b.height * s) / 2) }, android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
            return out
        }
        val wall = crop(android.graphics.BitmapFactory.decodeFile(wallPath))
        val fg = crop(android.graphics.BitmapFactory.decodeFile(fgPath))
        val blurred = Wallpaper.blurred(wall, 11, 3f)
        rule.setContent {
            Box(Modifier.fillMaxSize()) {
                Image(wall.asImageBitmap(), null, contentScale = ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
                CompositionLocalProvider(
                    LocalBackdrop provides Backdrop(blurred.asImageBitmap(), IntSize(w, h), sharp = wall.asImageBitmap()),
                    LocalGlass provides GlassStyle(0.11f, 0.9f),
                    LocalInk provides Ink(Color(0xFF1B1F24), Color(0x59FFFFFF)),
                    com.aaideas.launcher.ui.LocalClockLook provides style,
                    com.aaideas.launcher.ui.LocalDepth provides if (on) fg else null,
                ) { HomeContent(clockRows = style.rows) }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/$name.png")
    }

    /** Liquid glass on the home page: icons share one lens, each must still show its own part of the wallpaper. */
    /** Liquid glass over a small, compressed photo blown up to the screen. */
    @Test fun liquidSky() {
        val w = 1236; val h = 2676
        val wall = skyPhoto(w, h)
        val blurred = Wallpaper.blurred(wall, 11, 3f)
        val mid = Wallpaper.softened(wall)
        com.aaideas.launcher.ui.LiquidLens.stretch = 4f
        rule.setContent {
            Box(Modifier.fillMaxSize()) {
                Image(wall.asImageBitmap(), null, contentScale = ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
                CompositionLocalProvider(
                    LocalBackdrop provides Backdrop(blurred.asImageBitmap(), IntSize(w, h), wall.asImageBitmap(), mid.asImageBitmap()),
                    LocalGlass provides GlassStyle(0.11f, 0.9f, liquid = true),
                    LocalInk provides Ink(Color.White, Color(0x59000000)),
                ) { HomeContent(page = 1, widgets = listOf(PlacedWidget(listOf(-(16 + 1)), 1, com.aaideas.launcher.data.WidgetSize.WIDE))) }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/liquid-sky.png")
        com.aaideas.launcher.ui.LiquidLens.stretch = 1f
    }

    @Test fun liquidHome() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val w = 1236; val h = 2676
        val wall = Wallpaper.render(ctx, WallpaperKind.NIGHT, w, h)
        val blurred = Wallpaper.blurred(wall, 11, 3f)
        val mid = Wallpaper.softened(wall)
        rule.setContent {
            Box(Modifier.fillMaxSize()) {
                Image(wall.asImageBitmap(), null, contentScale = ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
                CompositionLocalProvider(
                    LocalBackdrop provides Backdrop(blurred.asImageBitmap(), IntSize(w, h), wall.asImageBitmap(), mid.asImageBitmap()),
                    LocalGlass provides GlassStyle(0.11f, 0.9f, liquid = true),
                    LocalInk provides Ink(Color.White, Color(0x59000000)),
                ) { HomeContent() }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/liquid-home.png")
    }

    @Test fun widgets3() {
        val S = com.aaideas.launcher.data.WidgetSize.SMALL; val W = com.aaideas.launcher.data.WidgetSize.WIDE
        val placed = listOf(
            PlacedWidget(listOf(-(16 + 2)), 1, S), PlacedWidget(listOf(-(32 + 5)), 1, S),
            PlacedWidget(listOf(-(48 + 1)), 1, W), PlacedWidget(listOf(-(64 + 6)), 1, W),
        )
        rule.setContent { Frame { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/widgets3.png")
    }

    /** 4×4 speed card: result, the last minute as curves, three figures. */
    @Test fun speedLarge() {
        val placed = listOf(PlacedWidget(listOf(-(16 + 5)), 1, com.aaideas.launcher.data.WidgetSize.LARGE))
        rule.setContent { Frame(WallpaperKind.NIGHT) { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/speed-large.png")
    }

    /** Icons placed by hand: the second row is left empty, one icon moved to the bottom right corner. */
    @Test fun iconsFree() {
        rule.setContent {
            Frame {
                HomeContent(page = 1, widgets = emptyList()) { base ->
                    val apps = base[1].filterIsInstance<com.aaideas.launcher.data.HomeGrid.App>()
                    val firstKey = apps.first { it.row == 0 && it.col == 0 }.app.key
                    val moved = com.aaideas.launcher.data.HomeGrid.move(base, firstKey, 1, 3, 4)
                    val emptyRow = apps.filter { it.row == 1 }.map { it.app.key }.toSet()
                    moved.filterKeys { it !in emptyRow }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/icons-free.png")
    }

    /** Carrying an icon to the page before: held at the left edge, the page turns under it. */
    @Test fun crossPageDrag() {
        rule.setContent { Frame { HomeContent(page = 1, widgets = emptyList()) } }
        val w = rule.onRoot().fetchSemanticsNode().size.width.toFloat()
        rule.mainClock.autoAdvance = false
        rule.onRoot().performTouchInput { down(androidx.compose.ui.geometry.Offset(w * 0.165f, 170f)) }
        rule.mainClock.advanceTimeBy(700)
        rule.onRoot().performTouchInput { moveTo(androidx.compose.ui.geometry.Offset(w * 0.12f, 400f)) }
        rule.mainClock.advanceTimeBy(100)
        rule.onRoot().performTouchInput { moveTo(androidx.compose.ui.geometry.Offset(10f, 900f)) }
        rule.mainClock.advanceTimeBy(1200)
        rule.onRoot().captureRoboImage("screenshots/drag-carried.png")
        rule.onRoot().performTouchInput { moveTo(androidx.compose.ui.geometry.Offset(w * 0.5f, 700f)) }
        rule.mainClock.advanceTimeBy(300)
        rule.onRoot().captureRoboImage("screenshots/drag-carried2.png")
        rule.onRoot().performTouchInput { up() }
        rule.mainClock.advanceTimeBy(500)
        rule.onRoot().captureRoboImage("screenshots/drag-dropped.png")
    }

    /** «Чёрный» text on the owner's kind of wallpaper (a bright photo), home and settings. */
    @Test fun inkDark() {
        val dark = Ink(Color(0xFF1B1F24), Color(0x59FFFFFF))
        rule.setContent { Frame(sky = true, tint = 0.25f, ink = dark) { HomeContent(page = 1) } }
        rule.onRoot().captureRoboImage("screenshots/ink-dark-home.png")
    }

    @Test fun settingsSky() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        rule.setContent { Frame(sky = true, tint = 0.25f) { SettingsOverlay(SettingsUi(prefs, emptyMap(), emptyList(), true, {}, {}, {}, {})) } }
        rule.onRoot().captureRoboImage("screenshots/settings-sky.png")
    }

    @Test fun settingsSkyDark() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val dark = Ink(Color(0xFF1B1F24), Color(0x59FFFFFF))
        rule.setContent { Frame(sky = true, tint = 0.25f, ink = dark) { SettingsOverlay(SettingsUi(prefs, emptyMap(), emptyList(), true, {}, {}, {}, {})) } }
        rule.onRoot().captureRoboImage("screenshots/settings-sky-dark.png")
    }

    /** Search: «Отмена» beside the field; pulling the list down or tapping beside closes it. */
    @Test fun search() {
        rule.setContent { Frame { HomeContent(); com.aaideas.launcher.ui.SearchOverlay(layout.favourites + layout.rest, icons, emptyMap(), 60.dp, { _, _ -> }, { _, _ -> }, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/search.png")
    }

    /** The clock panel (4×2): plain dial, a second city, charge and the three switches. */
    @Test fun panelWide() {
        val placed = listOf(PlacedWidget(listOf(-(16 + 9)), 1, com.aaideas.launcher.data.WidgetSize.WIDE))
        rule.setContent { Frame(sky = true) { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/panel-wide.png")
    }

    @Test fun panelNight() {
        val placed = listOf(PlacedWidget(listOf(-(16 + 9)), 1, com.aaideas.launcher.data.WidgetSize.WIDE))
        rule.setContent { Frame(WallpaperKind.NIGHT) { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/panel-night.png")
    }

    @Test fun panelLarge() {
        val placed = listOf(PlacedWidget(listOf(-(16 + 9)), 1, com.aaideas.launcher.data.WidgetSize.LARGE))
        rule.setContent { Frame(sky = true) { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/panel-large.png")
    }

    /** One small widget with icons beside it: the icons keep the usual spacing. */
    @Test fun noteBesideIcons() {
        val placed = listOf(PlacedWidget(listOf(-(16 + 4)), 1, com.aaideas.launcher.data.WidgetSize.SMALL))
        rule.setContent { Frame(WallpaperKind.NIGHT) { HomeContent(page = 1, widgets = placed) } }
        rule.onRoot().captureRoboImage("screenshots/note-beside-icons.png")
    }

    @Test fun widgetMenu() {
        rule.setContent {
            Frame {
                HomeContent()
                com.aaideas.launcher.ui.WidgetMenuOverlay(
                    com.aaideas.launcher.data.WidgetSize.SMALL, {}, true, true, false, {}, {}, {}, {}, {}, {}, onStack = {},
                )
            }
        }
        rule.onRoot().captureRoboImage("screenshots/widget-menu.png")
    }

    @Test fun mediaSources() {
        rule.setContent {
            Frame {
                HomeContent()
                com.aaideas.launcher.ui.MediaSourcesOverlay(listOf(apps[7], apps[9], apps[2]), icons, emptyMap(), apps[7].packageName, {}, {})
            }
        }
        rule.onRoot().captureRoboImage("screenshots/media-sources.png")
    }

    /** «Убрать двойные уведомления»: the explanation card and the apps the island has shown. */
    @Test fun doubles() = doublesShot("doubles.png")
    @Test @Config(qualifiers = "az-w412dp-h892dp-xxhdpi") fun doublesAz() = doublesShot("doubles-az.png")
    @Test @Config(qualifiers = "en-w412dp-h892dp-xxhdpi") fun doublesEn() = doublesShot("doubles-en.png")
    @Test fun doublesEmpty() {
        rule.setContent { Frame { com.aaideas.launcher.ui.DoublesOverlay(emptyList(), true, {}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/doubles-empty.png")
    }

    private fun doublesShot(name: String) {
        val list = listOf(7 to false, 9 to true, 2 to false, 4 to false).map { (i, f) ->
            com.aaideas.launcher.ui.DoubleApp(apps[i].packageName, apps[i].label, icons[apps[i].key], null, f)
        }
        rule.setContent { Frame { com.aaideas.launcher.ui.DoublesOverlay(list, true, {}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/$name")
    }

    @Test fun settingsDoubles() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { SettingsOverlay(SettingsUi(prefs, previews, emptyList(), false, {}, {}, {}, {}, maxHz = 120)) } }
        rule.onNodeWithText("Убрать двойные уведомления").performScrollTo()
        rule.onRoot().captureRoboImage("screenshots/settings-doubles.png")
    }

    private fun art(): androidx.compose.ui.graphics.ImageBitmap = Bitmap.createBitmap(120, 120, Bitmap.Config.ARGB_8888).apply {
        val c = Canvas(this); val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.shader = android.graphics.LinearGradient(0f, 0f, 120f, 120f, 0xFFB45309.toInt(), 0xFF7C2D12.toInt(), android.graphics.Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, 120f, 120f, p)
        p.shader = null; p.color = 0x55FFFFFF; c.drawCircle(60f, 60f, 34f, p)
    }.asImageBitmap()

    private val demoMusic get() = IslandContent.Music(com.aaideas.launcher.data.Live.Media("Bayati Shiraz", "Alim Qasımov", null, true, "p.music", null))

    @Test fun island() {
        var step by mutableIntStateOf(0)
        val shots = listOf(
            IslandDemo(demoMusic, false, art()),
            IslandDemo(demoMusic, true, art()),
            IslandDemo(IslandContent.Timer(com.aaideas.launcher.data.Live.Running("Таймер", "", System.currentTimeMillis() + 272_000, true, "p.clock", null)), false),
            IslandDemo(IslandContent.Call(com.aaideas.launcher.data.Live.Running("Мама", "", System.currentTimeMillis() - 95_000, false, "p.phone", null)), true),
            IslandDemo(IslandContent.Charging(64), true),
            IslandDemo(IslandContent.Notice(com.aaideas.launcher.data.Live.Note("k", "p.mail", "Leyla", "Axşam görüşürük? Saat 7-də kafedə olacam", null, 0L, null)), true),
            // Redmi 8-style waterdrop at the top centre (about 74 × 28 dp), closed and open.
            IslandDemo(demoMusic, false, art(), cutoutDp = listOf(169f, 0f, 243f, 28f)),
            IslandDemo(IslandContent.Charging(64), false, cutoutDp = listOf(169f, 0f, 243f, 28f)),
            IslandDemo(demoMusic, true, art(), cutoutDp = listOf(169f, 0f, 243f, 28f)),
            // A hole on the left (some Samsung and Honor phones).
            IslandDemo(demoMusic, false, art(), cutoutDp = listOf(30f, 10f, 56f, 36f)),
        )
        rule.setContent { Frame { HomeContent(); key(step) { DynamicIsland({}, {}, shots[step]) } } }
        for (i in shots.indices) {
            step = i
            rule.waitForIdle()
            rule.mainClock.advanceTimeBy(1500)
            rule.onRoot().captureRoboImage("screenshots/island-$i.png")
        }
    }

    /** Music and a stopwatch at once: one pill (cover left, time right), and both in the open card. */
    @Test fun islandDuo() {
        val m = com.aaideas.launcher.data.Live.Media("Bayati Shiraz", "Alim Qasımov", null, true, "p.music", null, duration = 215_000, position = 84_000)
        val r = com.aaideas.launcher.data.Live.Running("Секундомер", "", System.currentTimeMillis() - 754_000, false, "p.clock", null)
        var open by androidx.compose.runtime.mutableStateOf(false)
        rule.setContent { Frame { HomeContent(); key(open) { DynamicIsland({}, {}, IslandDemo(IslandContent.Duo(r, false, m), open, art(), cutoutDp = listOf(190f, 8f, 222f, 40f))) } } }
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("screenshots/island-duo.png")
        open = true
        rule.waitForIdle(); rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("screenshots/island-duo-open.png")
    }

    /** Closing: one shape shrinking back into the pill, frame by frame. */
    @Test fun islandClosing() {
        val m = IslandContent.Music(com.aaideas.launcher.data.Live.Media("Bayati Shiraz", "Alim Qasımov", null, true, "p.music", null, duration = 215_000, position = 84_000))
        rule.mainClock.autoAdvance = false
        rule.setContent { Frame { HomeContent(); DynamicIsland({}, {}, IslandDemo(m, null, art(), cutoutDp = listOf(190f, 8f, 222f, 40f))) } }
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().performTouchInput { click(androidx.compose.ui.geometry.Offset(206.dp.toPx(), 30.dp.toPx())) }
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().performTouchInput { click(androidx.compose.ui.geometry.Offset(206.dp.toPx(), 30.dp.toPx())) }
        for (t in listOf(0, 60, 120, 180, 260, 400)) {
            rule.mainClock.advanceTimeBy(if (t == 0) 16 else 60L.coerceAtMost(t.toLong()))
            rule.onRoot().captureRoboImage("screenshots/island-closing-$t.png")
        }
    }

    /** The open island with music: the seek bar between the track and the buttons. */
    @Test fun islandSeek() {
        val m = IslandContent.Music(com.aaideas.launcher.data.Live.Media("Bayati Shiraz", "Alim Qasımov", null, false, "p.music", null, duration = 215_000, position = 84_000))
        rule.setContent { Frame { HomeContent(); DynamicIsland({}, {}, IslandDemo(m, true, art())) } }
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("screenshots/island-seek.png")
    }

    /** A tap just under the closed pill opens it (the status bar takes taps over the camera). */
    @Test fun islandTapBelow() {
        val m = IslandContent.Music(com.aaideas.launcher.data.Live.Media("Bayati Shiraz", "Alim Qasımov", null, true, "p.music", null, duration = 215_000, position = 84_000))
        rule.setContent { Frame { HomeContent(); DynamicIsland({}, {}, IslandDemo(m, null, art(), cutoutDp = listOf(190f, 8f, 222f, 40f))) } }
        rule.mainClock.advanceTimeBy(1500)
        // 206 dp is the camera's centre; 40 dp its bottom; the pill ends ~4 dp lower; tap 15 dp under it.
        rule.onRoot().performTouchInput { click(androidx.compose.ui.geometry.Offset(206.dp.toPx(), 60.dp.toPx())) }
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("screenshots/island-tap-below.png")
    }

    /** While the island shows something, it takes the status bar's place: time and battery beside it. */
    /** A hole reported from the screen's top edge down (as many phones do): the pill still has a margin above. */
    @Test fun islandStatusEdge() {
        rule.setContent { Frame { HomeContent(); com.aaideas.launcher.ui.IslandStatus(1795711200000L, darkText = true); DynamicIsland({}, {}, IslandDemo(demoMusic, false, art(), cutoutDp = listOf(193f, 0f, 219f, 40f))) } }
        rule.onRoot().captureRoboImage("screenshots/island-status-edge.png")
    }

    @Test fun islandStatus() {
        rule.setContent { Frame { HomeContent(); com.aaideas.launcher.ui.IslandStatus(1795711200000L, darkText = true); DynamicIsland({}, {}, IslandDemo(demoMusic, false, art(), cutoutDp = listOf(190f, 8f, 222f, 40f))) } }
        rule.mainClock.advanceTimeBy(1500)
        rule.onRoot().captureRoboImage("screenshots/island-status.png")
    }

    /** Long press on the clock: only the clock's settings. */
    @Test fun clockEdit() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { com.aaideas.launcher.ui.StyleOverlay(com.aaideas.launcher.ui.StyleUi(prefs, previews, true, {}, {}, now = clockNow, clockOnly = true)) } }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("screenshots/clock-edit.png")
    }

    private val calWidgets = listOf(
        PlacedWidget(listOf(-(16 * 3 + 6)), 1, com.aaideas.launcher.data.WidgetSize.SMALL),
        PlacedWidget(listOf(-(16 * 4 + 6)), 1, com.aaideas.launcher.data.WidgetSize.SMALL),
        PlacedWidget(listOf(-(16 * 5 + 6)), 1, com.aaideas.launcher.data.WidgetSize.WIDE),
    )

    /** Calendar: month on a 2×2, today on a 2×2, month on a 4×2 (chosen in the long-press menu). */
    @Test fun calendarViews() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        com.aaideas.launcher.data.WidgetOptions.set(ctx, -(16 * 3 + 6), "MONTH")
        com.aaideas.launcher.data.WidgetOptions.set(ctx, -(16 * 5 + 6), "MONTH")
        rule.setContent { Frame { HomeContent(page = HOME_PAGE + 1, widgets = calWidgets) } }
        rule.onRoot().captureRoboImage("screenshots/calendar-views.png")
    }

    /** The long-press menu of a calendar and of a player: their own choices under the sizes. */
    @Test fun widgetMenuOptions() {
        rule.setContent {
            Frame {
                HomeContent()
                com.aaideas.launcher.ui.WidgetMenuOverlay(
                    com.aaideas.launcher.data.WidgetSize.SMALL, {}, true, true, false, {}, {}, {}, {}, {}, {},
                    options = widgetOptions(-(16 * 3 + 6), com.aaideas.launcher.data.WidgetSize.SMALL),
                )
            }
        }
        rule.onRoot().captureRoboImage("screenshots/widget-menu-calendar.png")
    }

    @Test fun widgetMenuPlayer() {
        rule.setContent {
            Frame {
                HomeContent()
                com.aaideas.launcher.ui.WidgetMenuOverlay(
                    com.aaideas.launcher.data.WidgetSize.WIDE, {}, true, true, false, {}, {}, {}, {}, {}, {},
                    options = widgetOptions(-(16 * 6 + 2), com.aaideas.launcher.data.WidgetSize.WIDE),
                )
            }
        }
        rule.onRoot().captureRoboImage("screenshots/widget-menu-player.png")
    }

    /** Drag and drop: the held widget lifts and follows the finger. */
    @Test fun widgetDrag() {
        com.aaideas.launcher.ui.WidgetDrag.start(-(16 * 4 + 6))
        com.aaideas.launcher.ui.WidgetDrag.move(-260f, 420f)
        rule.setContent { Frame { HomeContent(page = HOME_PAGE + 1, widgets = calWidgets) } }
        rule.onRoot().captureRoboImage("screenshots/widget-drag.png")
        com.aaideas.launcher.ui.WidgetDrag.onDrop = null
        com.aaideas.launcher.ui.WidgetDrag.end()
    }

    /** Long press on the clock: sizes, style, move. */
    @Test fun clockMenu() {
        rule.setContent { Frame { HomeContent(); com.aaideas.launcher.ui.ClockMenuOverlay(100, {}, false, true, {}, {}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/clock-menu.png")
    }

    /** The clock moved down a row: icons fill the space above it. */
    @Test fun clockMoved() {
        rule.setContent { Frame { HomeContent(clockAt = 2) } }
        rule.onRoot().captureRoboImage("screenshots/clock-moved.png")
    }

    /** A widget dropped on an odd column stays there. */
    @Test fun widgetDroppedOdd() {
        val dropped = listOf(calWidgets[0], calWidgets[1].copy(at = 2 * 4 + 1), calWidgets[2])
        rule.setContent { Frame { HomeContent(page = HOME_PAGE + 1, widgets = dropped) } }
        rule.onRoot().captureRoboImage("screenshots/widget-dropped-odd.png")
    }

    /** After a drop: the widget keeps the spot it was put in, the icons flow around it. */
    @Test fun widgetDropped() {
        val dropped = listOf(calWidgets[0], calWidgets[1].copy(at = 3 * 4 + 0), calWidgets[2])
        rule.setContent { Frame { HomeContent(page = HOME_PAGE + 1, widgets = dropped) } }
        rule.onRoot().captureRoboImage("screenshots/widget-dropped.png")
    }

    @Test @Config(qualifiers = "az-w412dp-h892dp-xxhdpi") fun settingsAz() = settingsShot("settings-az.png")
    @Test @Config(qualifiers = "en-w412dp-h892dp-xxhdpi") fun settingsEn() = settingsShot("settings-en.png")

    private fun settingsShot(name: String) {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { SettingsOverlay(SettingsUi(prefs, previews, emptyList(), false, {}, {}, {}, {}, maxHz = 120)) } }
        rule.onRoot().captureRoboImage("screenshots/$name")
    }

    /** New settings sections: island and smoothness. */
    @Test fun settingsIsland() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { SettingsOverlay(SettingsUi(prefs, previews, emptyList(), false, {}, {}, {}, {}, maxHz = 120)) } }
        rule.onNodeWithText("Замерить плавность и батарею").performScrollTo()
        rule.onRoot().captureRoboImage("screenshots/settings-island.png")
    }

    /** Layout of the result card (numbers here are placeholders, the real ones come from the phone). */
    @Test fun benchResult() {
        val r = listOf(
            Bench.Result(Bench.Phase(Bench.Mode.LIQUID, 120), 960, 8.0, 5.1, 7.9, 0.8, 412),
            Bench.Result(Bench.Phase(Bench.Mode.PLAIN, 120), 960, 8.0, 4.2, 6.5, 0.4, 388),
            Bench.Result(Bench.Phase(Bench.Mode.OFF, 120), 960, 8.0, 3.6, 5.8, 0.2, 371),
            Bench.Result(Bench.Phase(Bench.Mode.LIQUID, 60), 480, 8.0, 5.0, 7.7, 0.0, 341),
            Bench.Result(Bench.Phase(Bench.Mode.PLAIN, 60), 480, 8.0, 4.1, 6.4, 0.0, 330),
        )
        rule.setContent { Frame { HomeContent(); BenchResultOverlay(r, false, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/bench-result.png")
    }

    @Test fun widgetPicker() {
        fun preview(c: Long, w: Int, h: Int) = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply {
            val cv = Canvas(this); val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = c.toInt() }
            cv.drawRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), 40f, 40f, p)
            p.color = 0x88FFFFFF.toInt(); cv.drawRoundRect(RectF(30f, 30f, w * 0.6f, 70f), 20f, 20f, p)
        }.asImageBitmap()
        val choices = listOf(
            WidgetChoice(null, "Заметки", "Список", preview(0xFFF4E7B5, 520, 260), "4×2"),
            WidgetChoice(null, "Заметки", "Одна заметка", preview(0xFFF4E7B5, 260, 260), "2×2"),
            WidgetChoice(null, "Музыка", "Плеер", preview(0xFF1F2937, 520, 130), "4×1"),
        )
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val glass = com.aaideas.launcher.data.WidgetRepository(ctx).glassChoices()
        rule.setContent { Frame { HomeContent(); WidgetPickerOverlay(glass + choices, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/widget-picker.png")
    }

    /** One app's page in the gallery: its widgets to swipe through, at real size, and «Добавить». */
    @Test fun widgetPickerApp() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val glass = com.aaideas.launcher.data.WidgetRepository(ctx).glassChoices()
        val first = glass[1]
        rule.setContent { Frame { HomeContent(); WidgetPickerOverlay(glass, {}, {}, startApp = first.appLabel + "\u0000" + first.label) } }
        rule.onRoot().captureRoboImage("screenshots/widget-picker-app.png")
    }

    /**
     * The real icon processor on icons built like the ones from the owner's phone:
     * a black adaptive icon, a full-picture legacy icon, a white-background icon and one
     * with a themed (monochrome) layer. Top row: original, bottom row: on glass.
     */
    @Test fun iconProcessing() {
        val size = 216
        fun bmp(draw: (Canvas, Paint) -> Unit) = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).apply {
            draw(Canvas(this), Paint(Paint.ANTI_ALIAS_FLAG))
        }
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        fun d(b: Bitmap) = android.graphics.drawable.BitmapDrawable(res, b)
        val big = size * 3 / 2 // adaptive layers are 108dp for a 72dp icon
        fun layer(draw: (Canvas, Paint) -> Unit) = Bitmap.createBitmap(big, big, Bitmap.Config.ARGB_8888).apply { draw(Canvas(this), Paint(Paint.ANTI_ALIAS_FLAG)) }
        val black = android.graphics.drawable.AdaptiveIconDrawable(
            android.graphics.drawable.ColorDrawable(0xFF000000.toInt()),
            d(layer { c, p -> p.color = 0xFFFFFFFF.toInt(); c.drawCircle(big / 2f, big / 2f, big * 0.16f, p); p.color = 0xFFE11D48.toInt(); c.drawCircle(big / 2f, big / 2f, big * 0.07f, p) }),
        )
        val picture = d(bmp { c, p ->
            p.shader = android.graphics.LinearGradient(0f, 0f, size.toFloat(), size.toFloat(), 0xFF7C3AED.toInt(), 0xFFF97316.toInt(), android.graphics.Shader.TileMode.CLAMP)
            c.drawRoundRect(RectF(0f, 0f, size.toFloat(), size.toFloat()), 50f, 50f, p)
            p.shader = null; p.color = 0xFFFFFFFF.toInt(); p.style = Paint.Style.STROKE; p.strokeWidth = 16f
            c.drawRoundRect(RectF(size * 0.28f, size * 0.28f, size * 0.72f, size * 0.72f), 34f, 34f, p)
            p.style = Paint.Style.FILL; c.drawCircle(size * 0.5f, size * 0.5f, size * 0.09f, p)
        })
        val white = android.graphics.drawable.AdaptiveIconDrawable(
            android.graphics.drawable.ColorDrawable(0xFFFFFFFF.toInt()),
            d(layer { c, p -> p.color = 0xFF1A73E8.toInt(); c.drawRect(big * 0.36f, big * 0.36f, big * 0.64f, big * 0.64f, p) }),
        )
        val green = android.graphics.drawable.AdaptiveIconDrawable(
            android.graphics.drawable.ColorDrawable(0xFF0F9D58.toInt()),
            d(layer { c, p -> p.color = 0xFFFFFFFF.toInt(); val path = android.graphics.Path().apply { moveTo(big * 0.4f, big * 0.34f); lineTo(big * 0.68f, big * 0.5f); lineTo(big * 0.4f, big * 0.66f); close() }; c.drawPath(path, p) }),
        )
        val list = listOf("Чёрный фон" to black, "Картинка" to picture, "Белый фон" to white, "Зелёный" to green)
        val processed = list.map { (_, dr) -> IconProcessor.process(dr, size) }
        rule.setContent {
            Frame {
                Column(Modifier.fillMaxSize().padding(top = 120.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(28.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(26.dp)) {
                        for ((_, dr) in list) Image(dr.toBitmap(size, size).asImageBitmap(), null, Modifier.size(64.dp))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(26.dp)) {
                        for ((i, p) in processed.withIndex()) GlassAppIcon(p, list[i].first, 64.dp, null, Modifier)
                    }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/icons.png")
    }

    /**
     * The owner's own icons (never committed): set ICON_LAB to a folder of exported layers
     * (one folder per app with bg/fg/mono/full.png, visible 72 dp part) and ICON_OUT to where the
     * sheets go. Each sheet: originals above, the launcher's glass icons below. Skipped otherwise.
     */
    @Test fun iconLab() {
        val dir = System.getenv("ICON_LAB")?.let { java.io.File(it) }?.takeIf { it.isDirectory } ?: return
        val out = System.getenv("ICON_OUT") ?: return
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        fun layer(f: java.io.File): android.graphics.drawable.Drawable? {
            if (!f.exists()) return null
            val b = android.graphics.BitmapFactory.decodeFile(f.path) ?: return null
            // Back to a full 108 dp layer: the exported 72 dp part in the middle.
            val pad = b.width / 4
            val big = Bitmap.createBitmap(b.width + pad * 2, b.height + pad * 2, Bitmap.Config.ARGB_8888)
            Canvas(big).drawBitmap(b, pad.toFloat(), pad.toFloat(), null)
            return android.graphics.drawable.BitmapDrawable(res, big)
        }
        val low = System.getenv("ICON_LOW")?.toIntOrNull()
        val apps = dir.listFiles()!!.filter { it.isDirectory }.sortedBy { it.name }
        val items = apps.map { a ->
            val full = android.graphics.BitmapFactory.decodeFile(java.io.File(a, "full.png").path)
            val bg = layer(java.io.File(a, "bg.png")); val fg = layer(java.io.File(a, "fg.png"))
            val d: android.graphics.drawable.Drawable = if (low != null) android.graphics.drawable.BitmapDrawable(res, Bitmap.createScaledBitmap(full, low, low, true))
                else if (bg != null && fg != null) android.graphics.drawable.AdaptiveIconDrawable(bg, fg, layer(java.io.File(a, "mono.png")))
                else android.graphics.drawable.BitmapDrawable(res, full)
            Triple(a.name, (if (low != null) Bitmap.createScaledBitmap(full, low, low, true) else full).asImageBitmap(), IconProcessor.process(d, 216))
        }
        val sheets = items.chunked(24)
        var sheet by mutableIntStateOf(0)
        rule.setContent {
            val chunk = sheets[sheet]
                Frame(WallpaperKind.NIGHT, sky = System.getenv("ICON_SKY") != null, tint = System.getenv("ICON_TINT")?.toFloatOrNull() ?: 0.9f) {
                    Column(Modifier.fillMaxSize().padding(top = 40.dp, start = 12.dp, end = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        for (row in chunk.chunked(6)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { for (it in row) Image(it.second, null, Modifier.size(54.dp).clip(RoundedCornerShape(30)), filterQuality = androidx.compose.ui.graphics.FilterQuality.Low) }
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { for (it in row) GlassAppIcon(it.third, "", 54.dp, null, Modifier) }
                        }
                    }
                }
        }
        for (i in sheets.indices) {
            sheet = i; rule.waitForIdle()
            rule.onRoot().captureRoboImage("$out/lab-$i.png")
        }
    }

    /**
     * Icons that 0.1 showed as plain pictures on the owner's phone (cut from their screenshot):
     * top row as they were, bottom row what 0.2 makes of them.
     */
    @Test fun realPictureIcons() {
        val dir = java.io.File(javaClass.classLoader!!.getResource("real-icons")!!.toURI())
        val files = dir.listFiles()!!.filter { f -> listOf("38-0-0", "abb", "aliexpress", "araz", "birbank", "birmarket").any { f.name.endsWith("-$it.png") } }.sortedBy { it.name }
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        val originals = files.map { android.graphics.BitmapFactory.decodeFile(it.path) }
        val processed = originals.map { IconProcessor.process(android.graphics.drawable.BitmapDrawable(res, Bitmap.createScaledBitmap(it, 216, 216, true)), 216) }
        rule.setContent {
            Frame {
                Column(Modifier.fillMaxSize().padding(top = 120.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(28.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) { for (b in originals) Image(b.asImageBitmap(), null, Modifier.size(52.dp)) }
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) { for (p in processed) GlassAppIcon(p, "", 52.dp, null, Modifier) }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/real-icons.png")
    }

    /**
     * Icons built like the ones that went wrong in 0.2 on the owner's phone:
     * a solid block as the "monochrome" layer (Azercell, Azərişıq), a colour picture as the
     * monochrome layer (Araz), a purple card on white (atb360), a pale background (4PDA, Camera),
     * a many-coloured logo on white (Sketch). Top row: original, bottom row: 0.3.
     */
    @Test fun hardIcons() {
        val big = 324
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        fun layer(draw: (Canvas, Paint) -> Unit) = android.graphics.drawable.BitmapDrawable(res,
            Bitmap.createBitmap(big, big, Bitmap.Config.ARGB_8888).apply { draw(Canvas(this), Paint(Paint.ANTI_ALIAS_FLAG)) })
        fun color(c: Long) = android.graphics.drawable.ColorDrawable(c.toInt())
        fun text(c: Canvas, p: Paint, t: String, size: Float, col: Long, y: Float = big / 2f + size / 3) {
            p.color = col.toInt(); p.textSize = size; p.isFakeBoldText = true; p.textAlign = Paint.Align.CENTER; c.drawText(t, big / 2f, y, p)
        }
        val m = big / 2f
        // Azercell-like: purple background, white card with the purple logo, card copied as "monochrome".
        val card = layer { c, p -> p.color = 0xFFFFFFFF.toInt(); c.drawRect(m - 70, m - 70, m + 70, m + 70, p); p.color = 0xFF5B2C8F.toInt(); c.drawCircle(m, m, 38f, p); p.color = 0xFFFFFFFF.toInt(); c.drawCircle(m, m, 20f, p) }
        val azercell = android.graphics.drawable.AdaptiveIconDrawable(color(0xFF5B2C8F), card, card)
        // Araz-like: white background, green/orange word, the same picture as "monochrome".
        val word = layer { c, p -> text(c, p, "araz", 62f, 0xFF4CAF50); text(c, p, "15", 40f, 0xFFF57C00, m + 60) }
        val araz = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), word, word)
        // atb360-like: white background, purple rounded card with white text.
        val atb = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), layer { c, p ->
            p.color = 0xFF6D28D9.toInt(); c.drawRoundRect(RectF(m - 72, m - 60, m + 72, m + 60), 26f, 26f, p)
            text(c, p, "atb", 50f, 0xFFFFFFFF, m - 4); text(c, p, "360", 40f, 0xFFFFFFFF, m + 40)
        }, null)
        // 4PDA-like: pale blue-grey background, white "4".
        val pale = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFC9D6E8), layer { c, p -> text(c, p, "4", 130f, 0xFFFFFFFF) }, null)
        // Sketch-like: white background, many-coloured fan.
        val fan = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), layer { c, p ->
            val cols = longArrayOf(0xFFE53935, 0xFFFB8C00, 0xFFFDD835, 0xFF43A047, 0xFF1E88E5, 0xFF8E24AA)
            for ((i, col) in cols.withIndex()) {
                p.color = col.toInt()
                c.drawArc(RectF(m - 80, m - 70, m + 80, m + 90), 200f + i * 23.3f, 23.3f, true, p)
            }
            p.color = 0xFF333333.toInt(); c.drawRect(m - 22, m + 10, m + 22, m + 60, p)
        }, null)
        val list = listOf(azercell, araz, atb, pale, fan)
        val processed = list.map { IconProcessor.process(it, 216) }
        rule.setContent {
            Frame {
                Column(Modifier.fillMaxSize().padding(top = 120.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(28.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        for (d in list) Image(d.toBitmap(216, 216).asImageBitmap(), null, Modifier.size(56.dp).clip(RoundedCornerShape(30)))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) { for (p in processed) GlassAppIcon(p, "", 56.dp, null, Modifier) }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/hard-icons.png")
    }

    /**
     * Icons drawn like the owner's Google apps and a few others (Photos, Gmail, Chrome, Maps,
     * McDonald's, Instagram): top row original, bottom row 0.4 with the colours kept in the glass.
     */
    @Test fun colourIcons() {
        val big = 324; val m = big / 2f
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        fun layer(draw: (Canvas, Paint) -> Unit) = android.graphics.drawable.BitmapDrawable(res,
            Bitmap.createBitmap(big, big, Bitmap.Config.ARGB_8888).apply { draw(Canvas(this), Paint(Paint.ANTI_ALIAS_FLAG)) })
        fun color(c: Long) = android.graphics.drawable.ColorDrawable(c.toInt())
        val R = 0xFFEA4335; val B = 0xFF4285F4; val G = 0xFF34A853; val Y = 0xFFFBBC04
        val photos = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), layer { c, p ->
            // four petals around the centre, Google colours
            for ((i, col) in longArrayOf(R, Y, G, B).withIndex()) {
                p.color = col.toInt()
                c.save(); c.rotate(i * 90f, m, m)
                c.drawArc(RectF(m - 64, m - 64, m, m), 90f, 180f, true, p)
                c.drawRect(m - 32, m - 64, m, m, p)
                c.restore()
            }
        }, null)
        val gmail = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), layer { c, p ->
            p.style = Paint.Style.STROKE; p.strokeWidth = 26f; p.strokeCap = Paint.Cap.ROUND
            p.color = B.toInt(); c.drawLine(m - 60, m + 50, m - 60, m - 40, p)
            p.color = G.toInt(); c.drawLine(m + 60, m + 50, m + 60, m - 40, p)
            p.color = R.toInt(); c.drawLine(m - 60, m - 40, m, m + 5, p); c.drawLine(m, m + 5, m + 60, m - 40, p)
            p.color = Y.toInt(); c.drawPoint(m + 60, m - 40, p)
        }, null)
        val chrome = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), layer { c, p ->
            for ((i, col) in longArrayOf(R, Y, G).withIndex()) { p.color = col.toInt(); c.drawArc(RectF(m - 70, m - 70, m + 70, m + 70), -150f + i * 120f, 120f, true, p) }
            p.color = 0xFFFFFFFF.toInt(); c.drawCircle(m, m, 32f, p); p.color = B.toInt(); c.drawCircle(m, m, 24f, p)
        }, null)
        val maps = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFFFFFFF), layer { c, p ->
            p.color = G.toInt(); c.drawCircle(m, m - 18, 50f, p)
            p.color = B.toInt(); c.drawRect(m - 50, m - 18, m, m + 10, p)
            p.color = R.toInt(); c.drawCircle(m + 18, m - 40, 22f, p)
            p.color = Y.toInt(); val path = android.graphics.Path().apply { moveTo(m - 30, m + 20); lineTo(m + 30, m + 20); lineTo(m, m + 70); close() }; c.drawPath(path, p)
            p.color = 0xFFFFFFFF.toInt(); c.drawCircle(m, m - 18, 16f, p)
        }, null)
        val mcd = android.graphics.drawable.AdaptiveIconDrawable(color(0xFFDA291C), layer { c, p ->
            p.color = 0xFFFFC72C.toInt(); p.style = Paint.Style.STROKE; p.strokeWidth = 22f
            c.drawArc(RectF(m - 70, m - 50, m, m + 110), 180f, 180f, false, p); c.drawArc(RectF(m, m - 50, m + 70, m + 110), 180f, 180f, false, p)
        }, null)
        val insta = android.graphics.drawable.AdaptiveIconDrawable(android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.BL_TR, intArrayOf(0xFFFEDA75.toInt(), 0xFFD62976.toInt(), 0xFF4F5BD5.toInt())), layer { c, p ->
            p.color = 0xFFFFFFFF.toInt(); p.style = Paint.Style.STROKE; p.strokeWidth = 14f
            c.drawRoundRect(RectF(m - 56, m - 56, m + 56, m + 56), 30f, 30f, p); c.drawCircle(m, m, 26f, p)
        }, null)
        val list = listOf(photos, gmail, chrome, maps, mcd, insta)
        val processed = list.map { IconProcessor.process(it, 216) }
        rule.setContent {
            Frame {
                Column(Modifier.fillMaxSize().padding(top = 120.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(28.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        for (d in list) Image(d.toBitmap(216, 216).asImageBitmap(), null, Modifier.size(52.dp).clip(RoundedCornerShape(30)))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) { for (p in processed) GlassAppIcon(p, "", 52.dp, null, Modifier) }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/colour-icons.png")
    }

    /** Plain glass tiles at fixed spots, plus the raw wallpaper, for the liquid-glass comparison. */
    @Test fun glassDemo() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        java.io.File("screenshots").mkdirs()
        java.io.FileOutputStream("screenshots/wall.png").use { Wallpaper.render(ctx, WallpaperKind.SEA, 1236, 2676).compress(Bitmap.CompressFormat.PNG, 100, it) }
        rule.setContent {
            Frame {
                Box(Modifier.fillMaxSize()) {
                    val d = 3f
                    @Composable fun tile(x: Int, y: Int, w: Int, h: Int, r: androidx.compose.ui.graphics.Shape) =
                        Box(Modifier.offset((x / d).dp, (y / d).dp).size((w / d).dp, (h / d).dp).glass(r))
                    tile(66, 300, 1104, 480, RoundedCornerShape(34.dp))
                    for (i in 0 until 4) tile(93 + i * 270, 900, 180, 180, RoundedCornerShape(30))
                    tile(66, 1200, 1104, 156, RoundedCornerShape(26.dp))
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/glass-plain.png")
    }

    @Test fun settingsStatusBar() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame { SettingsOverlay(SettingsUi(prefs, previews, emptyList(), false, {}, {}, {}, {})) } }
        rule.onNodeWithText("Чёрные").performScrollTo()
        rule.onRoot().captureRoboImage("screenshots/settings-statusbar.png")
    }

    /**
     * The owner's real icons (the zip from «Отправить значки для проверки»), when ICON_DIR points
     * to the unpacked folder; skipped otherwise. Writes a sheet: original next to the result.
     */
    @Test fun phoneIcons() {
        val dir = System.getenv("ICON_DIR")?.let { java.io.File(it) }?.takeIf { it.isDirectory } ?: return
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        fun png(f: java.io.File) = if (f.exists()) android.graphics.BitmapFactory.decodeFile(f.path) else null
        // Layers were saved showing only their visible middle; put them back at full layer size.
        fun layer(b: Bitmap?, fill: Boolean): android.graphics.drawable.Drawable? {
            b ?: return null
            val pad = b.width / 4
            val big = Bitmap.createBitmap(b.width + 2 * pad, b.height + 2 * pad, Bitmap.Config.ARGB_8888)
            val c = Canvas(big)
            if (fill) c.drawBitmap(b, android.graphics.Rect(0, 0, b.width, b.height), android.graphics.Rect(0, 0, big.width, big.height), Paint(Paint.FILTER_BITMAP_FLAG))
            c.drawBitmap(b, pad.toFloat(), pad.toFloat(), null)
            return android.graphics.drawable.BitmapDrawable(res, big)
        }
        val apps = dir.listFiles()!!.filter { it.isDirectory }.sortedBy { it.name.lowercase() }
        val rows = apps.map { a ->
            val full = png(java.io.File(a, "full.png"))!!
            val bg = png(java.io.File(a, "bg.png")); val fg = png(java.io.File(a, "fg.png")); val mono = png(java.io.File(a, "mono.png"))
            val d: android.graphics.drawable.Drawable = if (fg != null || bg != null)
                android.graphics.drawable.AdaptiveIconDrawable(layer(bg, true), layer(fg, false), layer(mono, false))
            else android.graphics.drawable.BitmapDrawable(res, full)
            Triple(a.name, full, IconProcessor.process(d, 216))
        }
        val chunks = rows.chunked(30)
        val page = androidx.compose.runtime.mutableIntStateOf(0)
        rule.setContent {
                Frame {
                    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        for (line in chunks[page.intValue].chunked(3)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            for ((_, full, icon) in line) {
                                Image(full.asImageBitmap(), null, Modifier.size(48.dp).clip(RoundedCornerShape(30)))
                                GlassAppIcon(icon, "", 48.dp, null, Modifier)
                                Box(Modifier.size(4.dp))
                            }
                        }
                    }
                }
            }
        for (i in chunks.indices) {
            page.intValue = i
            rule.waitForIdle()
            rule.onRoot().captureRoboImage("screenshots/phone-icons-$i.png")
        }
    }

    // ------------------------------------------------ One design for every settings window (29.11)

    private fun styleShot(name: String, kind: WallpaperKind, clockOnly: Boolean = false, scrolled: Boolean = false) {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val prefs = Prefs(ctx)
        val previews = listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT).associateWith { Wallpaper.render(ctx, it, 124, 220).asImageBitmap() }
        rule.setContent { Frame(kind) {
            com.aaideas.launcher.ui.StyleOverlay(com.aaideas.launcher.ui.StyleUi(prefs, previews, true, {}, {}, listOf("pack.a" to "Delta Icons"), now = clockNow, clockOnly = clockOnly))
        } }
        if (scrolled) rule.onAllNodes(androidx.compose.ui.test.hasScrollAction())[0].performTouchInput { swipeUp(startY = bottom * 0.9f, endY = top + bottom * 0.1f, durationMillis = 600) }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("screenshots/design/$name.png")
    }

    @Test fun designSettingsLight() {
        val prefs = Prefs(ApplicationProvider.getApplicationContext())
        rule.setContent { Frame { SettingsOverlay(SettingsUi(prefs, emptyMap(), listOf(apps[3]), true, {}, {}, {}, {})) } }
        rule.onRoot().captureRoboImage("screenshots/design/01-settings-light.png")
    }
    @Test fun designSettingsDark() {
        val prefs = Prefs(ApplicationProvider.getApplicationContext())
        rule.setContent { Frame(WallpaperKind.NIGHT) { SettingsOverlay(SettingsUi(prefs, emptyMap(), listOf(apps[3]), true, {}, {}, {}, {})) } }
        rule.onRoot().captureRoboImage("screenshots/design/02-settings-dark.png")
    }
    @Test fun designStyleLight() = styleShot("03-style-light", WallpaperKind.SEA)
    @Test fun designStyleLightScrolled() = styleShot("04-style-light-2", WallpaperKind.SEA, scrolled = true)
    @Test fun designStyleDark() = styleShot("05-style-dark", WallpaperKind.NIGHT)
    @Test fun designStyleDarkScrolled() = styleShot("06-style-dark-2", WallpaperKind.NIGHT, scrolled = true)
    @Test fun designClockEdit() = styleShot("07-clock-editor", WallpaperKind.SEA, clockOnly = true)
    @Test fun designClockEditDark() = styleShot("08-clock-editor-dark", WallpaperKind.NIGHT, clockOnly = true)

    private fun dbl(kind: WallpaperKind, name: String) {
        val list = listOf(
            com.aaideas.launcher.ui.DoubleApp("p.msg", "Сообщения", icons[apps[1].key], null, true),
            com.aaideas.launcher.ui.DoubleApp("p.mail", "Почта", icons[apps[5].key], null, false),
        )
        rule.setContent { Frame(kind) { com.aaideas.launcher.ui.DoublesOverlay(list, true, {}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/$name.png")
    }
    @Test fun designDoubles() = dbl(WallpaperKind.SEA, "09-doubles-light")
    @Test fun designDoublesDark() = dbl(WallpaperKind.NIGHT, "10-doubles-dark")

    private fun menus(kind: WallpaperKind, tag: String) {
        rule.setContent { Frame(kind) {
            HomeContent()
            com.aaideas.launcher.ui.WidgetMenuOverlay(com.aaideas.launcher.data.WidgetSize.SMALL, {}, true, true, false, {}, {}, {}, {}, {}, {}, onStack = {})
        } }
        rule.onRoot().captureRoboImage("screenshots/design/11-widget-menu-$tag.png")
    }
    @Test fun designWidgetMenu() = menus(WallpaperKind.SEA, "light")
    @Test fun designWidgetMenuDark() = menus(WallpaperKind.NIGHT, "dark")
    @Test fun designClockMenu() {
        rule.setContent { Frame { HomeContent(); com.aaideas.launcher.ui.ClockMenuOverlay(100, {}, false, true, {}, {}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/12-clock-menu.png")
    }
    @Test fun designHomeMenu() {
        rule.setContent { Frame(WallpaperKind.NIGHT) { HomeContent(); com.aaideas.launcher.ui.HomeMenuOverlay({}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/13-home-menu.png")
    }
    @Test fun designAppMenu() {
        rule.setContent { Frame { HomeContent(); AppMenuOverlay(apps[7], Rect(939f, 1086f, 1119f, 1266f), icons[apps[7].key], null, 60.dp, emptyList(), {}, {}, {}, {}, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/14-app-menu.png")
    }
    @Test fun designSources() {
        rule.setContent { Frame(WallpaperKind.NIGHT) { HomeContent(); com.aaideas.launcher.ui.MediaSourcesOverlay(listOf(apps[7], apps[9], apps[2]), icons, emptyMap(), apps[7].packageName, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/15-player-sources.png")
    }
    @Test fun designPermission() {
        rule.setContent { Frame { HomeContent(); com.aaideas.launcher.ui.PermissionNote("Bluetooth", "Şüşə покажет заряд подключённых наушников и часов. Устройства вокруг не ищет.", {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/16-dialog.png")
    }
    @Test fun designBench() {
        val r = listOf(
            Bench.Result(Bench.Phase(Bench.Mode.LIQUID, 60), 480, 8.0, 5.0, 7.7, 0.0, 341),
            Bench.Result(Bench.Phase(Bench.Mode.PLAIN, 60), 480, 8.0, 4.1, 6.4, 0.0, 330),
        )
        rule.setContent { Frame(WallpaperKind.NIGHT) { HomeContent(); BenchResultOverlay(r, false, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/17-bench-dialog.png")
    }
    private fun picker(kind: WallpaperKind, name: String) {
        val glass = com.aaideas.launcher.data.WidgetRepository(ApplicationProvider.getApplicationContext()).glassChoices()
        val apps = listOf(WidgetChoice(null, "Заметки", "Список", null, "4×2"), WidgetChoice(null, "Музыка", "Плеер", null, "4×1"))
        rule.setContent { Frame(kind) { HomeContent(); WidgetPickerOverlay(glass + apps, {}, {}) } }
        rule.onRoot().captureRoboImage("screenshots/design/$name.png")
    }
    @Test fun designPicker() = picker(WallpaperKind.SEA, "18-widgets-light")
    @Test fun designPickerDark() = picker(WallpaperKind.NIGHT, "19-widgets-dark")

    /**
     * The system Camera and Clock icons. The Camera is drawn here like Google's (white tile, graphite
     * camera, blue lens, a themed silhouette with a ring), as adaptive layers through the engine.
     */
    @Test fun designIcons() {
        val res = ApplicationProvider.getApplicationContext<android.content.Context>().resources
        val L = 324
        fun layer(draw: (Canvas, Paint) -> Unit): android.graphics.drawable.Drawable {
            val b = Bitmap.createBitmap(L, L, Bitmap.Config.ARGB_8888)
            draw(Canvas(b), Paint(Paint.ANTI_ALIAS_FLAG))
            return android.graphics.drawable.BitmapDrawable(res, b)
        }
        val body = RectF(L * 0.30f, L * 0.38f, L * 0.70f, L * 0.66f)
        val bump = RectF(L * 0.42f, L * 0.33f, L * 0.58f, L * 0.40f)
        val bg = layer { c, p ->
            c.drawColor(android.graphics.Color.WHITE)
            p.color = 0xFF373A3F.toInt(); c.drawRoundRect(body, L * 0.03f, L * 0.03f, p); c.drawRoundRect(bump, L * 0.02f, L * 0.02f, p)
            p.color = 0xFF4A4D52.toInt(); c.drawRect(body.left, body.top + L * 0.02f, body.right, body.top + L * 0.08f, p)
        }
        val fg = layer { c, p ->
            p.color = android.graphics.Color.WHITE; c.drawCircle(L * 0.5f, L * 0.53f, L * 0.095f, p)
            p.color = 0xFF5490F4.toInt(); c.drawCircle(L * 0.5f, L * 0.53f, L * 0.075f, p)
        }
        val mono = layer { c, p ->
            p.color = android.graphics.Color.BLACK; c.drawRoundRect(body, L * 0.03f, L * 0.03f, p); c.drawRoundRect(bump, L * 0.02f, L * 0.02f, p)
            p.xfermode = android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR)
            p.style = Paint.Style.STROKE; p.strokeWidth = L * 0.02f; c.drawCircle(L * 0.5f, L * 0.53f, L * 0.085f, p)
        }
        val cam = IconProcessor.process(android.graphics.drawable.AdaptiveIconDrawable(bg, fg, mono), 216)
        val before = IconProcessor.process(android.graphics.drawable.AdaptiveIconDrawable(bg, fg, null), 216)
        rule.setContent {
            Frame {
                Column(Modifier.fillMaxSize().padding(40.dp), verticalArrangement = Arrangement.spacedBy(28.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                        GlassAppIcon(before, "Камера", 72.dp, null)
                        GlassAppIcon(cam, "Камера", 72.dp, null)
                        GlassAppIcon(icons[apps[16].key], "Часы", 72.dp, null, pkg = "com.google.android.deskclock")
                    }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/design/20-icons.png")
    }

    /**
     * Picture icons with no plain edge (owner, 30.11: Duolingo, Balatro, Heetch, Hoop Land, ABB
     * stood out as opaque stickers). Drawn here as look-alikes: the old look on top, the engine's
     * glass picture below, and ordinary glass icons in the last row for comparison.
     */
    @Test fun designPictureIcons() {
        val L = 216
        fun art(draw: (Canvas, Paint) -> Unit): Bitmap = Bitmap.createBitmap(L, L, Bitmap.Config.ARGB_8888).also { draw(Canvas(it), Paint(Paint.ANTI_ALIAS_FLAG)) }
        fun f(v: Float) = L * v
        val owl = art { c, p ->
            c.drawColor(0xFFFFC800.toInt())
            p.color = 0xFFFF9600.toInt(); p.style = Paint.Style.STROKE; p.strokeWidth = f(0.04f)
            c.drawLine(f(0.3f), f(0.0f), f(0.38f), f(0.2f), p); c.drawLine(f(0.7f), f(0.0f), f(0.62f), f(0.2f), p); p.style = Paint.Style.FILL
            p.color = 0xFFB5F0EE.toInt(); c.drawCircle(f(0.28f), f(0.45f), f(0.2f), p); c.drawCircle(f(0.72f), f(0.45f), f(0.2f), p)
            p.color = android.graphics.Color.WHITE; c.drawCircle(f(0.29f), f(0.47f), f(0.15f), p); c.drawCircle(f(0.71f), f(0.47f), f(0.15f), p)
            p.color = 0xFF3C2A20.toInt(); c.drawCircle(f(0.31f), f(0.48f), f(0.09f), p); c.drawCircle(f(0.69f), f(0.48f), f(0.09f), p)
            p.color = 0xFFFF86D0.toInt(); c.drawOval(RectF(f(0.42f), f(0.62f), f(0.58f), f(0.86f)), p)
            p.color = 0xFFFF9600.toInt(); c.drawOval(RectF(f(0.4f), f(0.56f), f(0.6f), f(0.66f)), p)
        }
        val cards = art { c, p ->
            p.shader = android.graphics.LinearGradient(0f, 0f, f(1f), f(1f), 0xFFE03030.toInt(), 0xFF1E4FB8.toInt(), android.graphics.Shader.TileMode.CLAMP)
            c.drawRect(0f, 0f, f(1f), f(1f), p); p.shader = null
            for ((dx, rot) in listOf(0.34f to -10f, 0.62f to 8f)) {
                c.save(); c.rotate(rot, f(dx), f(0.5f))
                p.color = android.graphics.Color.WHITE; c.drawRoundRect(RectF(f(dx - 0.16f), f(0.27f), f(dx + 0.16f), f(0.73f)), f(0.03f), f(0.03f), p)
                p.color = if (dx < 0.5f) 0xFFE0202A.toInt() else 0xFF2E7BEA.toInt(); c.drawCircle(f(dx), f(0.5f), f(0.07f), p)
                c.restore()
            }
        }
        val bands = art { c, p ->
            c.drawColor(0xFF026DF5.toInt()); p.color = android.graphics.Color.BLACK; c.drawRect(0f, 0f, f(1f), f(0.3f), p)
            p.color = android.graphics.Color.WHITE; p.textAlign = Paint.Align.CENTER; p.typeface = android.graphics.Typeface.DEFAULT_BOLD
            p.textSize = f(0.2f); c.drawText("Uber", f(0.5f), f(0.23f), p); p.textSize = f(0.5f); c.drawText("H.", f(0.5f), f(0.82f), p)
        }
        val pixel = art { c, p ->
            c.drawColor(0xFF8FD3F4.toInt()); val k = f(1f / 12)
            p.color = 0xFFF2F2F2.toInt(); for (i in 0 until 12) for (j in 0 until 12) if ((i * 7 + j * 3) % 5 == 0) c.drawRect(i * k, j * k, (i + 1) * k, (j + 1) * k, p)
            p.color = 0xFF2B2B2B.toInt(); c.drawRect(4 * k, 1 * k, 8 * k, 3 * k, p)
            p.color = 0xFF8D5524.toInt(); c.drawRect(4 * k, 3 * k, 8 * k, 6 * k, p)
            p.color = 0xFF1E1E1E.toInt(); c.drawRect(4 * k, 5 * k, 8 * k, 8 * k, p)
            p.color = 0xFFD9D9D9.toInt(); c.drawRect(3 * k, 8 * k, 9 * k, 12 * k, p)
            p.color = 0xFFC0661E.toInt(); c.drawCircle(7.5f * k, 9.5f * k, 1.6f * k, p)
        }
        val letters = art { c, p ->
            p.shader = android.graphics.LinearGradient(0f, 0f, 0f, f(1f), 0xFF2F6BFF.toInt(), 0xFF1A3FD0.toInt(), android.graphics.Shader.TileMode.CLAMP)
            c.drawRect(0f, 0f, f(1f), f(1f), p); p.shader = null
            p.color = android.graphics.Color.WHITE; p.textAlign = Paint.Align.CENTER; p.typeface = android.graphics.Typeface.DEFAULT_BOLD
            p.textSize = f(0.34f); c.drawText("ABB", f(0.5f), f(0.62f), p)
        }
        val arts = listOf(letters to "ABB", cards to "Balatro", owl to "Duolingo", bands to "Heetch", pixel to "Hoop Land")
        val after = arts.map { IconProcessor.picture(it.first) }
        rule.setContent {
            Frame(sky = true) {
                Column(Modifier.fillMaxSize().padding(horizontal = 24.dp, vertical = 60.dp), verticalArrangement = Arrangement.spacedBy(40.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        for ((a, _) in arts) Box(Modifier.size(64.dp)) {
                            // The old look: the opaque picture, a soft sheen, a fine rim.
                            Image(a.asImageBitmap(), null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize().clip(com.aaideas.launcher.ui.IconShape))
                            Box(Modifier.fillMaxSize().clip(com.aaideas.launcher.ui.IconShape).background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.22f), Color.Transparent, Color.Black.copy(alpha = 0.06f))))
                                .border(1.dp, androidx.compose.ui.graphics.Brush.linearGradient(listOf(Color.White.copy(alpha = 0.55f), Color.White.copy(alpha = 0.08f), Color.White.copy(alpha = 0.25f))), com.aaideas.launcher.ui.IconShape))
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        for ((i, ic) in after.withIndex()) GlassAppIcon(ic, arts[i].second, 64.dp, null)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        for (i in listOf(2, 5, 7, 9, 12)) GlassAppIcon(icons[apps[i].key], apps[i].label, 64.dp, null)
                    }
                }
            }
        }
        rule.onRoot().captureRoboImage("screenshots/design/30-picture-icons.png")
    }

    /** The iPhone-like fonts (owner, 30.11): Inter Display on the clock, Inter for all text; before for comparison. */
    private fun fontShot(name: String, look: L, kind: WallpaperKind = WallpaperKind.SEA, sky: Boolean = true, uiFont: Boolean = true) {
        rule.setContent { Frame(kind, sky) {
            val body = @Composable { androidx.compose.runtime.CompositionLocalProvider(com.aaideas.launcher.ui.LocalClockLook provides look) { HomeContent(clockRows = look.rows) } }
            if (uiFont) body() else androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalTextStyle provides androidx.compose.ui.text.TextStyle.Default) { body() }
        } }
        rule.onRoot().captureRoboImage("screenshots/design/$name.png")
    }
    @Test fun fontBefore() = fontShot("21-font-before", L(D.CLASSIC, font = F.INTER, weight = 500), sky = false, uiFont = false)
    @Test fun fontAfter() = fontShot("22-font-after", L(D.CLASSIC), sky = false)
    @Test fun fontAfterBold() = fontShot("23-font-after-bold", L(D.CLASSIC, weight = 800), WallpaperKind.NIGHT, sky = false)
    @Test fun fontAfterGlass() = fontShot("24-font-after-glass", L(D.BOLD), WallpaperKind.NIGHT, sky = false)
    @Test fun fontAfterGlassSea() = fontShot("25-font-glass-sea", L(D.BOLD), WallpaperKind.SEA, sky = false)
    @Test fun fontAfterClassicGlass() = fontShot("26-font-classic-glass", L(D.CLASSIC, glass = true, weight = 800), WallpaperKind.NIGHT, sky = false)

    /** Every digit in glass (owner, 30.11: check all of them like the «4»): 01:23, 14:56, 17:58, 19:09, 06:47, 08:39. */
    private fun allDigits(name: String, kind: WallpaperKind, look: L) {
        val times = listOf(1 * 60 + 23, 14 * 60 + 56, 17 * 60 + 58, 19 * 60 + 9, 6 * 60 + 47, 8 * 60 + 39)
        val base = clockNow - (20 * 60 + 40) * 60_000L
        rule.setContent { Frame(kind) {
            Column(Modifier.fillMaxSize().padding(top = 24.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                for (t in times) com.aaideas.launcher.ui.HomeClock(base + t * 60_000L, Modifier.fillMaxWidth().height(140.dp), look.copy(scale = 80))
            }
        } }
        rule.onRoot().captureRoboImage("screenshots/design/$name.png")
    }
    @Test fun digitsBoldNight() = allDigits("27-digits-bold-night", WallpaperKind.NIGHT, L(D.BOLD))
    @Test fun digitsBoldSea() = allDigits("28-digits-bold-sea", WallpaperKind.SEA, L(D.BOLD))
    @Test fun digitsClassicGlass() = allDigits("29-digits-classic-glass", WallpaperKind.NIGHT, L(D.CLASSIC, glass = true, weight = 800))

    @Suppress("unused") private fun block() = runBlocking { }
}
