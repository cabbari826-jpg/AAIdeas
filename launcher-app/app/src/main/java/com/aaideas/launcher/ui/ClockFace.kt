package com.aaideas.launcher.ui

import android.graphics.Matrix
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.foundation.layout.offset
import kotlin.math.roundToInt
import androidx.compose.ui.unit.dp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Prefs

/**
 * Clock fonts. The bundled ones are digits-only cuts (about 6–8 KB each) of open fonts
 * (SIL Open Font License 1.1, credited in Settings → About), so the app stays small.
 */
enum class ClockFont(val res: Int?, val generic: FontFamily?, val min: Int, val max: Int, val label: String?) {
    SYSTEM(null, FontFamily.SansSerif, 100, 900, null),
    ONEST(R.font.clock_onest, null, 100, 900, "Onest"),
    SYNE(R.font.clock_syne, null, 400, 800, "Syne"),
    BRICOLAGE(R.font.clock_bricolage, null, 200, 800, "Bricolage"),
    SORA(R.font.clock_sora, null, 100, 800, "Sora"),
    ANYBODY(R.font.clock_anybody, null, 100, 900, "Anybody"),
    NEWSREADER(R.font.clock_newsreader, null, 200, 800, "Newsreader"),
    REDHAT(R.font.clock_redhat, null, 300, 900, "Red Hat"),
    URBANIST(R.font.clock_urbanist, null, 100, 900, "Urbanist"),
    CLIMATE(R.font.clock_climate, null, 400, 400, "Climate Crisis"),
    MANROPE(R.font.clock_manrope, null, 200, 800, "Manrope"),
    GEOLOGICA(R.font.clock_geologica, null, 100, 900, "Geologica");

    fun clamp(w: Int) = w.coerceIn(min, max)

    /** The family at this weight: variable fonts get the exact weight, system ones the nearest cut. */
    @OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
    fun family(weight: Int): FontFamily {
        val w = clamp(weight)
        return res?.let { if (min == max) FontFamily(Font(it)) else FontFamily(Font(it, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))) } ?: generic!!
    }

    @Composable
    fun title(): String = label ?: stringResource(R.string.clock_font_system)
}

/** Colour of the plain clock: as the other text, white, black, or a colour of the owner's choice. */
enum class ClockColor { AUTO, WHITE, BLACK, COLOR }

data class ClockStyle(
    val font: ClockFont = ClockFont.SYSTEM, val weight: Int = 300, val glass: Boolean = false,
    /** Digit height in sp (84 = as before; up to 200 for a huge clock). */
    val size: Int = 84,
    /** How far each digit slides over the one before, 0..40 % of its width (0 = apart). */
    val overlap: Int = 0,
    val color: ClockColor = ClockColor.AUTO, val hue: Int = 210, val intensity: Int = 70,
)

val LocalClockStyle = staticCompositionLocalOf { ClockStyle() }

fun Prefs.clockStyle() = ClockStyle(clockFont, clockWeight, clockGlass, clockSize, clockOverlap, clockColor, clockHue, clockIntensity)

/** Home grid rows the clock needs at this size (each row 80 dp). */
fun clockRows(size: Int) = when { size <= 100 -> 2; size <= 150 -> 3; else -> 4 }

/** The chosen colour (for [ClockColor.COLOR]): hue with the intensity as its strength. */
fun ClockStyle.tint(): Color = Color.hsv(hue.toFloat().coerceIn(0f, 359f), (intensity / 100f).coerceIn(0f, 1f), 0.96f - 0.36f * intensity / 100f)

/**
 * The time in the chosen font, size and colour. With [ClockStyle.overlap] the digits lie on one
 * another like cards (each on top of the one before, with a soft shadow between); the colon keeps a gap.
 */
@Composable
fun ClockText(text: String, size: TextUnit = LocalClockStyle.current.size.sp, style: ClockStyle = LocalClockStyle.current) {
    val k = if (text.length < 2) 0f else style.overlap / 100f
    androidx.compose.ui.layout.Layout(content = { text.forEachIndexed { i, ch -> ClockRun(ch.toString(), size, style, k > 0f && i > 0 && ch != ':' && text[i - 1] != ':') } }) { ms, c ->
        val ps = ms.map { it.measure(c.copy(minWidth = 0)) }
        val gap = if (k > 0f) (size.toPx() * 0.04f).roundToInt() else 0
        val xs = IntArray(ps.size); var x = 0
        for (i in ps.indices) {
            if (i > 0) {
                val colon = text[i] == ':' || text[i - 1] == ':'
                x += if (colon) ps[i - 1].width + gap else (ps[i - 1].width * (1f - k)).roundToInt()
            }
            xs[i] = x
        }
        val full = if (ps.isEmpty()) 0 else xs.last() + ps.last().width
        val h0 = ps.maxOfOrNull { it.height } ?: 0
        // A huge clock never runs off the screen: it shrinks to the width there is.
        val f = if (c.hasBoundedWidth && full > c.maxWidth) c.maxWidth / full.toFloat() else 1f
        layout((full * f).roundToInt(), (h0 * f).roundToInt()) {
            ps.forEachIndexed { i, pl -> pl.placeWithLayer((xs[i] * f).roundToInt(), 0) { scaleX = f; scaleY = f; transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0f, 0f) } }
        }
    }
}

/** One run of text in the clock's look; [card] = a digit lying on the one before (shadow to its left). */
@Composable
private fun ClockRun(text: String, size: TextUnit, style: ClockStyle, card: Boolean) {
    val ink = LocalInk.current
    val family = remember(style.font, style.weight) { style.font.family(style.weight) }
    val weight = FontWeight(style.font.clamp(style.weight))
    val base = TextStyle(fontSize = size, fontFamily = family, fontWeight = weight, fontFeatureSettings = "tnum")
    val density = LocalDensity.current
    val px = with(density) { size.toPx() }
    val cardShadow = Shadow(Color.Black.copy(alpha = 0.45f), Offset(-px * 0.035f, px * 0.012f), blurRadius = px * 0.07f)
    if (!style.glass) {
        val (color, shadow) = when (style.color) {
            ClockColor.AUTO -> ink.text to ink.shadow
            ClockColor.WHITE -> Color.White to Color.Black.copy(alpha = 0.25f)
            ClockColor.BLACK -> Color(0xFF111316) to Color.White.copy(alpha = 0.3f)
            ClockColor.COLOR -> style.tint() to Color.Black.copy(alpha = 0.22f)
        }
        if (card) Box {
            // A darker rim on the left edge, like the edge of a card lying on the one before.
            val rim = (px * 0.018f).roundToInt()
            Text(text, style = base.copy(color = androidx.compose.ui.graphics.lerp(color, Color.Black, 0.5f), shadow = cardShadow), modifier = Modifier.offset { IntOffset(-rim, 0) })
            Text(text, style = base.copy(color = color))
        } else Text(text, style = base.copy(color = color, shadow = Shadow(shadow, blurRadius = 6f)))
        return
    }
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    var pos by remember { mutableStateOf(Offset.Zero) }
    val edge = with(density) { (1f + style.font.clamp(style.weight) / 600f).dp.toPx() * (size.value / 84f).coerceAtLeast(1f) }
    // Glass takes the clock colour as its tint: clear (auto), frosted white, smoked, or coloured.
    val frost = when (style.color) {
        ClockColor.AUTO -> listOf(Color.White.copy(alpha = 0.42f), Color.White.copy(alpha = 0.16f), Color.White.copy(alpha = 0.26f))
        ClockColor.WHITE -> listOf(Color.White.copy(alpha = 0.75f), Color.White.copy(alpha = 0.55f), Color.White.copy(alpha = 0.62f))
        ClockColor.BLACK -> listOf(Color.Black.copy(alpha = 0.35f), Color.Black.copy(alpha = 0.5f), Color.Black.copy(alpha = 0.45f))
        ClockColor.COLOR -> style.tint().let { t -> val a = 0.25f + 0.45f * style.intensity / 100f; listOf(t.copy(alpha = a * 0.8f), t.copy(alpha = a), t.copy(alpha = a * 0.9f)) }
    }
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
        // Edges first, as offset copies (a stroke would trace the overlapping parts inside the digits):
        // light catches the top-left edge, a soft shade the bottom-right one.
        Text(text, style = base.copy(color = Color.Black.copy(alpha = 0.18f), shadow = if (card) cardShadow else Shadow(Color.Black.copy(alpha = 0.25f), Offset(0f, 8f), blurRadius = 22f)), modifier = Modifier.offset { IntOffset(edge.roundToInt(), edge.roundToInt()) })
        Text(text, style = base.copy(color = Color.White.copy(alpha = 0.92f)), modifier = Modifier.offset { IntOffset(-edge.roundToInt(), -edge.roundToInt()) })
        // The glass body: the wallpaper behind, magnified a little, as a lens would.
        Text(text, style = base.copy(brush = lens))
        // Frost and light: whiter at the top, as light falls on glass.
        Text(text, style = base.copy(brush = Brush.verticalGradient(frost)))
    }
}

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

/**
 * Clock settings for the «Оформление» screen: font tiles (three rows of four), weight, size,
 * digits overlapping like cards, colour (auto, white, black, own colour with its intensity) and look.
 */
@Composable
fun ClockEditor(p: Prefs) {
    val ink = LocalInk.current
    Column(Modifier.padding(horizontal = 18.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(stringResource(R.string.clock_font), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        for (row in ClockFont.entries.chunked(4)) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for (f in row) {
                val chosen = f == p.clockFont
                Column(
                    Modifier.weight(1f).height(74.dp).glass(RoundedCornerShape(20.dp), extraWhite = if (chosen) 0.42f else 0.08f)
                        .clickable(MutableInteractionSource(), null) { p.changeClockFont(f) },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                ) {
                    val fam = remember(f, p.clockWeight) { f.family(p.clockWeight) }
                    Text("12", color = ink.text, style = TextStyle(fontSize = 28.sp, fontFamily = fam, fontWeight = FontWeight(f.clamp(p.clockWeight))))
                    Text(f.title(), color = ink.text.copy(alpha = 0.75f), fontSize = 10.sp, maxLines = 1, fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal)
                }
            }
        }
    }
    LabeledSlider(stringResource(R.string.clock_weight), p.clockWeight, 100..900, "${p.clockFont.clamp(p.clockWeight)}", { p.changeClockWeight((it + 50) / 100 * 100) })
    LabeledSlider(stringResource(R.string.clock_size), p.clockSize, 60..200, "${p.clockSize}", { p.changeClockSize((it + 2) / 4 * 4) })
    LabeledSlider(stringResource(R.string.clock_overlap), p.clockOverlap, 0..40, if (p.clockOverlap == 0) stringResource(R.string.off) else "${p.clockOverlap}%", p::changeClockOverlap)
    ChoiceRow(stringResource(R.string.clock_look), listOf(false to stringResource(R.string.clock_plain), true to stringResource(R.string.clock_glass)), p.clockGlass, p::changeClockGlass)
    ChoiceRow(
        stringResource(R.string.clock_color),
        listOf(ClockColor.AUTO to stringResource(R.string.auto), ClockColor.WHITE to stringResource(R.string.white_pl), ClockColor.BLACK to stringResource(R.string.black_pl), ClockColor.COLOR to stringResource(R.string.clock_own)),
        p.clockColor, p::changeClockColor,
    )
    if (p.clockColor == ClockColor.COLOR) {
        HueSlider(p.clockHue, p::changeClockHue)
        LabeledSlider(stringResource(R.string.clock_intensity), p.clockIntensity, 0..100, "${p.clockIntensity}%", p::changeClockIntensity)
    }
}

/** A hue strip (all colours) with a white ring at the chosen one. */
@Composable
private fun HueSlider(hue: Int, onChange: (Int) -> Unit) {
    val ink = LocalInk.current
    Column(Modifier.padding(horizontal = 18.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(stringResource(R.string.clock_hue), color = ink.text, fontSize = 15.sp, fontWeight = FontWeight.Medium)
        val stops = (0..6).map { Color.hsv(it * 60f % 360f, 0.75f, 0.92f) }
        androidx.compose.foundation.Canvas(
            Modifier.fillMaxWidth().height(30.dp)
                .pointerInput(Unit) {
                    detectTapGestures { o -> onChange((o.x / size.width * 359).roundToInt().coerceIn(0, 359)) }
                }
                .pointerInput(Unit) {
                    detectHorizontalDragGestures { ch, _ -> onChange((ch.position.x / size.width * 359).roundToInt().coerceIn(0, 359)) }
                },
        ) {
            val r = size.height / 2
            drawRoundRect(Brush.horizontalGradient(stops), topLeft = Offset(0f, r * 0.4f), size = Size(size.width, r * 1.2f), cornerRadius = androidx.compose.ui.geometry.CornerRadius(r, r))
            val x = (hue / 359f * size.width).coerceIn(r, size.width - r)
            drawCircle(Color.hsv(hue.toFloat(), 0.75f, 0.92f), r * 0.8f, Offset(x, r))
            drawCircle(Color.White, r * 0.8f, Offset(x, r), style = androidx.compose.ui.graphics.drawscope.Stroke(r * 0.22f))
        }
    }
}
