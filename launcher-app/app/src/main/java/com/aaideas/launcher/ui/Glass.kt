package com.aaideas.launcher.ui

import androidx.compose.foundation.shape.CornerBasedShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

/** The blurred wallpaper every glass element shows through, and the window size it covers. */
/** [sharp]: the wallpaper itself, which the liquid lens bends (blur hides any bending). */
class Backdrop(val blurred: ImageBitmap?, val window: IntSize, val sharp: ImageBitmap? = null, val mid: ImageBitmap? = null, val frosted: ImageBitmap? = null)

/** Glass settings from Настройки → Стекло. All 0..1. */
data class GlassStyle(val whiteness: Float, val tintStrength: Float, val rim: Float = 0.75f, val liquid: Boolean = false)

/** Text colour on the wallpaper: dark (owner's choice for "Море") or light. */
data class Ink(val text: Color, val shadow: Color)

val LocalBackdrop = staticCompositionLocalOf { Backdrop(null, IntSize.Zero) }
val LocalGlass = staticCompositionLocalOf { GlassStyle(0.11f, 0.9f) }
val LocalInk = staticCompositionLocalOf { Ink(Color(0xFF1B1F24), Color(0x66FFFFFF)) }

val IconShape = RoundedCornerShape(30)

/**
 * The one glass engine every part of the launcher draws with (icons, widgets, dock, search,
 * menus, the clock): the same wallpaper sampling, smoothing and lens, so glass looks the same
 * everywhere (owner, 29.11: «движок стекла должен быть один»).
 */
object GlassEngine {
    /**
     * The wallpaper (sharp or blurred) as it lies behind an element, as a brush that fills any
     * outline with smoothed edges. Made once; [place] moves it as the element moves (pages
     * scrolling), without making anything new on each frame.
     */
    class Fill(img: ImageBitmap, private val window: IntSize) {
        private val k = if (img.width == 0) 1f else window.width / img.width.toFloat()
        private val shader = androidx.compose.ui.graphics.ImageShader(img, androidx.compose.ui.graphics.TileMode.Mirror, androidx.compose.ui.graphics.TileMode.Mirror).also {
            // Smooth (bilinear) sampling, so a stretched low-resolution photo never shows steps.
            if (android.os.Build.VERSION.SDK_INT >= 33) (it as? android.graphics.BitmapShader)?.filterMode = android.graphics.BitmapShader.FILTER_MODE_LINEAR
        }
        private val m = android.graphics.Matrix()
        val brush = androidx.compose.ui.graphics.ShaderBrush(shader)
        /** [magnify] around [center] (in the element): glass that is thick in the middle, like the clock's digits. */
        fun place(pos: Offset, magnify: Float = 1f, center: Offset = Offset.Zero): androidx.compose.ui.graphics.ShaderBrush {
            m.setScale(k, k); m.postTranslate(-pos.x, -pos.y)
            if (magnify != 1f) m.postScale(magnify, magnify, center.x, center.y)
            shader.setLocalMatrix(m)
            return brush
        }
    }
}

/**
 * Glass: the blurred wallpaper behind this element, a white sheen, an optional
 * app-colour tint, a highlight at the top-left and a light rim.
 *
 * The blurred wallpaper is drawn at the element's window position, so it lines up
 * with the real wallpaper and the element looks see-through. Position changes
 * (pages scrolling) only redraw, they never recompose.
 */
fun Modifier.glass(
    shape: Shape,
    tint: Color? = null,
    tint2: Color? = null,
    /** The icon's colour picture (GlassIcon.field): drawn soft under the glyph instead of one colour. */
    tintImage: ImageBitmap? = null,
    extraWhite: Float = 0f,
    tintScale: Float = 1f,
): Modifier = composed {
    val backdrop = LocalBackdrop.current
    val style = LocalGlass.current
    var pos by remember { mutableStateOf(Offset.Zero) }
    this
        .onGloballyPositioned { pos = it.positionInWindow() }
        .drawWithCache {
            val path = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
            val white = (style.whiteness + extraWhite).coerceIn(0f, 0.9f)
            val sheen = Brush.linearGradient(
                listOf(Color.White.copy(alpha = (white + 0.08f).coerceAtMost(1f)), Color.White.copy(alpha = white * 0.4f), Color.White.copy(alpha = white * 0.8f)),
                start = Offset.Zero, end = Offset(size.width, size.height),
            )
            val t = (style.tintStrength * tintScale).coerceIn(0f, 1f)
            val tintBrush = if (tintImage != null) null else tint?.takeIf { t > 0f }?.let {
                if (tint2 != null) Brush.linearGradient(
                    listOf(it.copy(alpha = t), tint2.copy(alpha = t)),
                    start = Offset.Zero, end = Offset(size.width, size.height),
                ) else Brush.radialGradient(
                    listOf(it.copy(alpha = t), it.copy(alpha = t * 0.55f)),
                    center = Offset(size.width / 2f, size.height * 0.65f),
                    radius = size.maxDimension * 0.8f,
                )
            }
            val highlight = Brush.radialGradient(
                listOf(Color.White.copy(alpha = 0.42f * style.rim), Color.Transparent),
                center = Offset(size.width * 0.28f, size.height * 0.04f),
                radius = size.maxDimension * 0.62f,
            )
            val rim = Brush.linearGradient(
                listOf(Color.White.copy(alpha = 0.95f * style.rim), Color.White.copy(alpha = 0.22f * style.rim), Color.White.copy(alpha = 0.55f * style.rim)),
                start = Offset.Zero, end = Offset(size.width, size.height),
            )
                    val stroke = Stroke(width = 1.dp.toPx())
            val img = backdrop.blurred
            val corner = (shape as? CornerBasedShape)?.topStart?.toPx(size, this) ?: 0f
            val fill = img?.let { GlassEngine.Fill(it, backdrop.window) }
            val lens = if (style.liquid && img != null) LiquidLens.brush(backdrop.sharp ?: img, backdrop.mid ?: backdrop.sharp ?: img, img, backdrop.window, size, corner, density) else null
            // Every layer is filled into the outline itself, never clipped to it: a clip on the
            // phone's GPU has no smoothing, which left stepped corners (owner, 29.11: «зубчатость»).
            val tintFill = tintImage?.takeIf { t > 0f }?.let { ti ->
                val sh = androidx.compose.ui.graphics.ImageShader(ti, androidx.compose.ui.graphics.TileMode.Clamp, androidx.compose.ui.graphics.TileMode.Clamp)
                sh.setLocalMatrix(android.graphics.Matrix().apply { setScale(size.width / ti.width, size.height / ti.height) })
                androidx.compose.ui.graphics.ShaderBrush(sh)
            }
            onDrawBehind {
                if (lens != null) {
                    // The lens bends the wallpaper itself and draws its own rim and light.
                    LiquidLens.place(lens, pos, size)
                    drawPath(path, lens.brush)
                    drawPath(path, Color.White.copy(alpha = white * 0.6f))
                    tintBrush?.let { drawPath(path, it) }
                    tintFill?.let { drawPath(path, it, alpha = t) }
                } else {
                    fill?.let { drawPath(path, it.place(pos)) }
                    drawPath(path, sheen)
                    tintBrush?.let { drawPath(path, it) }
                    tintFill?.let { drawPath(path, it, alpha = t) }
                    drawPath(path, highlight)
                }
                if (lens == null) drawPath(path, rim, style = stroke)
                else drawPath(path, Color.White.copy(alpha = 0.35f * style.rim), style = stroke)
            }
        }
}
