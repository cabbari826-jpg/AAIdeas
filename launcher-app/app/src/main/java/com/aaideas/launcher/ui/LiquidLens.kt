package com.aaideas.launcher.ui

import android.graphics.BitmapShader
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.unit.IntSize

/**
 * "Жидкое стекло" (Android 13+): inside a glass element the wallpaper is drawn again through an
 * AGSL lens, like a slab of thick glass. The middle shows the wallpaper clear; along the
 * rounded edge the picture from just outside is pulled in and squeezed (refraction) with a
 * slight colour split (dispersion, taken from the soft copy so busy photos never turn into rainbow speckles), a bright line catches the light along the top-left edge and a soft shadow sits
 * along the bottom-right one. Plain glass, by contrast, is flat frosted blur.
 */
object LiquidLens {
    val supported: Boolean get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU

    /** How much the wallpaper photo is enlarged to fill the screen (set when it loads). */
    @Volatile var stretch = 1f

    const val SHADER = """
uniform shader wall;
uniform shader mid;
uniform shader soft;
uniform float2 size;
uniform float2 origin;
uniform float scaleWall;
uniform float scaleMid;
uniform float scaleSoft;
uniform float radius;
uniform float depth;
uniform float bevel;
uniform float dispersion;
uniform float lowRes;

float sdRound(float2 p, float2 b, float r) {
    float2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
half3 softAt(float2 w) { return soft.eval(w * scaleSoft).rgb; }

half4 main(float2 xy) {
    float2 halfSize = size * 0.5;
    float2 p = xy - halfSize;
    float r = min(radius, min(halfSize.x, halfSize.y));
    float d = sdRound(p, halfSize, r);
    float e = 0.75;
    float2 n = float2(sdRound(p + float2(e, 0.0), halfSize, r) - sdRound(p - float2(e, 0.0), halfSize, r),
                      sdRound(p + float2(0.0, e), halfSize, r) - sdRound(p - float2(0.0, e), halfSize, r));
    n = n / max(length(n), 0.0001);
    // 0 in the middle, 1 at the very edge: a rounded glass slab.
    float t = clamp(1.0 + d / bevel, 0.0, 1.0);
    // Near the edge the glass gathers the picture from just outside the panel. The pull only
    // grows towards the edge, so the picture is squeezed smoothly and never folds or tears.
    float2 base = origin + xy + n * (t * t * depth);
    // Squeezed detail would flicker and break into steps on busy photos, so the edge leans on
    // softer copies of the wallpaper: sharp in the middle, slightly soft, then frosted at the rim.
    // Smoothing: near the rim one screen pixel gathers several wallpaper pixels, and a single
    // sample there gives jagged steps on sharp lines. Four samples spread over the area the pixel
    // really covers (wider across the rim, where the picture is squeezed) average them out.
    float squeeze = 1.0 + 2.0 * t * depth / bevel;
    float2 tg = float2(-n.y, n.x);
    // Eight samples on two rotated grids (was four): smooth lines even where the rim squeezes most.
    float2 a1 = n * (0.375 * squeeze) + tg * 0.125;
    float2 a2 = n * (0.125 * squeeze) - tg * 0.375;
    float2 a3 = n * (0.25 * squeeze) + tg * 0.25;
    float2 a4 = n * (0.4375 * squeeze) - tg * 0.0625;
    half3 w = (wall.eval((base + a1) * scaleWall).rgb + wall.eval((base - a1) * scaleWall).rgb
             + wall.eval((base + a2) * scaleWall).rgb + wall.eval((base - a2) * scaleWall).rgb
             + wall.eval((base + a3) * scaleWall).rgb + wall.eval((base - a3) * scaleWall).rgb
             + wall.eval((base + a4) * scaleWall).rgb + wall.eval((base - a4) * scaleWall).rgb) * 0.125;
    // A low-resolution or heavily compressed photo: its blocks and steps would be bent and
    // magnified, so the lens leans on the softened copy sooner (the middle stays as it was).
    half3 sharp = mix(w, mid.eval(base * scaleMid).rgb, clamp(t * (1.6 + 2.4 * lowRes) + 0.15 * lowRes, 0.0, 1.0));
    half3 blurred = softAt(base);
    float3 c = mix(sharp, blurred, 0.30 + 0.45 * t * t);
    // Colour split only from the soft copy: a faint warm/cool fringe, never rainbow speckles.
    float2 split = n * dispersion * t * t * t;
    c.r += softAt(base - split).r - blurred.r;
    c.b += softAt(base + split).b - blurred.b;
    float facing = dot(n, normalize(float2(-1.0, -1.3)));
    float edge = smoothstep(-3.5, -0.5, d);
    // On a light wallpaper a white rim disappears, so a hairline shadow takes over.
    float bright = clamp((dot(c, float3(0.3, 0.59, 0.11)) - 0.55) / 0.35, 0.0, 1.0);
    float rim = edge * (0.85 * max(facing, 0.0) + 0.30 * max(-facing, 0.0)) * (1.0 - 0.5 * bright);
    float sheen = pow(t, 2.5) * 0.22 * max(facing + 0.4, 0.0);
    float line = smoothstep(1.4, 0.0, abs(d + 1.2));
    float shade = pow(t, 2.0) * 0.18 * max(-facing, 0.0) + line * 0.22 * bright;
    c = mix(c, float3(1.0), clamp(rim + sheen, 0.0, 1.0));
    c = c * (1.0 - shade);
    return half4(half3(clamp(c, 0.0, 1.0)), 1.0);
}
"""

    /** One element's lens; [place] moves it when pages scroll, without rebuilding. */
    class Lens(val shader: Any, val brush: ShaderBrush)

    /**
     * Making a lens compiles the shader, which takes milliseconds. Every element used to make its
     * own, so each page that slid in stalled for a moment (the first run of the check showed it).
     * Elements of the same size and shape on the same wallpaper now share one lens: all icons share
     * one, the dock another. Each draws it at its own place ([place] just before drawing).
     */
    private data class Key(val wall: ImageBitmap, val mid: ImageBitmap, val soft: ImageBitmap, val window: IntSize, val w: Int, val h: Int, val corner: Int, val density: Float)
    private val cache = object : LinkedHashMap<Key, Lens>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Key, Lens>?) = size > 48
    }

    /** Null when the phone can't compile the shader: the element then falls back to plain glass. */
    fun brush(wall: ImageBitmap, mid: ImageBitmap, soft: ImageBitmap, window: IntSize, size: Size, corner: Float, density: Float): Lens? =
        if (!supported || window.width == 0) null else synchronized(cache) {
            val k = Key(wall, mid, soft, window, size.width.toInt(), size.height.toInt(), corner.toInt(), density)
            cache[k] ?: runCatching { make(wall, mid, soft, window, size, corner, density) }.getOrNull()?.also { cache[k] = it }
        }

    fun place(lens: Lens, pos: Offset, size: Size) {
        if (Build.VERSION.SDK_INT >= 33) runCatching { (lens.shader as RuntimeShader).setFloatUniform("origin", pos.x, pos.y) }
    }

    @RequiresApi(33)
    private fun make(wall: ImageBitmap, mid: ImageBitmap, soft: ImageBitmap, window: IntSize, size: Size, corner: Float, density: Float): Lens {
        val s = RuntimeShader(SHADER)
        // Smooth (linear) sampling: without it the bent picture comes out in steps and colour blocks.
        fun input(img: ImageBitmap) = BitmapShader(img.asAndroidBitmap(), Shader.TileMode.MIRROR, Shader.TileMode.MIRROR)
            .apply { filterMode = BitmapShader.FILTER_MODE_LINEAR }
        s.setInputShader("wall", input(wall))
        s.setInputShader("mid", input(mid))
        s.setInputShader("soft", input(soft))
        val small = minOf(size.width, size.height)
        s.setFloatUniform("size", size.width, size.height)
        s.setFloatUniform("origin", 0f, 0f)
        s.setFloatUniform("scaleWall", wall.width.toFloat() / window.width)
        s.setFloatUniform("scaleMid", mid.width.toFloat() / window.width)
        s.setFloatUniform("scaleSoft", soft.width.toFloat() / window.width)
        s.setFloatUniform("radius", corner)
        val bevel = minOf(small * 0.45f, 22f * density)
        s.setFloatUniform("bevel", bevel)
        s.setFloatUniform("depth", bevel * 0.9f)
        s.setFloatUniform("dispersion", 0.8f * density)
        // How far the photo is stretched to fill the screen: 0 when it has the screen's
        // resolution or more, 1 when it has half or less.
        s.setFloatUniform("lowRes", (maxOf(stretch, window.width / wall.width.toFloat()) - 1f).coerceIn(0f, 1f))
        return Lens(s, ShaderBrush(s))
    }
}
