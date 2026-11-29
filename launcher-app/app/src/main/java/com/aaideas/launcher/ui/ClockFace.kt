package com.aaideas.launcher.ui

import android.graphics.Matrix
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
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
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The home clock as a few finished designs instead of a box of sliders (owner, 29.11: «сделай
 * по-своему»). Each design is drawn to the space it is given, so the same code makes the home
 * clock and its small preview, and every design is symmetric about the centre.
 *
 *  - [LINE]  calm: thin numerals across the screen, the date spaced out above.
 *  - [STACK] bold: hours over minutes, very large, the minutes in the second colour.
 *  - [GLASS] the time cut from liquid glass, the wallpaper bent through it.
 *  - [CARDS] each digit on its own glass card, like a flip clock.
 */
enum class ClockDesign(val rows: Int) { LINE(2), STACK(4), GLASS(2), CARDS(2) }

/** The clock's colour: as the other text, two colours taken from the wallpaper, white or black. */
enum class ClockTone { AUTO, WALL, WHITE, BLACK }

data class ClockLook(val design: ClockDesign = ClockDesign.LINE, val tone: ClockTone = ClockTone.AUTO)

val LocalClockLook = staticCompositionLocalOf { ClockLook() }

fun Prefs.clockLook() = ClockLook(clockDesign, clockTone)

/** The bundled clock fonts are digits-only cuts of open fonts (SIL OFL 1.1, credited in Settings → About). */
@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun font(res: Int, weight: Int) = FontFamily(Font(res, FontWeight(weight), variationSettings = FontVariation.Settings(FontVariation.weight(weight))))

/** How the clock's text is painted: a solid colour, or the wallpaper's two colours top to bottom. */
private class Paint(val first: Color, val second: Color, val shadow: Shadow?) {
    val brush: Brush get() = if (first == second) SolidColor(first) else Brush.verticalGradient(listOf(first, second))
}

@Composable
private fun paint(tone: ClockTone): Paint {
    val ink = LocalInk.current
    return when (tone) {
        ClockTone.AUTO -> Paint(ink.text, ink.text, Shadow(ink.shadow, blurRadius = 8f))
        ClockTone.WHITE -> Paint(Color.White, Color.White, Shadow(Color.Black.copy(alpha = 0.22f), blurRadius = 10f))
        ClockTone.BLACK -> Paint(Color(0xFF15181C), Color(0xFF15181C), Shadow(Color.White.copy(alpha = 0.22f), blurRadius = 10f))
        ClockTone.WALL -> {
            val img = LocalBackdrop.current.blurred
            val light = ink.text.luminance() > 0.5f
            val (a, b) = remember(img, light) { wallColors(img, light) }
            Paint(a, b, Shadow(if (light) Color.Black.copy(alpha = 0.18f) else Color.White.copy(alpha = 0.18f), blurRadius = 10f))
        }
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
 * (the clock rows on the home screen, or a small tile in «Оформление»).
 */
@Composable
fun HomeClock(now: Long, modifier: Modifier = Modifier, look: ClockLook = LocalClockLook.current) {
    BoxWithConstraints(modifier, contentAlignment = Alignment.TopCenter) {
        val w = maxWidth
        val h = if (maxHeight == Dp.Infinity) w else maxHeight
        val date = Date(now)
        val locale = Locale.getDefault()
        val p = paint(look.tone)
        val ink = LocalInk.current
        val density = LocalDensity.current
        val dateColor = when (look.tone) { ClockTone.WHITE -> Color.White; ClockTone.BLACK -> Color(0xFF15181C); else -> ink.text }
        val dateDp = (w * 0.045f).coerceIn(9.dp, 17.dp)
        val dateSize = with(density) { dateDp.toSp() }
        val dateStyle = TextStyle(color = dateColor, fontSize = dateSize, fontWeight = FontWeight.Medium, shadow = p.shadow)
        val dayText = SimpleDateFormat("EEEE, d MMMM", locale).format(date).replaceFirstChar { it.titlecase(locale) }
        val hh = SimpleDateFormat("HH", locale).format(date)
        val mm = SimpleDateFormat("mm", locale).format(date)
        val time = SimpleDateFormat("H:mm", locale).format(date)
        val dateH = dateDp * 1.7f
        when (look.design) {
            ClockDesign.LINE -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Spacer(Modifier.height(h * 0.05f))
                Text(dayText.uppercase(locale), style = dateStyle.copy(fontSize = dateSize * 0.86f, letterSpacing = dateSize * 0.2f, fontWeight = FontWeight.SemiBold))
                val size = min(w.value * 0.36f, (h.value * 0.95f - dateH.value) * 0.8f).dp
                Fit { Text(time, style = digits(R.font.clock_manrope, 200, size, p)) }
            }
            ClockDesign.STACK -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val size = min(w.value * 0.5f, (h.value - dateH.value) / 2.2f).dp
                Stack(size) {
                    Text(hh, style = digits(R.font.clock_bricolage, 800, size, p, solid = p.first))
                    Text(mm, style = digits(R.font.clock_bricolage, 800, size, p, solid = if (look.tone == ClockTone.WALL) p.second else p.first.copy(alpha = 0.72f)))
                }
                Text(dayText, style = dateStyle)
            }
            ClockDesign.GLASS -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val size = min(w.value * 0.36f, (h.value - dateH.value) * 0.86f).dp
                Fit { GlassText(time, digits(R.font.clock_onest, 800, size, p), look.tone) }
                Text(dayText, style = dateStyle)
            }
            ClockDesign.CARDS -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val gap = w * 0.03f
                val colon = w * 0.07f
                var cardW = (w - gap * 2 - colon) / 4
                var cardH = cardW * 1.3f
                val room = (h - dateH) * 0.9f
                if (cardH > room) { cardH = room; cardW = cardH / 1.3f }
                Spacer(Modifier.height(h * 0.03f))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    DigitCard(hh[0], cardW, cardH, p); Spacer(Modifier.width(gap)); DigitCard(hh[1], cardW, cardH, p)
                    Colon(colon, cardH, p)
                    DigitCard(mm[0], cardW, cardH, p); Spacer(Modifier.width(gap)); DigitCard(mm[1], cardW, cardH, p)
                }
                Spacer(Modifier.height(h * 0.04f))
                Text(dayText, style = dateStyle)
            }
        }
    }
}

@Composable
private fun digits(res: Int, weight: Int, size: Dp, p: Paint, solid: Color? = null): TextStyle {
    val fam = remember(res, weight) { font(res, weight) }
    val sp = with(LocalDensity.current) { size.toSp() }
    return TextStyle(
        fontFamily = fam, fontWeight = FontWeight(weight), fontSize = sp, lineHeight = sp, fontFeatureSettings = "tnum",
        shadow = p.shadow,
        platformStyle = androidx.compose.ui.text.PlatformTextStyle(includeFontPadding = false),
    ).let { if (solid != null) it.copy(color = solid) else it.copy(brush = p.brush) }
}

/** Shrinks its content to the width there is (a long time in a wide font never runs off the screen). */
@Composable
private fun Fit(content: @Composable () -> Unit) {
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
private fun DigitCard(d: Char, w: Dp, h: Dp, p: Paint) {
    val shape = RoundedCornerShape(w * 0.2f)
    Box(
        Modifier.size(w, h).glass(shape, extraWhite = 0.1f).drawBehind {
            val y = size.height / 2
            drawLine(Color.Black.copy(alpha = 0.1f), Offset(0f, y), Offset(size.width, y), 1.5f)
            drawLine(Color.White.copy(alpha = 0.18f), Offset(0f, y + 1.5f), Offset(size.width, y + 1.5f), 1.5f)
        },
        contentAlignment = Alignment.Center,
    ) { Text(d.toString(), style = digits(R.font.clock_onest, 500, h * 0.62f, p)) }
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

/** Text cut from liquid glass: the wallpaper behind bent through it, lit at the top-left edge. */
@Composable
private fun GlassText(text: String, base: TextStyle, tone: ClockTone) {
    val density = LocalDensity.current
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    var pos by remember { mutableStateOf(Offset.Zero) }
    val edge = with(density) { 2.2.dp.toPx() * (base.fontSize.value / 84f).coerceAtLeast(1f) }
    val wall = paint(ClockTone.WALL)
    // Glass takes the tone as its tint: clear, the wallpaper's colours, frosted white or smoked.
    val frost = when (tone) {
        ClockTone.AUTO -> listOf(Color.White.copy(alpha = 0.42f), Color.White.copy(alpha = 0.16f), Color.White.copy(alpha = 0.26f))
        ClockTone.WALL -> listOf(wall.first.copy(alpha = 0.55f), wall.second.copy(alpha = 0.45f))
        ClockTone.WHITE -> listOf(Color.White.copy(alpha = 0.75f), Color.White.copy(alpha = 0.55f), Color.White.copy(alpha = 0.62f))
        ClockTone.BLACK -> listOf(Color.Black.copy(alpha = 0.35f), Color.Black.copy(alpha = 0.5f), Color.Black.copy(alpha = 0.45f))
    }
    val plain = TextStyle(fontFamily = base.fontFamily, fontWeight = base.fontWeight, fontSize = base.fontSize, lineHeight = base.lineHeight, fontFeatureSettings = base.fontFeatureSettings, platformStyle = base.platformStyle)
    Box(Modifier.onGloballyPositioned { pos = it.positionInWindow() }) {
        val lens = remember(img, pos, backdrop.window) {
            object : ShaderBrush() {
                override fun createShader(size: Size): Shader {
                    if (img == null || backdrop.window.width == 0) return android.graphics.LinearGradient(0f, 0f, 1f, 1f, 0x55FFFFFF, 0x33FFFFFF, android.graphics.Shader.TileMode.CLAMP)
                    val s = ImageShader(img, TileMode.Clamp, TileMode.Clamp)
                    val scale = backdrop.window.width / img.width.toFloat()
                    val mag = 1.18f
                    val cx = size.width / 2f; val cy = size.height / 2f
                    s.setLocalMatrix(Matrix().apply {
                        setScale(scale, scale)
                        postTranslate(-pos.x, -pos.y)
                        postScale(mag, mag, cx, cy + size.height * 0.08f)
                    })
                    return s
                }
            }
        }
        // Edges first, as offset copies: light catches the top-left edge, a soft shade the bottom-right one.
        Text(text, style = plain.copy(color = Color.Black.copy(alpha = 0.18f), shadow = Shadow(Color.Black.copy(alpha = 0.25f), Offset(0f, 8f), blurRadius = 22f)), modifier = Modifier.offset { IntOffset(edge.roundToInt(), edge.roundToInt()) })
        Text(text, style = plain.copy(color = Color.White.copy(alpha = 0.92f)), modifier = Modifier.offset { IntOffset(-edge.roundToInt(), -edge.roundToInt()) })
        // The glass body: the wallpaper behind, magnified a little, as a lens would.
        Text(text, style = plain.copy(brush = lens))
        // Frost and light: whiter at the top, as light falls on glass.
        Text(text, style = plain.copy(brush = Brush.verticalGradient(frost)))
    }
}

@Composable
fun ClockDesign.title(): String = stringResource(
    when (this) {
        ClockDesign.LINE -> R.string.design_line
        ClockDesign.STACK -> R.string.design_stack
        ClockDesign.GLASS -> R.string.clock_glass
        ClockDesign.CARDS -> R.string.design_cards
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
    val cover = remember(fg, pos, size) { com.aaideas.launcher.data.DepthWall.cover(fg, window.width, pos.x, pos.y, size.width.toFloat(), size.height.toFloat()) }
    Box(Modifier.onGloballyPositioned { pos = it.positionInWindow(); size = it.size }) {
        content()
        if (cover < 0.55f) androidx.compose.foundation.Canvas(Modifier.matchParentSize().clipToBounds()) {
            drawImage(img, srcOffset = IntOffset.Zero, srcSize = IntSize(img.width, img.height),
                dstOffset = IntOffset(-pos.x.roundToInt(), -pos.y.roundToInt()), dstSize = window)
        }
    }
}

