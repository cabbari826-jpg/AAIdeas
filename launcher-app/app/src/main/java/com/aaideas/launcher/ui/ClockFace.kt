package com.aaideas.launcher.ui

import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.text.drawText
import android.graphics.Matrix
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.asComposePath
import androidx.compose.ui.graphics.asAndroidPath
import kotlinx.coroutines.flow.collectLatest
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Prefs
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Clock fonts, chosen by the owner (29.11): 28 open fonts (SIL OFL 1.1, none with a Reserved Font
 * Name; credited in Settings → About), cut down to the digits and the colon, and Android's Roboto.
 * [min]..[max] is the weight range; a font with one weight has min == max.
 */
enum class ClockFont(val res: Int?, val system: String?, val min: Int, val max: Int, val label: String) {
    ROBOTO(null, "sans-serif", 100, 900, "Roboto"),
    INTER(R.font.clock_inter, null, 100, 900, "Inter"),
    /** Inter's display cut (tighter, for large sizes): the closest open look to the iPhone lock-screen clock (owner, 30.11). */
    INTER_DISPLAY(R.font.clock_inter_display, null, 100, 900, "Inter Display"),
    MANROPE(R.font.clock_manrope, null, 200, 800, "Manrope"),
    ONEST(R.font.clock_onest, null, 100, 900, "Onest"),
    OUTFIT(R.font.clock_outfit, null, 100, 900, "Outfit"),
    JOST(R.font.clock_jost, null, 100, 900, "Jost"),
    SORA(R.font.clock_sora, null, 100, 800, "Sora"),
    GEOLOGICA(R.font.clock_geologica, null, 100, 900, "Geologica"),
    MONTSERRAT(R.font.clock_montserrat, null, 100, 900, "Montserrat"),
    FAMILJEN(R.font.clock_familjen, null, 400, 700, "Familjen Grotesk"),
    RUBIK(R.font.clock_rubik, null, 300, 900, "Rubik"),
    FREDOKA(R.font.clock_fredoka, null, 300, 700, "Fredoka"),
    SYNE(R.font.clock_syne, null, 400, 800, "Syne"),
    UNBOUNDED(R.font.clock_unbounded, null, 200, 900, "Unbounded"),
    BIG_SHOULDERS(R.font.clock_bigshoulders, null, 100, 900, "Big Shoulders"),
    OSWALD(R.font.clock_oswald, null, 200, 700, "Oswald"),
    CLIMATE(R.font.clock_climate, null, 400, 400, "Climate Crisis"),
    TEKTUR(R.font.clock_tektur, null, 400, 900, "Tektur"),
    TEKO(R.font.clock_teko, null, 300, 700, "Teko"),
    MICHROMA(R.font.clock_michroma, null, 400, 400, "Michroma"),
    FRAUNCES(R.font.clock_fraunces, null, 100, 900, "Fraunces"),
    NEWSREADER(R.font.clock_newsreader, null, 200, 800, "Newsreader"),
    INSTRUMENT(R.font.clock_instrument, null, 400, 400, "Instrument Serif"),
    GLOOCK(R.font.clock_gloock, null, 400, 400, "Gloock"),
    BODONI(R.font.clock_bodoni, null, 400, 900, "Bodoni Moda"),
    JETBRAINS(R.font.clock_jetbrains, null, 100, 800, "JetBrains Mono"),
    DOTO(R.font.clock_doto, null, 100, 900, "Doto"),
    SIXTYFOUR(R.font.clock_sixtyfour, null, 400, 400, "Sixtyfour"),
    MAJOR_MONO(R.font.clock_majormono, null, 400, 400, "Major Mono Display");

    val variable get() = min < max
    fun clamp(w: Int) = w.coerceIn(min, max)

    /** The family at this weight: bundled variable fonts get the exact weight, Android's own the nearest cut. */
    @OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
    fun family(weight: Int): FontFamily {
        val w = clamp(weight)
        res?.let { return if (variable) FontFamily(Font(it, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))) else FontFamily(Font(it)) }
        return when (system) {
            "serif" -> FontFamily.Serif
            "monospace" -> FontFamily.Monospace
            "sans-serif" -> FontFamily.SansSerif
            else -> FontFamily(androidx.compose.ui.text.font.Typeface(android.graphics.Typeface.create(system, android.graphics.Typeface.NORMAL)))
        }
    }
}

/**
 * The clock's layout. Each comes with its own font and weight (what it was designed with);
 * the owner can then change the font, weight, size, colour and material of any of them.
 *
 *  - [CLASSIC] the time, the date under it.
 *  - [LINE]    calm: thin numerals across the screen, the date spaced out above.
 *  - [STACK]   bold: hours over minutes, very large, the minutes in the second colour.
 *  - [CARDS]   each digit on its own glass card, like a flip clock.
 *  - [TALL], [BOLD] always glass: the owner sets how clear it is ([ClockLook.clear]).
 */
enum class ClockDesign(val rows: Int, val font: ClockFont, val weight: Int) {
    CLASSIC(2, ClockFont.INTER_DISPLAY, 600),
    LINE(2, ClockFont.INTER, 200),
    STACK(4, ClockFont.INTER, 800),
    CARDS(2, ClockFont.INTER, 500),
    /** Tall narrow numerals of glass that fill the clock's height, the date above. */
    TALL(4, ClockFont.BIG_SHOULDERS, 800),
    /** Big heavy numerals of thick glass with light on their edges, the date above. */
    BOLD(3, ClockFont.INTER_DISPLAY, 800),
    /** A face with hands; which one is [ClockLook.analog]. */
    ANALOG(4, ClockFont.ONEST, 500),
}

/** The clock's colour: as the other text, two colours from the wallpaper, white, black, or a colour of the owner's. */
enum class ClockTone { AUTO, WALL, WHITE, BLACK, OWN }

data class ClockLook(
    val design: ClockDesign = ClockDesign.CLASSIC,
    val tone: ClockTone = ClockTone.AUTO,
    /** Null = the design's own font and weight. */
    val font: ClockFont? = null,
    val weight: Int? = null,
    /** Size in % of the design's size (80..130). */
    val scale: Int = 100,
    /** Liquid glass instead of colour. */
    val glass: Boolean = false,
    val hue: Int = 210,
    val intensity: Int = 60,
    /** Shadow strength, 0..100 (0 = none). */
    val shadow: Int = 45,
    val analog: AnalogFace = AnalogFace.MARKS,
    /** Glass ↔ solid, 0..100: 100 = clear glass, 0 = solid colour (glass clocks only). */
    val clear: Int = 100,
) {
    /** Drawn as glass: the material chosen, or a design made of it. */
    val isGlass get() = glass || design == ClockDesign.TALL || design == ClockDesign.BOLD
    val face get() = font ?: design.font
    val wght get() = face.clamp(weight ?: design.weight)
    /** Home grid rows (80 dp each) this clock takes. */
    val rows get() = ceil(design.rows * scale / 100f - 0.15f).toInt().coerceIn(design.rows, design.rows + 1)
}

val LocalClockLook = staticCompositionLocalOf { ClockLook() }

fun Prefs.clockLook() = ClockLook(clockDesign, clockTone, clockFont, clockWeight, clockScale, clockGlass, clockHue, clockIntensity, clockShadow, clockAnalog, clockClear)

/** How the clock's text is painted: one colour, or two colours top to bottom (the studio's blend). */
private class Paint(val first: Color, val second: Color, val shadow: Shadow?) {
    val brush: Brush get() = if (first == second) SolidColor(first) else Brush.verticalGradient(listOf(first, second))
}

/** The owner's colour as a two-colour blend: the hue and a neighbour 28° on, at the chosen strength. */
fun ownColors(hue: Int, intensity: Int, light: Boolean = true): Pair<Color, Color> {
    val s = 0.15f + 0.7f * intensity / 100f
    val v = 0.97f - 0.4f * intensity / 100f
    return Color.hsv(hue.toFloat().coerceIn(0f, 359f), s, v) to Color.hsv(((hue + 28) % 360).toFloat(), (s * 1.1f).coerceAtMost(1f), v * 0.9f)
}

/**
 * The clock's shadow: a soft blurred one a little below the digits, like light from above, never
 * a sharp second copy. [strength] 0..100 sets how dark and how far it falls; on light digits it is
 * dark, on dark digits a soft light glow, so it always separates the time from the wallpaper.
 */
private fun softShadow(darkShadow: Boolean, px: Float, strength: Int): Shadow? {
    if (strength <= 0) return null
    val k = strength / 100f
    return Shadow(
        (if (darkShadow) Color.Black else Color.White).copy(alpha = 0.12f + 0.5f * k),
        Offset(0f, px * (0.012f + 0.04f * k)),
        blurRadius = px * (0.05f + 0.09f * k),
    )
}

@Composable
private fun paint(look: ClockLook, px: Float): Paint {
    val ink = LocalInk.current
    val lightInk = ink.text.luminance() > 0.5f
    return when (look.tone) {
        ClockTone.AUTO -> Paint(ink.text, ink.text, softShadow(lightInk, px, look.shadow))
        ClockTone.WHITE -> Paint(Color.White, Color.White, softShadow(true, px, look.shadow))
        ClockTone.BLACK -> Paint(Color(0xFF15181C), Color(0xFF15181C), softShadow(false, px, look.shadow))
        ClockTone.WALL -> {
            val img = LocalBackdrop.current.blurred
            val (a, b) = remember(img, lightInk) { wallColors(img, lightInk) }
            Paint(a, b, softShadow(lightInk, px, look.shadow))
        }
        ClockTone.OWN -> ownColors(look.hue, look.intensity).let { (a, b) -> Paint(a, b, softShadow(a.luminance() > 0.45f, px, look.shadow)) }
    }
}

/**
 * Two colours from the wallpaper (studio rule: a blend of the source's colours, never one flat
 * colour): its most vivid colour and the one furthest from it in hue, made light enough to read
 * on a dark wallpaper, or deep enough on a light one.
 */
fun wallColors(img: ImageBitmap?, light: Boolean): Pair<Color, Color> {
    val fallback = if (light) Color(0xFFF2F6FA) to Color(0xFFCADBEA) else Color(0xFF233446) to Color(0xFF3D5A73)
    img ?: return fallback
    val px = img.toPixelMap()
    val hsv = ArrayList<FloatArray>()
    for (y in 0 until 5) for (x in 0 until 5) {
        val c = px[((x + 0.5f) / 5f * (img.width - 1)).toInt(), ((y + 0.5f) / 5f * (img.height - 1)).toInt()]
        val out = FloatArray(3)
        android.graphics.Color.RGBToHSV((c.red * 255).toInt(), (c.green * 255).toInt(), (c.blue * 255).toInt(), out)
        hsv += out
    }
    val vivid = hsv.maxByOrNull { it[1] * (0.4f + it[2]) } ?: return fallback
    fun hueGap(a: FloatArray) = abs(a[0] - vivid[0]).let { min(it, 360f - it) }
    val other = hsv.filter { it[1] > 0.12f }.maxByOrNull { hueGap(it) }?.takeIf { hueGap(it) > 25f }
        ?: floatArrayOf((vivid[0] + 35f) % 360f, vivid[1], vivid[2])
    fun tone(h: FloatArray) = if (light) Color.hsv(h[0], (h[1] * 0.6f + 0.12f).coerceIn(0.12f, 0.42f), 0.98f)
    else Color.hsv(h[0], (h[1] + 0.25f).coerceIn(0.45f, 0.8f), 0.36f)
    return tone(vivid) to tone(other)
}

/**
 * The home clock: time and date in the chosen design, drawn to fit the space it is given
 * (the clock rows on the home screen, or a preview in «Оформление»).
 */
@Composable
fun HomeClock(now: Long, modifier: Modifier = Modifier, look: ClockLook = LocalClockLook.current) {
    BoxWithConstraints(modifier, contentAlignment = Alignment.TopCenter) {
        val w = maxWidth
        val h = if (maxHeight == Dp.Infinity) w else maxHeight
        val k = look.scale / 100f
        val density = LocalDensity.current
        val date = Date(now)
        val locale = Locale.getDefault()
        val p = paint(look, with(density) { (w * 0.3f).toPx() })
        val ink = LocalInk.current
        val dateColor = when (look.tone) { ClockTone.WHITE -> Color.White; ClockTone.BLACK -> Color(0xFF15181C); else -> ink.text }
        val dateDp = (w * 0.045f).coerceIn(9.dp, 17.dp)
        val dateSize = with(density) { dateDp.toSp() }
        val dateStyle = TextStyle(fontFamily = UiFont, color = dateColor, fontSize = dateSize, fontWeight = FontWeight.Medium, shadow = Shadow(ink.shadow, blurRadius = 6f))
        val dayText = SimpleDateFormat("EEEE, d MMMM", locale).format(date).replaceFirstChar { it.titlecase(locale) }
        val hh = SimpleDateFormat("HH", locale).format(date)
        val mm = SimpleDateFormat("mm", locale).format(date)
        val time = SimpleDateFormat("H:mm", locale).format(date)
        val dateH = dateDp * 1.7f
        val avail = h.value - dateH.value
        when (look.design) {
            ClockDesign.CLASSIC -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val size = min(w.value * 0.3f * k, avail * 0.8f).dp
                Fit { ClockDigits(time, size, look, p) }
                Text(dayText, style = dateStyle)
            }
            ClockDesign.LINE -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Spacer(Modifier.height(h * 0.04f))
                Text(dayText.uppercase(locale), style = dateStyle.copy(fontSize = dateSize * 0.86f, letterSpacing = dateSize * 0.2f, fontWeight = FontWeight.SemiBold))
                val size = min(w.value * 0.36f * k, (h.value * 0.95f - dateH.value) * 0.8f).dp
                Fit { ClockDigits(time, size, look, p) }
            }
            ClockDesign.STACK -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val size = min(w.value * 0.5f * k, avail / 2.2f).dp
                Stack(size) {
                    ClockDigits(hh, size, look, p, part = 0)
                    ClockDigits(mm, size, look, p, part = 1)
                }
                Text(dayText, style = dateStyle)
            }
            ClockDesign.TALL -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(dayText, style = dateStyle.copy(fontSize = dateSize * 1.08f, fontWeight = FontWeight.SemiBold))
                Spacer(Modifier.height(dateDp * 0.5f))
                TallDigits(time, w * 0.92f * min(k, 1f), (h - dateH * 1.6f) * 0.86f, look, p)
            }
            ClockDesign.BOLD -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(dayText, style = dateStyle.copy(fontSize = dateSize * 1.08f, fontWeight = FontWeight.SemiBold))
                val size = min(w.value * 0.34f * k, avail * 0.9f).dp
                Fit { ClockDigits(time, size, look, p) }
            }
            ClockDesign.ANALOG -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val d = min(w.value * 0.8f * k, h.value - dateH.value - 6f).dp
                AnalogClock(look.analog, d, look.shadow)
                Text(dayText, style = dateStyle)
            }
            ClockDesign.CARDS -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val gap = w * 0.03f
                val colon = w * 0.07f
                var cardW = (w - gap * 2 - colon) / 4 * min(k, 1f)
                var cardH = cardW * 1.3f * (if (k > 1f) k else 1f)
                val room = (h - dateH) * 0.9f
                if (cardH > room) { cardH = room; cardW = min(cardW.value, (cardH / 1.3f).value).dp }
                Spacer(Modifier.height(h * 0.03f))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    DigitCard(hh[0], cardW, cardH, look, p); Spacer(Modifier.width(gap)); DigitCard(hh[1], cardW, cardH, look, p)
                    Colon(colon, cardH, p)
                    DigitCard(mm[0], cardW, cardH, look, p); Spacer(Modifier.width(gap)); DigitCard(mm[1], cardW, cardH, look, p)
                }
                Spacer(Modifier.height(h * 0.04f))
                Text(dayText, style = dateStyle)
            }
        }
    }
}

/** The digits in the clock's font and colour, or cut from liquid glass. [part] 1 = the minutes of a stack (second colour). */
@Composable
private fun ClockDigits(text: String, size: Dp, look: ClockLook, p: Paint, part: Int = 0) {
    val fam = remember(look.face, look.wght) { look.face.family(look.wght) }
    val sp = with(LocalDensity.current) { size.toSp() }
    val base = TextStyle(
        fontFamily = fam, fontWeight = FontWeight(look.wght), fontSize = sp, lineHeight = sp, fontFeatureSettings = "tnum",
        platformStyle = androidx.compose.ui.text.PlatformTextStyle(includeFontPadding = false),
    )
    if (look.isGlass) { GlassText(text, base, look, p); return }
    val style = when {
        look.design == ClockDesign.STACK && part == 0 -> base.copy(color = p.first)
        look.design == ClockDesign.STACK -> base.copy(color = if (p.first == p.second) p.first.copy(alpha = 0.72f) else p.second)
        else -> base.copy(brush = p.brush)
    }
    Text(text, style = style.copy(shadow = p.shadow))
}

/** Shrinks its content to the width there is (a long time in a wide font never runs off the screen). */
@Composable
internal fun Fit(content: @Composable () -> Unit) {
    Layout(content) { ms, c ->
        val pl = ms.first().measure(c.copy(minWidth = 0, maxWidth = androidx.compose.ui.unit.Constraints.Infinity))
        val f = if (c.hasBoundedWidth && pl.width > c.maxWidth) c.maxWidth / pl.width.toFloat() else 1f
        layout((pl.width * f).roundToInt(), (pl.height * f).roundToInt()) {
            pl.placeWithLayer(0, 0) { scaleX = f; scaleY = f; transformOrigin = TransformOrigin(0f, 0f) }
        }
    }
}

/** Hours over minutes, centred, the lines close together (digits have no descenders). */
@Composable
private fun Stack(size: Dp, content: @Composable () -> Unit) {
    Layout(content) { ms, c ->
        val ps = ms.map { it.measure(c.copy(minWidth = 0)) }
        val step = (size.toPx() * 0.86f).roundToInt()
        val w = ps.maxOf { it.width }
        val h = step * (ps.size - 1) + ps.last().height
        layout(w, h) { ps.forEachIndexed { i, pl -> pl.place((w - pl.width) / 2, i * step) } }
    }
}

/** One digit on a glass card, with the faint seam of a flip clock across the middle. */
@Composable
private fun DigitCard(d: Char, w: Dp, h: Dp, look: ClockLook, p: Paint) {
    val shape = RoundedCornerShape(w * 0.2f)
    Box(
        Modifier.size(w, h).glass(shape, extraWhite = 0.1f).drawBehind {
            val y = size.height / 2
            drawLine(Color.Black.copy(alpha = 0.1f), Offset(0f, y), Offset(size.width, y), 1.5f)
            drawLine(Color.White.copy(alpha = 0.18f), Offset(0f, y + 1.5f), Offset(size.width, y + 1.5f), 1.5f)
        },
        contentAlignment = Alignment.Center,
    ) { Fit { ClockDigits(d.toString(), h * 0.62f, look, p) } }
}

/** The colon between the card pairs: two round dots, one in each of the clock's colours. */
@Composable
private fun Colon(w: Dp, h: Dp, p: Paint) {
    Canvas(Modifier.size(w, h)) {
        val r = size.width * 0.13f
        drawCircle(p.first, r, Offset(size.width / 2, size.height * 0.37f))
        drawCircle(p.second, r, Offset(size.width / 2, size.height * 0.63f))
    }
}

@Composable
private fun GlassText(text: String, base: TextStyle, look: ClockLook, p: Paint) {
    val density = LocalDensity.current
    val px = with(density) { base.fontSize.toPx() }
    val measurer = androidx.compose.ui.text.rememberTextMeasurer()
    val layout = remember(text, base) { measurer.measure(text, base) }
    val resolver = androidx.compose.ui.platform.LocalFontFamilyResolver.current
    // One outline for all the digits, with the overlaps inside each glyph merged away.
    val outline = remember(layout) {
        val paint = glyphPaint(resolver, base, px)
        val raw = android.graphics.Path()
        paint.getTextPath(text, 0, text.length, 0f, layout.firstBaseline, raw)
        // Centred the way the measured line is (the glyph run's advance may differ by a pixel).
        val adv = paint.measureText(text)
        if (adv > 0f) raw.offset((layout.size.width - adv) / 2f, 0f)
        merge(raw)
    }
    GlassBody(outline, with(density) { layout.size.width.toDp() }, with(density) { layout.size.height.toDp() }, px, look, p)
}

/**
 * Tall narrow numerals that fill [h]: the digits' own outline stretched to the height, then made
 * narrower only if the time would be wider than [w] (a tall glass lock-screen clock).
 */
@Composable
private fun TallDigits(text: String, w: Dp, h: Dp, look: ClockLook, p: Paint) {
    val density = LocalDensity.current
    val fam = remember(look.face, look.wght) { look.face.family(look.wght) }
    val resolver = androidx.compose.ui.platform.LocalFontFamilyResolver.current
    val wPx = with(density) { w.toPx() }; val hPx = with(density) { h.toPx() }
    val base = TextStyle(fontFamily = fam, fontWeight = FontWeight(look.wght), fontFeatureSettings = "tnum")
    val fitted = remember(text, look.face, look.wght, wPx, hPx) {
        val paint = glyphPaint(resolver, base, 400f)
        val parts = text.split(':')
        val hh = parts.first(); val mm = parts.getOrElse(1) { "" }
        fun path(t: String) = android.graphics.Path().also { paint.getTextPath(t, 0, t.length, 0f, 0f, it) }
        // The digits' height from a "0", so the clock keeps one height whatever the time is.
        val cap = android.graphics.RectF().also { path("0").computeBounds(it, true) }
        if (cap.isEmpty) return@remember android.graphics.Path() to android.graphics.RectF(0f, 0f, 1f, 1f)
        val advH = paint.measureText(hh); val advM = paint.measureText(mm)
        val advC = paint.measureText(":")
        // Tall: the digits fill the height. A condensed face is widened a little at most, so the
        // strokes keep even weight (owner, 29.11: stretched half again, the 3 and 0 differed).
        val sy = hPx / cap.height()
        val sx = min(sy * 1.12f, wPx / (advH + advC + advM))
        val m = android.graphics.Matrix()
        val out = android.graphics.Path()
        m.setTranslate(0f, -cap.top); m.postScale(sx, sy)
        out.addPath(path(hh).apply { transform(m) })
        m.setTranslate(advH + advC, -cap.top); m.postScale(sx, sy)
        out.addPath(path(mm).apply { transform(m) })
        // The colon from the font's own dots, kept round (scaled evenly) and centred on the digits'
        // height, the two dots the same distance above and below the middle (owner: «двоеточие неправильное»).
        val colon = path(":")
        val cb = android.graphics.RectF().also { colon.computeBounds(it, true) }
        if (!cb.isEmpty) {
            val mid = (cb.top + cb.bottom) / 2f
            fun half(top: Boolean) = android.graphics.Path().also {
                val r = android.graphics.Path().apply { addRect(cb.left - 1, if (top) cb.top - 1 else mid, cb.right + 1, if (top) mid else cb.bottom + 1, android.graphics.Path.Direction.CW) }
                it.op(colon, r, android.graphics.Path.Op.INTERSECT)
            }
            val cx = (advH + advC / 2f) * sx
            for (top in listOf(true, false)) {
                val dot = half(top)
                val db = android.graphics.RectF().also { dot.computeBounds(it, true) }
                if (db.isEmpty) continue
                val y = hPx / 2f + (if (top) -1 else 1) * hPx * 0.17f
                m.setTranslate(-db.centerX(), -db.centerY()); m.postScale(sx, sx); m.postTranslate(cx, y)
                out.addPath(dot.apply { transform(m) })
            }
        }
        merge(out) to android.graphics.RectF(0f, 0f, (advH + advC + advM) * sx, hPx)
    }
    val (outline, box) = fitted
    // Effects scale with the strokes, which stay thin however tall the digits grow.
    GlassBody(outline, with(density) { box.width().toDp() }, h, min(hPx * 0.4f, box.width() / text.length * 1.3f), look, p)
}

private fun glyphPaint(resolver: androidx.compose.ui.text.font.FontFamily.Resolver, base: TextStyle, px: Float): android.graphics.Paint {
    val tf = runCatching { resolver.resolve(base.fontFamily, base.fontWeight ?: FontWeight.Normal).value as android.graphics.Typeface }.getOrNull()
    return android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
        typeface = tf; textSize = px
        base.fontFeatureSettings?.let { fontFeatureSettings = it }
    }
}

/** Variable fonts build some digits from overlapping pieces (the bar of a 4 over its stem): one outline, no inner edges. */
private fun merge(raw: android.graphics.Path): android.graphics.Path {
    val merged = android.graphics.Path()
    return if (merged.op(raw, android.graphics.Path(), android.graphics.Path.Op.UNION)) merged.apply { fillType = android.graphics.Path.FillType.WINDING } else raw
}

/**
 * A shape of thick liquid glass over the wallpaper ([px] is the type size the effects scale with):
 *  - the wallpaper behind, magnified as through a lens, and bent more near the edges, as light is
 *    where thick glass curves away;
 *  - light caught on the inner top-left edges and a deeper tone on the bottom-right ones (volume);
 *  - a frost tinted by the clock's tone, and a thin bright rim just outside;
 *  - [ClockLook.clear] blends it toward the clock's solid colour (100 = clear glass, 0 = solid).
 * No offset copies of the digits (owner, 29.11: those looked cheap).
 */
@Composable
private fun GlassBody(outline: android.graphics.Path, w: Dp, h: Dp, px: Float, look: ClockLook, p: Paint) {
    val density = LocalDensity.current
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    var pos by remember { mutableStateOf(Offset.Zero) }
    val rim = (px * 0.016f).coerceAtLeast(with(density) { 1.2.dp.toPx() })
    val edge = px * 0.05f
    val lightInk = LocalInk.current.text.luminance() > 0.5f
    val wall = remember(backdrop.blurred, lightInk) { wallColors(backdrop.blurred, lightInk) }
    val clear = look.clear / 100f
    // The glass takes the tone as its tint: clear, the wallpaper's colours, frosted white, smoked, or the owner's colour.
    val frost = when (look.tone) {
        ClockTone.AUTO -> listOf(Color.White.copy(alpha = 0.32f), Color.White.copy(alpha = 0.12f), Color.White.copy(alpha = 0.22f))
        ClockTone.WALL -> listOf(wall.first.copy(alpha = 0.45f), wall.second.copy(alpha = 0.32f))
        ClockTone.WHITE -> listOf(Color.White.copy(alpha = 0.66f), Color.White.copy(alpha = 0.44f), Color.White.copy(alpha = 0.54f))
        ClockTone.BLACK -> listOf(Color.Black.copy(alpha = 0.3f), Color.Black.copy(alpha = 0.46f), Color.Black.copy(alpha = 0.4f))
        ClockTone.OWN -> ownColors(look.hue, look.intensity).let { (a, b) -> listOf(a.copy(alpha = 0.5f), b.copy(alpha = 0.4f)) }
    }
    val shadow = softShadow(true, px, look.shadow)
    // Top to bottom, the same on every digit: a diagonal across the whole clock left the right
    // digits dull and grey (owner, 29.11: «40» looked worse than «20»).
    val rimBrush = Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.95f), Color.White.copy(alpha = 0.6f), Color.White.copy(alpha = 0.4f)))
    val shape = remember(outline) { outline.asComposePath() }
    // Light and depth on the inner edges: the outline's stroke, blurred, shifted, kept inside the glass.
    val bevel = remember(outline, edge) {
        fun soft(c: Int) = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            style = android.graphics.Paint.Style.STROKE; strokeWidth = edge * 1.2f; color = c
            maskFilter = android.graphics.BlurMaskFilter(edge * 1.1f, android.graphics.BlurMaskFilter.Blur.NORMAL)
        }
        soft(android.graphics.Color.argb(150, 255, 255, 255)) to soft(android.graphics.Color.argb(36, 8, 30, 46))
    }
    val depth = remember(edge) {
        android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            style = android.graphics.Paint.Style.STROKE; strokeWidth = edge * 1.6f
            color = android.graphics.Color.argb(46, 6, 34, 58)
            maskFilter = android.graphics.BlurMaskFilter(edge * 0.9f, android.graphics.BlurMaskFilter.Blur.NORMAL)
        }
    }
    val outside = remember(outline) { android.graphics.Path(outline).apply { fillType = android.graphics.Path.FillType.INVERSE_WINDING } }
    val cutter = remember {
        android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { xfermode = android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.DST_OUT) }
    }
    val body = remember(img, backdrop.window) { img?.takeIf { backdrop.window.width > 0 }?.let { GlassEngine.Fill(it, backdrop.window) } }
    val rimFill = remember(img, backdrop.window) { img?.takeIf { backdrop.window.width > 0 }?.let { GlassEngine.Fill(it, backdrop.window) } }
    Box(Modifier.onGloballyPositioned { pos = it.positionInWindow() }) {
        Canvas(Modifier.size(w, h)) {
            // Made while drawing: the position changes every frame of a page turn, and reading it
            // here only redraws (reading it in composition rebuilt the whole clock each frame).
            val at = pos
            // The same wallpaper fill as all other glass (one engine), magnified like thick glass.
            fun lens(f: GlassEngine.Fill?, mag: Float, lift: Float): Brush =
                f?.place(at, mag, Offset(size.width / 2f, size.height / 2f + size.height * lift)) ?: SolidColor(Color.White.copy(alpha = 0.3f))
            if (shadow != null) drawIntoCanvas { c ->
                // The shadow only, outside the glass: the body is cut out of it.
                val sp = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                    color = android.graphics.Color.BLACK
                    setShadowLayer(shadow.blurRadius, shadow.offset.x, shadow.offset.y, shadow.color.toArgb())
                }
                c.saveLayer(androidx.compose.ui.geometry.Rect(Offset(-size.width, -size.height), Size(size.width * 3, size.height * 3)), androidx.compose.ui.graphics.Paint())
                c.nativeCanvas.drawPath(outline, sp)
                drawPath(shape, Color.Black, blendMode = androidx.compose.ui.graphics.BlendMode.DstOut)
                c.restore()
            }
            // Drawn in a layer and cut to the outline at the end: the cut is smoothed, a clip is not.
            drawIntoCanvas { it.saveLayer(androidx.compose.ui.geometry.Rect(Offset.Zero, size), androidx.compose.ui.graphics.Paint()) }
            run {
                // The body: the wallpaper behind, magnified a little.
                drawPath(shape, brush = lens(body, 1.18f, 0.07f))
                // Near the edges the glass curves away and bends the light more.
                // Near the edges the glass curves away: it shows the world around it, smaller and
                // shifted (refraction), then darkens a touch where the glass is thickest.
                // Soft, not stroked: hard bands showed as a second outline inside every digit
                // (owner, 29.11: «визуальный баг у часов»).
                drawIntoCanvas { c -> c.nativeCanvas.drawPath(outline, depth) }
                // Frost, whiter at the top as light falls on glass.
                drawPath(shape, brush = Brush.verticalGradient(frost))
                // Volume: light caught on the top-left inner edges, depth on the bottom-right.
                drawIntoCanvas { c ->
                    val n = c.nativeCanvas
                    n.save(); n.translate(-edge * 0.35f, -edge * 0.35f); n.drawPath(outline, bevel.second); n.restore()
                    n.save(); n.translate(edge * 0.3f, edge * 0.3f); n.drawPath(outline, bevel.first); n.restore()
                }
                // Toward solid: the clock's own colour over the glass.
                if (clear < 1f) drawPath(shape, brush = p.brush, alpha = 1f - clear)
            }
            drawIntoCanvas { c ->
                // Everything outside the outline is wiped, with a smoothed edge.
                c.nativeCanvas.drawPath(outside, cutter)
                c.restore()
            }
            // The rim: a thin bright line just outside the outline, brightest where the light comes from.
            drawIntoCanvas { c ->
                c.saveLayer(androidx.compose.ui.geometry.Rect(Offset.Zero, size), androidx.compose.ui.graphics.Paint())
                drawPath(shape, brush = rimBrush, style = Stroke(rim * 2f), alpha = 0.6f + 0.4f * clear)
                drawPath(shape, Color.Black, blendMode = androidx.compose.ui.graphics.BlendMode.DstOut)
                c.restore()
            }
        }
    }
}

@Composable
fun ClockDesign.title(): String = stringResource(
    when (this) {
        ClockDesign.CLASSIC -> R.string.design_classic
        ClockDesign.LINE -> R.string.design_line
        ClockDesign.STACK -> R.string.design_stack
        ClockDesign.CARDS -> R.string.design_cards
        ClockDesign.TALL -> R.string.design_tall
        ClockDesign.BOLD -> R.string.design_bold
        ClockDesign.ANALOG -> R.string.design_analog
    },
)

/** The cut-out subject of the wallpaper (window-sized), for the volumetric wallpaper; null when off. */
val LocalDepth = staticCompositionLocalOf<android.graphics.Bitmap?> { null }

/**
 * The time with the wallpaper's subject drawn again in front of it (volumetric wallpaper).
 * When the subject would hide more than about half of the time, the clock stays in front.
 */
@Composable
fun DepthClock(content: @Composable () -> Unit) {
    val fg = LocalDepth.current
    val window = LocalBackdrop.current.window
    if (fg == null || window.width == 0) { content(); return }
    val img = remember(fg) { fg.asImageBitmap() }
    var pos by remember { mutableStateOf(Offset.Zero) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    // How much the subject hides the time, worked out once the clock stops moving. Reading the
    // position in composition rebuilt the clock on every frame of a page turn.
    var cover by remember(fg) { mutableStateOf(0f) }
    LaunchedEffect(fg, window) {
        androidx.compose.runtime.snapshotFlow { pos to size }.collectLatest { (p, z) ->
            kotlinx.coroutines.delay(200)
            cover = com.aaideas.launcher.data.DepthWall.cover(fg, window.width, p.x, p.y, z.width.toFloat(), z.height.toFloat())
        }
    }
    Box(Modifier.onGloballyPositioned { pos = it.positionInWindow(); size = it.size }) {
        content()
        if (cover < 0.55f) androidx.compose.foundation.Canvas(Modifier.matchParentSize().clipToBounds()) {
            drawImage(img, srcOffset = IntOffset.Zero, srcSize = IntSize(img.width, img.height),
                dstOffset = IntOffset(-pos.x.roundToInt(), -pos.y.roundToInt()), dstSize = window)
        }
    }
}

