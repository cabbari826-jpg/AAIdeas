package com.aaideas.launcher.ui

import android.graphics.BlurMaskFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.core.content.res.ResourcesCompat
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Batteries
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.util.Calendar
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/** How the second hand moves: gliding, stepping once a second, or no second hand. */
enum class Seconds { SMOOTH, TICK, NONE }

/**
 * The analog clock faces the owner picked (29.11, all sixteen of the catalogue). Each draws itself
 * in a unit space: the dial's radius is 1, the centre is 0,0, 12 o'clock is up.
 */
enum class AnalogFace(val seconds: Seconds, val title: Int, val glass: Boolean = false) {
    MARKS(Seconds.SMOOTH, R.string.af_marks),
    NUMBERS(Seconds.NONE, R.string.af_numbers),
    DOTS(Seconds.TICK, R.string.af_dots),
    DARK(Seconds.SMOOTH, R.string.af_dark),
    LIGHT(Seconds.NONE, R.string.af_light),
    GLASS(Seconds.SMOOTH, R.string.af_glass, glass = true),
    CLASSIC(Seconds.TICK, R.string.af_classic),
    PILOT(Seconds.SMOOTH, R.string.af_pilot),
    STATION(Seconds.TICK, R.string.af_station),
    DUO(Seconds.SMOOTH, R.string.af_duo),
    ARC(Seconds.SMOOTH, R.string.af_arc),
    MINIMAL_DARK(Seconds.NONE, R.string.af_minimal_dark),
    MINIMAL_LIGHT(Seconds.TICK, R.string.af_minimal_light),
    SCALE(Seconds.SMOOTH, R.string.af_scale),
    COMPLICATIONS(Seconds.SMOOTH, R.string.af_complications),
    OPEN_HEART(Seconds.TICK, R.string.af_open_heart),
}

/** What a face may show besides the time: battery of the phone and of headphones (null when unknown). */
class DialInfo(val phone: Int?, val buds: Int?)

/** Screenshots and previews: a fixed time, so nothing animates. */
val LocalFrozenTime = androidx.compose.runtime.staticCompositionLocalOf<Long?> { null }

private const val TAU = (PI * 2).toFloat()

/**
 * Draws on an android Canvas already moved to the dial's centre and scaled so the radius is 1.
 * With [shadow] on, everything is drawn once more first as a soft blurred shade a little below,
 * the way a real hand throws a shadow on the dial (never a sharp copy).
 */
private class Dial(val c: android.graphics.Canvas, val sans: Typeface, val serif: Typeface) {
    val p = Paint(Paint.ANTI_ALIAS_FLAG)
    var shade = false
    var shadeAlpha = 0.3f

    private fun col(color: Int): Int = if (shade) android.graphics.Color.argb((shadeAlpha * 255 * android.graphics.Color.alpha(color) / 255f).toInt(), 0, 0, 0) else color

    fun shadowed(alpha: Float, block: () -> Unit) {
        if (alpha > 0f) {
            shade = true; shadeAlpha = alpha
            p.maskFilter = BlurMaskFilter(0.035f, BlurMaskFilter.Blur.NORMAL)
            c.save(); c.translate(0f, 0.018f); block(); c.restore()
            p.maskFilter = null; shade = false
        }
        block()
    }

    fun fill(color: Int) { p.reset(); p.isAntiAlias = true; p.style = Paint.Style.FILL; p.color = col(color); if (shade) p.maskFilter = BlurMaskFilter(0.035f, BlurMaskFilter.Blur.NORMAL) }
    fun stroke(color: Int, w: Float, cap: Paint.Cap = Paint.Cap.ROUND) { fill(color); p.style = Paint.Style.STROKE; p.strokeWidth = w; p.strokeCap = cap }

    fun disc(r: Float, color: Int) { fill(color); c.drawCircle(0f, 0f, r, p) }
    fun disc(r: Float, shader: Shader) { fill(android.graphics.Color.WHITE); if (!shade) p.shader = shader; c.drawCircle(0f, 0f, r, p); p.shader = null }
    fun dot(x: Float, y: Float, r: Float, color: Int) { fill(color); c.drawCircle(x, y, r, p) }
    fun ring(r: Float, w: Float, color: Int) { stroke(color, w); c.drawCircle(0f, 0f, r, p) }

    fun hand(angle: Float, len: Float, back: Float, w: Float, color: Int, cap: Paint.Cap = Paint.Cap.ROUND) {
        stroke(color, w, cap)
        c.save(); c.rotate(Math.toDegrees(angle.toDouble()).toFloat()); c.drawLine(0f, back, 0f, -len, p); c.restore()
    }

    fun taper(angle: Float, len: Float, w: Float, color: Int) {
        fill(color)
        val path = Path().apply { moveTo(0f, 0.08f); quadTo(w, -len * 0.35f, 0f, -len); quadTo(-w, -len * 0.35f, 0f, 0.08f); close() }
        c.save(); c.rotate(Math.toDegrees(angle.toDouble()).toFloat()); c.drawPath(path, p); c.restore()
    }

    fun ticks(n: Int, r1: Float, r2: Float, w: Float, color: Int, every: Int = 1, r1b: Float? = null, wb: Float? = null) {
        for (i in 0 until n) {
            val major = i % every == 0
            stroke(color, if (major) (wb ?: w) else w)
            c.save(); c.rotate(i * 360f / n); c.drawLine(0f, -(if (major && r1b != null) r1b else r1), 0f, -r2, p); c.restore()
        }
    }

    fun dots(n: Int, r: Float, size: Float, color: Int, every: Int = 0, sizeB: Float = size) {
        for (i in 0 until n) {
            val a = i.toFloat() / n * TAU - TAU / 4
            dot(cos(a) * r, sin(a) * r, if (every > 0 && i % every == 0) sizeB else size, color)
        }
    }

    fun text(s: String, x: Float, y: Float, size: Float, color: Int, face: Typeface = sans, bold: Boolean = false) {
        fill(color); p.typeface = face; p.textSize = size; p.textAlign = Paint.Align.CENTER; p.isFakeBoldText = bold; p.isLinearText = true; p.isSubpixelText = true
        val fm = p.fontMetrics
        c.drawText(s, x, y - (fm.ascent + fm.descent) / 2f, p)
        p.isFakeBoldText = false
    }

    fun numerals(list: List<String>, r: Float, size: Float, color: Int, face: Typeface = sans, bold: Boolean = false) {
        list.forEachIndexed { i, s ->
            if (s.isEmpty()) return@forEachIndexed
            val a = i.toFloat() / list.size * TAU - TAU / 4
            text(s, cos(a) * r, sin(a) * r, size, color, face, bold)
        }
    }

    fun box(x: Float, y: Float, w: Float, h: Float, text: String, size: Float, bg: Int, fg: Int, frame: Int) {
        fill(frame); c.drawRect(x - w / 2 - 0.012f, y - h / 2 - 0.012f, x + w / 2 + 0.012f, y + h / 2 + 0.012f, p)
        fill(bg); c.drawRect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, p)
        text(text, x, y, size, fg, sans, bold = true)
    }

    /** A small gauge 0..100 over three quarters of a circle: the label, the number, the arc and a hand. */
    fun subdial(x: Float, y: Float, r: Float, value: Int?, label: String, ink: Int, faint: Int, accent: Int) {
        c.save(); c.translate(x, y)
        ring(r, 0.008f, faint)
        val from = 135f; val span = 270f
        for (i in 0..10) {
            val a = Math.toRadians((from + span * i / 10).toDouble()).toFloat()
            stroke(if (i % 5 != 0) faint else ink, 0.008f)
            c.drawLine(cos(a) * r * 0.78f, sin(a) * r * 0.78f, cos(a) * r * 0.92f, sin(a) * r * 0.92f, p)
        }
        val v = (value ?: 0).coerceIn(0, 100)
        if (value != null) {
            stroke(accent, 0.02f)
            c.drawArc(RectF(-r * 0.86f, -r * 0.86f, r * 0.86f, r * 0.86f), from, span * v / 100f, false, p)
            val a = Math.toRadians((from + span * v / 100f).toDouble()).toFloat()
            stroke(ink, 0.012f); c.drawLine(0f, 0f, cos(a) * r * 0.7f, sin(a) * r * 0.7f, p)
        }
        dot(0f, 0f, 0.016f, ink)
        text(if (value != null) "$value%" else "—", 0f, r * 0.42f, 0.05f, ink, sans, bold = true)
        text(label, 0f, -r * 0.38f, 0.034f, faint, sans, bold = true)
        c.restore()
    }

    fun gear(x: Float, y: Float, r: Float, teeth: Int, angle: Float, color: Int) {
        c.save(); c.translate(x, y); c.rotate(Math.toDegrees(angle.toDouble()).toFloat())
        val path = Path()
        for (i in 0 until teeth * 2) {
            val a = i.toFloat() / (teeth * 2) * TAU; val rr = if (i % 2 == 1) r else r * 0.86f
            if (i == 0) path.moveTo(cos(a) * rr, sin(a) * rr) else path.lineTo(cos(a) * rr, sin(a) * rr)
        }
        path.close()
        path.addCircle(0f, 0f, r * 0.55f, Path.Direction.CCW)
        path.fillType = Path.FillType.EVEN_ODD
        fill(color); c.drawPath(path, p)
        stroke(color, r * 0.12f); for (i in 0 until 4) { val a = i * TAU / 4; c.drawLine(0f, 0f, cos(a) * r * 0.6f, sin(a) * r * 0.6f, p) }
        dot(0f, 0f, r * 0.16f, color)
        c.restore()
    }

    fun moon(x: Float, y: Float, r: Float, age: Float, lit: Int, dark: Int) {
        c.save(); c.translate(x, y)
        dot(0f, 0f, r, dark)
        val k = cos(age / 29.530588f * TAU) // 1 new, -1 full
        val waxing = age < 14.765f
        val path = Path()
        val outer = RectF(-r, -r, r, r)
        path.arcTo(outer, -90f, if (waxing) 180f else -180f)
        val e = abs(k) * r
        // Back along the terminator: an ellipse half, bulging out for a gibbous moon, in for a crescent.
        val bulgeOut = k < 0
        path.arcTo(RectF(-e, -r, e, r), 90f, if (waxing == bulgeOut) 180f else -180f)
        path.close()
        fill(lit); c.drawPath(path, p)
        c.restore()
    }
}

private val ROMAN = listOf("XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI")
private val C = android.graphics.Color::parseColor

private class T(val h: Int, val m: Int, val s: Int, val ms: Int, val cal: Calendar, val now: Long)

private fun T.angles(smooth: Boolean): Triple<Float, Float, Float> {
    val sec = if (smooth) s + ms / 1000f else s.toFloat()
    return Triple(((h % 12) + m / 60f) / 12f * TAU, (m + s / 60f) / 60f * TAU, sec / 60f * TAU)
}

private fun moonAge(t: Long): Float {
    val ref = 947182440000L // new moon, 6 Jan 2000 18:14 UTC
    val d = (t - ref) / 86_400_000.0
    return (((d % 29.530588) + 29.530588) % 29.530588).toFloat()
}

private fun Dial.draw(face: AnalogFace, t: T, wall: Pair<Int, Int>, info: DialInfo, weekday: String, shadow: Float, phoneLabel: String, budsLabel: String) {
    val W = android.graphics.Color.WHITE
    when (face) {
        AnalogFace.MARKS -> { val (h, m, s) = t.angles(true); shadowed(shadow) {
            ticks(12, .80f, .94f, .035f, W, 3, .74f, .05f)
            hand(h, .48f, .07f, .07f, W); hand(m, .74f, .07f, .045f, W)
            hand(s, .84f, .16f, .015f, C("#FFB45C")); disc(.035f, C("#FFB45C")) } }
        AnalogFace.NUMBERS -> { val (h, m, _) = t.angles(false); shadowed(shadow) {
            numerals(listOf("12", "", "", "3", "", "", "6", "", "", "9", "", ""), .78f, .2f, W, bold = true)
            hand(h, .44f, .06f, .075f, W); hand(m, .66f, .06f, .05f, W); disc(.045f, W) } }
        AnalogFace.DOTS -> { val (h, m, s) = t.angles(false); shadowed(shadow) {
            dots(60, .88f, .011f, C("#BFFFFFFF"), 5, .026f)
            hand(h, .46f, 0f, .06f, W); hand(m, .72f, 0f, .035f, W)
            hand(s, .82f, .12f, .012f, W); disc(.03f, W) } }
        AnalogFace.DARK -> { val (h, m, s) = t.angles(true)
            shadowed(shadow) { disc(.98f, C("#15191F")) }
            ticks(60, .86f, .92f, .012f, C("#80FFFFFF"), 5, .8f, .035f)
            ticks(60, .80f, .92f, .035f, W, 5)
            shadowed(shadow * .6f) { hand(h, .5f, .08f, .07f, C("#F2F4F6")); hand(m, .76f, .08f, .045f, C("#F2F4F6")); hand(s, .86f, .18f, .014f, C("#FF9F43")) }
            disc(.04f, C("#FF9F43")); disc(.015f, C("#15191F")) }
        AnalogFace.LIGHT -> { val (h, m, _) = t.angles(false)
            shadowed(shadow) { disc(.98f, C("#F6F7F4")) }
            numerals((listOf("12") + (1..11).map { "$it" }), .76f, .15f, C("#1D232A"))
            ticks(60, .9f, .94f, .01f, C("#9AA3AB"), 5, .88f, .02f)
            shadowed(shadow * .5f) { hand(h, .46f, .07f, .065f, C("#1D232A")); hand(m, .7f, .07f, .04f, C("#1D232A")) }
            disc(.04f, C("#1D232A")) }
        AnalogFace.GLASS -> { val (h, m, s) = t.angles(true); shadowed(shadow * .8f) {
            ticks(12, .78f, .88f, .03f, C("#F2FFFFFF"), 3, .72f, .045f)
            hand(h, .46f, .06f, .065f, W); hand(m, .7f, .06f, .042f, W); hand(s, .8f, .14f, .013f, W); disc(.035f, W) } }
        AnalogFace.CLASSIC -> { val (h, m, s) = t.angles(false)
            shadowed(shadow * 1.2f) { disc(.99f, LinearGradient(-1f, -1f, 1f, 1f, intArrayOf(C("#F4F4F2"), C("#9DA3A8"), C("#C9CDD0"), C("#6B7176")), floatArrayOf(0f, .45f, .55f, 1f), Shader.TileMode.CLAMP)) }
            disc(.88f, C("#F3ECDC")); ring(.7f, .006f, C("#2A2A2A")); ring(.76f, .006f, C("#2A2A2A"))
            ticks(60, .7f, .76f, .006f, C("#2A2A2A"), 5, .7f, .014f)
            numerals(ROMAN, .58f, .13f, C("#1F1F1F"), serif)
            shadowed(shadow * .5f) { taper(h, .42f, .05f, C("#1E2F6B")); taper(m, .66f, .04f, C("#1E2F6B")); hand(s, .74f, .16f, .01f, C("#B3261E")) }
            disc(.03f, C("#1E2F6B")) }
        AnalogFace.PILOT -> { val (h, m, s) = t.angles(true)
            shadowed(shadow) { disc(.98f, C("#0F1112")) }
            ring(.95f, .012f, C("#3A3F44"))
            ticks(60, .86f, .92f, .01f, C("#D9D9D9"), 5, .82f, .03f)
            numerals(listOf("") + (1..11).map { "$it" }, .68f, .15f, C("#ECECE6"), bold = true)
            fill(C("#ECECE6")); c.drawPath(Path().apply { moveTo(0f, -.66f); lineTo(-.07f, -.82f); lineTo(.07f, -.82f); close() }, p)
            shadowed(shadow * .6f) { hand(h, .46f, .06f, .08f, C("#ECECE6"), Paint.Cap.BUTT); hand(m, .72f, .06f, .055f, C("#ECECE6"), Paint.Cap.BUTT); hand(s, .84f, .2f, .012f, C("#ECECE6")) }
            disc(.04f, C("#ECECE6")) }
        AnalogFace.STATION -> { val (h, m, s) = t.angles(false)
            shadowed(shadow) { disc(.98f, C("#FBFBFA")) }
            ring(.97f, .02f, C("#1A1A1A"))
            ticks(60, .84f, .9f, .02f, C("#111111"), 5, .7f, .055f)
            shadowed(shadow * .5f) {
                hand(h, .52f, .14f, .085f, C("#111111"), Paint.Cap.BUTT); hand(m, .8f, .16f, .065f, C("#111111"), Paint.Cap.BUTT)
                hand(s, .6f, .24f, .018f, C("#D0021B"), Paint.Cap.BUTT)
                c.save(); c.rotate(Math.toDegrees(s.toDouble()).toFloat()); dot(0f, -.6f, .075f, C("#D0021B")); c.restore()
            }
            disc(.025f, C("#D0021B")) }
        AnalogFace.DUO -> { val (h, m, s) = t.angles(true)
            shadowed(shadow * .8f) { stroke(W, .1f); p.shader = LinearGradient(-1f, -1f, 1f, 1f, wall.first, wall.second, Shader.TileMode.CLAMP).takeIf { !shade }; c.drawCircle(0f, 0f, .9f, p); p.shader = null }
            ticks(12, .72f, .8f, .03f, W, 3, .68f, .045f)
            shadowed(shadow) { hand(h, .46f, .05f, .07f, W); hand(m, .7f, .05f, .045f, W); hand(s, .82f, .14f, .014f, wall.first); disc(.04f, W) } }
        AnalogFace.ARC -> { val (h, m, s) = t.angles(true); shadowed(shadow * .8f) {
            ring(.88f, .045f, C("#38FFFFFF"))
            stroke(W, .045f); c.drawArc(RectF(-.88f, -.88f, .88f, .88f), -90f, Math.toDegrees(s.toDouble()).toFloat(), false, p)
            hand(h, .48f, 0f, .075f, W); hand(m, .72f, 0f, .05f, W); disc(.045f, W) } }
        AnalogFace.MINIMAL_DARK -> { val (h, m, _) = t.angles(false)
            shadowed(shadow) { disc(.98f, C("#1B1F24")) }
            dot(0f, -.84f, .035f, W)
            shadowed(shadow * .5f) { hand(h, .44f, 0f, .075f, C("#E9ECEF")); hand(m, .7f, 0f, .05f, C("#E9ECEF")) }
            disc(.045f, C("#E9ECEF")) }
        AnalogFace.MINIMAL_LIGHT -> { val (h, m, s) = t.angles(false)
            shadowed(shadow) { disc(.98f, C("#F4F5F3")) }
            dot(0f, -.84f, .035f, C("#1D232A"))
            shadowed(shadow * .5f) { hand(h, .44f, 0f, .075f, C("#1D232A")); hand(m, .7f, 0f, .05f, C("#1D232A")); hand(s, .8f, .14f, .014f, C("#D9483B")) }
            disc(.04f, C("#1D232A")) }
        AnalogFace.SCALE -> { val (h, m, s) = t.angles(true)
            shadowed(shadow) { disc(.99f, C("#20262C")) }
            disc(.76f, C("#EEF1F3"))
            ticks(60, .8f, .86f, .008f, C("#B3FFFFFF"), 5, .8f, .018f)
            numerals(listOf("60", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"), .92f, .075f, W, bold = true)
            ticks(12, .62f, .72f, .03f, C("#20262C"), 3, .58f, .04f)
            shadowed(shadow * .5f) { hand(h, .4f, .06f, .07f, C("#20262C")); hand(m, .66f, .06f, .045f, C("#20262C")); hand(s, .74f, .16f, .012f, C("#E8590C")) }
            disc(.035f, C("#E8590C")) }
        AnalogFace.COMPLICATIONS -> { val (h, m, s) = t.angles(true)
            shadowed(shadow) { disc(.98f, C("#C9CED4")) }
            disc(.92f, RadialGradient(0f, -.3f, 1f, C("#24365A"), C("#101A2E"), Shader.TileMode.CLAMP))
            ticks(60, .84f, .88f, .006f, C("#73FFFFFF"), 5, .78f, .02f)
            ticks(12, .78f, .88f, .022f, C("#E9E4D6"), 3)
            subdial(-.42f, .02f, .2f, info.phone, phoneLabel, C("#E9E4D6"), C("#80E9E4D6"), C("#7FD1A8"))
            subdial(.42f, .02f, .2f, info.buds, budsLabel, C("#E9E4D6"), C("#80E9E4D6"), C("#7FB7E6"))
            box(0f, -.48f, .3f, .1f, "$weekday ${t.cal.get(Calendar.DAY_OF_MONTH)}", .06f, C("#F4EFE2"), C("#1B2233"), C("#8B909A"))
            // Moon-phase aperture at 6: the real phase of today's moon over a starry sky.
            c.save()
            val ap = Path().apply { arcTo(RectF(-.17f, .35f, .17f, .69f), 180f, 180f); close() }
            c.clipPath(ap); disc(1f, C("#0B1224")); dots(7, .1f, .006f, C("#B3FFFFFF"))
            moon(0f, .5f, .075f, moonAge(t.now), C("#F3E7B3"), C("#26314D")); c.restore()
            stroke(C("#8B909A"), .01f); c.drawPath(ap, p)
            shadowed(shadow * .6f) { taper(h, .5f, .05f, C("#E9E4D6")); taper(m, .78f, .04f, C("#E9E4D6")); hand(s, .86f, .18f, .01f, C("#E0A45A")) }
            disc(.035f, C("#E0A45A")); disc(.014f, C("#101A2E")) }
        AnalogFace.OPEN_HEART -> { val (h, m, s) = t.angles(false); val now = t.now / 1000.0
            shadowed(shadow * 1.2f) { disc(.99f, LinearGradient(-1f, -1f, 1f, 1f, intArrayOf(C("#F2F2EF"), C("#A9AEB3"), C("#6D7378")), null, Shader.TileMode.CLAMP)) }
            disc(.9f, C("#EFE9DC"))
            ticks(60, .8f, .86f, .006f, C("#3A3A3A"), 5, .76f, .016f)
            numerals(listOf("12", "", "", "", "", "", "6", "", "", "", "", ""), .64f, .12f, C("#202020"), serif)
            // The open heart: a window onto the movement, the balance swinging, the wheels turning.
            val ox = -.42f; val oy = .04f; val orr = .24f
            c.save(); c.clipPath(Path().apply { addCircle(ox, oy, orr, Path.Direction.CW) })
            fill(W); p.shader = RadialGradient(ox, oy, orr, C("#5D6670"), C("#2A3036"), Shader.TileMode.CLAMP); c.drawCircle(ox, oy, orr, p); p.shader = null
            gear(ox + .13f, oy + .12f, .11f, 18, (now * .6).toFloat(), C("#C9A45C"))
            gear(ox - .12f, oy - .13f, .09f, 14, (-now * .9).toFloat(), C("#B38F4A"))
            val swing = (sin(now * TAU * 2.5) * 2.2).toFloat()
            c.save(); c.translate(ox, oy); c.rotate(Math.toDegrees(swing.toDouble()).toFloat())
            ring(.13f, .02f, C("#E2C27A"))
            stroke(C("#E2C27A"), .012f); for (i in 0 until 3) { val a = i * TAU / 3; c.drawLine(0f, 0f, cos(a) * .13f, sin(a) * .13f, p) }
            for (i in 0 until 6) { val a = i * TAU / 6; dot(cos(a) * .13f, sin(a) * .13f, .012f, C("#F0D898")) }
            c.restore()
            stroke(C("#CCDCE6F0"), .004f)
            val spring = Path(); for (i in 0..120) { val a = i / 120f * TAU * 4 + swing * .3f; val rr = .015f + i / 120f * .07f; val x = ox + cos(a) * rr; val y = oy + sin(a) * rr; if (i == 0) spring.moveTo(x, y) else spring.lineTo(x, y) }
            c.drawPath(spring, p)
            dot(ox, oy, .014f, C("#B3261E"))
            c.restore()
            stroke(C("#9AA0A6"), .014f); c.drawCircle(ox, oy, orr, p)
            box(.55f, .02f, .13f, .09f, "${t.cal.get(Calendar.DAY_OF_MONTH)}", .065f, W, C("#202020"), C("#9AA0A6"))
            // The phone's charge as a small arc under 12.
            val charge = info.phone
            stroke(C("#2E202020"), .02f); c.drawArc(RectF(-.48f, -.46f, .48f, .5f), -122.4f, 64.8f, false, p)
            if (charge != null) { stroke(C("#2F7D5B"), .02f); c.drawArc(RectF(-.48f, -.46f, .48f, .5f), -122.4f, 64.8f * charge / 100f, false, p) }
            text(phoneLabel + " " + (charge?.let { "$it%" } ?: "—"), 0f, -.36f, .036f, C("#5A5A5A"), sans, bold = true)
            shadowed(shadow * .5f) { taper(h, .46f, .045f, C("#1E2F6B")); taper(m, .72f, .035f, C("#1E2F6B")); hand(s, .8f, .16f, .009f, C("#B3261E")) }
            disc(.03f, C("#1E2F6B")) }
    }
}

/**
 * An analog clock face, [size] across, running on the real time: smooth faces redraw every frame
 * (only while shown), stepping ones once a second, the rest once a minute. Battery levels for the
 * complications are read every minute.
 */
@Composable
fun AnalogClock(face: AnalogFace, size: Dp, shadow: Int = 45, fixedTime: Long? = LocalFrozenTime.current) {
    val context = LocalContext.current
    val sans = remember { runCatching { ResourcesCompat.getFont(context, R.font.clock_onest) }.getOrNull() ?: Typeface.DEFAULT_BOLD }
    val serif = remember { runCatching { ResourcesCompat.getFont(context, R.font.clock_fraunces) }.getOrNull() ?: Typeface.SERIF }
    var now by remember { mutableLongStateOf(fixedTime ?: System.currentTimeMillis()) }
    val moving = face.seconds == Seconds.SMOOTH || face == AnalogFace.OPEN_HEART
    if (fixedTime == null) LaunchedEffect(face) {
        while (true) {
            if (moving) withFrameMillis { now = System.currentTimeMillis() }
            else { now = System.currentTimeMillis(); delay(if (face.seconds == Seconds.TICK) 1000 - now % 1000 else 60_000 - now % 60_000) }
        }
    }
    var info by remember { mutableStateOf(DialInfo(null, null)) }
    val phoneName = stringResource(R.string.gw_phone)
    if (face == AnalogFace.COMPLICATIONS || face == AnalogFace.OPEN_HEART) LaunchedEffect(face) {
        if (fixedTime != null) { info = DialInfo(78, 54); return@LaunchedEffect }
        while (true) {
            info = withContext(Dispatchers.IO) {
                val phone = runCatching { Batteries.phone(context, phoneName).level }.getOrNull()
                val buds = runCatching { Batteries.devices(context).firstOrNull { it.kind == Batteries.Kind.HEADPHONES }?.level }.getOrNull()
                DialInfo(phone, buds)
            }
            delay(60_000)
        }
    }
    val ink = LocalInk.current
    val lightInk = ink.text.luminance() > 0.5f
    val backdrop = LocalBackdrop.current
    val wall = remember(backdrop.blurred, lightInk) { wallColors(backdrop.blurred, true).let { (a, b) -> a.toArgb() to b.toArgb() } }
    val weekday = remember(now / 3_600_000) { java.text.SimpleDateFormat("EE", java.util.Locale.getDefault()).format(java.util.Date(now)).uppercase().take(2) }
    val phoneLabel = stringResource(R.string.af_phone)
    val budsLabel = stringResource(R.string.af_buds)
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        if (face.glass) Box(Modifier.fillMaxSize(0.93f).glass(CircleShape, extraWhite = 0.12f))
        Canvas(Modifier.fillMaxSize()) {
            val cal = Calendar.getInstance().apply { timeInMillis = now }
            val t = T(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE), cal.get(Calendar.SECOND), cal.get(Calendar.MILLISECOND), cal, now)
            drawIntoCanvas { cv ->
                val nc = cv.nativeCanvas
                nc.save()
                nc.translate(this.size.width / 2, this.size.height / 2)
                val k = this.size.minDimension / 2.04f
                nc.scale(k, k)
                Dial(nc, sans, serif).draw(face, t, wall, info, weekday, shadow / 100f * 0.6f, phoneLabel, budsLabel)
                nc.restore()
            }
        }
    }
}
