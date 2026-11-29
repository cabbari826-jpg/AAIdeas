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
 * AGSL lens, like a drop of thick glass. The middle shows the wallpaper clear and slightly
 * magnified; towards the rounded edge it bends strongly inward (refraction) with split colours
 * (dispersion), a bright line catches the light along the top-left edge and a soft shadow sits
 * along the bottom-right one. Plain glass, by contrast, is flat frosted blur.
 */
object LiquidLens {
    val supported: Boolean get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU

    const val SHADER = """
uniform shader wall;
uniform shader soft;
uniform float2 size;
uniform float2 origin;
uniform float scaleWall;
uniform float scaleSoft;
uniform float radius;
uniform float depth;
uniform float bevel;
uniform float dispersion;
uniform float frost;

float sdRound(float2 p, float2 b, float r) {
    float2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
half3 at(float2 window) {
    return mix(wall.eval(window * scaleWall).rgb, soft.eval(window * scaleSoft).rgb, frost);
}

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
    float bend = (1.0 - sqrt(1.0 - t * t)) * depth;
    // Slight magnification in the middle, strong inward bend at the edge.
    float2 base = origin + halfSize + p * 0.92 - n * bend;
    float2 split = n * dispersion * t * t;
    float3 c = float3(at(base - split).r, at(base).g, at(base + split).b);
    float facing = dot(n, normalize(float2(-1.0, -1.3)));
    float edge = smoothstep(-3.0, 0.0, d);
    float rim = edge * (0.85 * max(facing, 0.0) + 0.30 * max(-facing, 0.0));
    float sheen = pow(t, 2.5) * 0.22 * max(facing + 0.4, 0.0);
    float shade = pow(t, 2.0) * 0.18 * max(-facing, 0.0);
    c = mix(c, float3(1.0), clamp(rim + sheen, 0.0, 1.0));
    c = c * (1.0 - shade);
    return half4(half3(c), 1.0);
}
"""

    /** One element's lens; [place] moves it when pages scroll, without rebuilding. */
    class Lens(val shader: Any, val brush: ShaderBrush)

    /** Null when the phone can't compile the shader: the element then falls back to plain glass. */
    fun brush(wall: ImageBitmap, soft: ImageBitmap, window: IntSize, size: Size, corner: Float): Lens? =
        if (!supported || window.width == 0) null else runCatching { make(wall, soft, window, size, corner) }.getOrNull()

    fun place(lens: Lens, pos: Offset, size: Size) {
        if (Build.VERSION.SDK_INT >= 33) runCatching { (lens.shader as RuntimeShader).setFloatUniform("origin", pos.x, pos.y) }
    }

    @RequiresApi(33)
    private fun make(wall: ImageBitmap, soft: ImageBitmap, window: IntSize, size: Size, corner: Float): Lens {
        val s = RuntimeShader(SHADER)
        s.setInputShader("wall", BitmapShader(wall.asAndroidBitmap(), Shader.TileMode.CLAMP, Shader.TileMode.CLAMP))
        s.setInputShader("soft", BitmapShader(soft.asAndroidBitmap(), Shader.TileMode.CLAMP, Shader.TileMode.CLAMP))
        val small = minOf(size.width, size.height)
        s.setFloatUniform("size", size.width, size.height)
        s.setFloatUniform("origin", 0f, 0f)
        s.setFloatUniform("scaleWall", wall.width.toFloat() / window.width)
        s.setFloatUniform("scaleSoft", soft.width.toFloat() / window.width)
        s.setFloatUniform("radius", corner)
        s.setFloatUniform("depth", small * 0.42f)
        s.setFloatUniform("bevel", minOf(small * 0.42f, corner * 1.6f + 10f))
        s.setFloatUniform("dispersion", 9f)
        s.setFloatUniform("frost", 0.35f)
        return Lens(s, ShaderBrush(s))
    }
}
