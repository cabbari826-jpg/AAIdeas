package com.aaideas.launcher.ui

import android.graphics.Matrix
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.toPixelMap
import com.aaideas.launcher.data.GlassIcon

/**
 * An app's colours, the same everywhere in Şüşə (studio rule: one design language): the icon,
 * the player, its progress, the island. Taken from the glass icon: [field] is the icon's colours
 * laid out where they are in the original (Google Photos' four, Instagram's gradient);
 * a one-colour app has just [main]. [ink] is the text/glyph colour that reads on it.
 */
class Palette(val main: Color, val second: Color? = null, val field: ImageBitmap? = null, val ink: Color = Color.White) {

    /** Up to four distinct colours, in reading order (for bars, lines, small marks). */
    val colors: List<Color> by lazy {
        val out = ArrayList<Color>()
        fun add(c: Color) { if (out.none { dist(it, c) < 0.12f }) out += c }
        field?.let { f ->
            val px = f.toPixelMap()
            for ((x, y) in listOf(0.2f to 0.2f, 0.8f to 0.2f, 0.8f to 0.8f, 0.2f to 0.8f, 0.5f to 0.5f))
                add(px[(x * (f.width - 1)).toInt(), (y * (f.height - 1)).toInt()].copy(alpha = 1f))
        }
        add(main); second?.let { add(it) }
        out.take(4)
    }

    /** Draw it with an alpha of your own. The colours as a brush across [size]: the icon's colour picture stretched soft, or its gradient, or the one colour. */
    fun brush(size: Size): Brush {
        field?.let { f ->
            return object : ShaderBrush() {
                override fun createShader(size: Size): Shader = ImageShader(f, TileMode.Clamp, TileMode.Clamp).apply {
                    setLocalMatrix(Matrix().apply { setScale(size.width / f.width, size.height / f.height) })
                }
            }
        }
        val cs = listOfNotNull(main, second)
        return if (cs.size > 1) Brush.linearGradient(cs, Offset.Zero, Offset(size.width, size.height)) else Brush.linearGradient(listOf(cs[0], cs[0]))
    }

    /** A gradient through all the colours, lightened by [light] (0..1) so it reads as a line on the tinted glass. */
    fun lineBrush(light: Float = 0.7f): Brush {
        val cs = colors.map { lerp(it, Color.White, light) }
        return if (cs.size > 1) Brush.horizontalGradient(cs) else Brush.horizontalGradient(listOf(cs[0], cs[0]))
    }

    /**
     * The app's two key colours as a soft two-tone palette, for big surfaces (the player and its
     * progress): the main colour and the one that differs most from it; a one-colour app gets a
     * deep shade of its own colour. The full colour picture stays for the icons.
     */
    val duo: Palette by lazy {
        val first = colors.firstOrNull() ?: main
        val other = colors.drop(1).maxByOrNull { dist(it, first) }?.takeIf { dist(it, first) > 0.25f } ?: lerp(first, Color.Black, 0.5f)
        Palette(first, other, null, ink)
    }

    companion object {
        fun of(icon: GlassIcon?, custom: Int? = null): Palette? = when {
            custom != null -> Palette(Color(custom))
            icon != null -> Palette(Color(icon.color), icon.color2?.let { Color(it) }, icon.field, Color(icon.glyphColor))
            else -> null
        }

        private fun dist(a: Color, b: Color) = kotlin.math.abs(a.red - b.red) + kotlin.math.abs(a.green - b.green) + kotlin.math.abs(a.blue - b.blue)
    }
}

/** The palette of an app by package name (from its glass icon or the owner's colour); null when unknown. */
val LocalAppPalette = staticCompositionLocalOf<(String) -> Palette?> { { null } }
