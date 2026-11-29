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

data class ClockStyle(val font: ClockFont = ClockFont.SYSTEM, val weight: Int = 300, val glass: Boolean = false)

val LocalClockStyle = staticCompositionLocalOf { ClockStyle() }

fun Prefs.clockStyle() = ClockStyle(clockFont, clockWeight, clockGlass)

/**
 * The time in the chosen font. Liquid glass: the digits are clear glass that magnify the
 * wallpaper behind them, with a light rim and a soft shadow, like the cards.
 */
@Composable
fun ClockText(text: String, size: TextUnit, style: ClockStyle = LocalClockStyle.current) {
    val ink = LocalInk.current
    val family = remember(style.font, style.weight) { style.font.family(style.weight) }
    val weight = FontWeight(style.font.clamp(style.weight))
    val base = TextStyle(fontSize = size, fontFamily = family, fontWeight = weight, fontFeatureSettings = "tnum")
    if (!style.glass) {
        Text(text, style = base.copy(color = ink.text, shadow = Shadow(ink.shadow, blurRadius = 6f)))
        return
    }
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    var pos by remember { mutableStateOf(Offset.Zero) }
    val density = LocalDensity.current
    val edge = with(density) { (1f + style.font.clamp(style.weight) / 600f).dp.toPx() }
    Box(Modifier.onGloballyPositioned { pos = it.positionInWindow() }) {
        // The glass body: the wallpaper behind, magnified a little and lit, as a lens would.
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
        Text(text, style = base.copy(color = Color.Black.copy(alpha = 0.18f), shadow = Shadow(Color.Black.copy(alpha = 0.25f), Offset(0f, 8f), blurRadius = 22f)), modifier = Modifier.offset { IntOffset(edge.roundToInt(), edge.roundToInt()) })
        Text(text, style = base.copy(color = Color.White.copy(alpha = 0.92f)), modifier = Modifier.offset { IntOffset(-edge.roundToInt(), -edge.roundToInt()) })
        // The glass body: the wallpaper behind, magnified a little, as a lens would.
        Text(text, style = base.copy(brush = lens))
        // Frost and light: whiter at the top, as light falls on glass.
        Text(text, style = base.copy(brush = Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.42f), Color.White.copy(alpha = 0.16f), Color.White.copy(alpha = 0.26f)))))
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

/** Long press on the clock: font, weight and look, with the clock itself as the preview above. */
@Composable
fun ClockOverlay(p: Prefs, onDismiss: () -> Unit) {
    val ink = LocalInk.current
    Box(Modifier.fillMaxSize().clickable(MutableInteractionSource(), null, onClick = onDismiss)) {
        Column(
            Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(horizontal = SIDE).padding(bottom = 16.dp)
                .fillMaxWidth().glass(RoundedCornerShape(30.dp), extraWhite = 0.23f)
                .clickable(MutableInteractionSource(), null) {}
                .padding(vertical = 8.dp),
        ) {
            Text(stringResource(R.string.sec_clock), color = ink.text.copy(alpha = 0.7f), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.6.sp, modifier = Modifier.padding(start = 18.dp, top = 8.dp, bottom = 4.dp))
            ClockEditor(p)
        }
    }
}

/** Font tiles (three rows of four), the weight slider and plain / liquid glass. */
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
    ChoiceRow(stringResource(R.string.clock_look), listOf(false to stringResource(R.string.clock_plain), true to stringResource(R.string.clock_glass)), p.clockGlass, p::changeClockGlass)
}
