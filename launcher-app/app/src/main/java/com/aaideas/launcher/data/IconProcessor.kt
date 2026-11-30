package com.aaideas.launcher.data

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * An app icon ready for glass: a white glyph on top and the colour of the original
 * icon for the glass under it.
 */
class GlassIcon(
    val glyph: ImageBitmap,
    val color: Int,
    val whiteGlyph: Boolean = true,
    /** Second colour for icons whose art is a gradient (top-left [color] to bottom-right this). */
    val color2: Int? = null,
    /**
     * The icon's colours laid out where they are in the original (a small picture, drawn
     * stretched and soft under the glyph): Google Photos gets its four colours, Instagram its
     * gradient, a one-colour icon just that colour.
     */
    val field: ImageBitmap? = null,
    /** White normally; a dark shade of the icon's colour when the glass is light (yellow, cream). */
    val glyphColor: Int = 0xFFFFFFFF.toInt(),
    /**
     * The app's own artwork with its plain background taken out: the logo, in its own colours,
     * sits on our glass tinted with that background, like every other icon (owner, 29.11:
     * «половина в оригинальном виде, половина в стекле»).
     */
    val keyed: Boolean = false,
)

/**
 * Turns any app icon into "white glyph + the icon's own colour", like themed icons on Pixel,
 * also for apps that ship no monochrome icon:
 * 1. draw the icon as the user normally sees it (background + foreground);
 * 2. find its background colour — that becomes the glass colour, as is (black stays black);
 * 3. every pixel that differs from the background becomes white, the rest transparent;
 * 4. trim to the glyph and scale it to one common size, so all icons look equally big.
 * Apps with a real monochrome icon (Android 13+) use it in step 3 instead.
 */
object IconProcessor {
    /** Bump when the processing changes, so saved icons are made again. */
    const val VERSION = 12

    /** Glyph's longer side as a share of the tile: same for every app (studio rule: equal sizes). */
    private const val GLYPH = 0.54f
    private const val GLYPH_WIDE = 0.72f

    fun process(d: Drawable, size: Int): GlassIcon {
        val full = composite(d, size)
        val adaptive = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && d is AdaptiveIconDrawable
        val bgLayer = if (adaptive) (d as AdaptiveIconDrawable).background else null
        var bg = if (adaptive) backgroundColor(bgLayer, full) else ringColor(full)

        // 1. A real themed (monochrome) icon. Some apps put their full-colour picture there
        //    (a solid block or a smudge once made white), so it must look like a glyph to be used.
        val mono = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && d is AdaptiveIconDrawable) d.monochrome else null
        if (mono != null) {
            val m = clean(layerAlpha(mono, size))
            val colourArt = isColourPicture(mono, size)
            // A dark grey logo on a light tile (the system Camera: a graphite camera with a blue
            // lens, the body drawn in the background layer) kept as art sat dark on pale glass
            // (owner, 29.11: «не очень»). Its own one-colour version is drawn for exactly this:
            // white on glass in the logo's accent colour, or graphite when it has none. The
            // silhouette may be a solid shape (the camera body), just not a plain block.
            val edge = ringColor(full)
            if (!colourArt && coverage(m) in 0.012f..0.5f && solidness(m) < 0.97f && darkLogoOnLight(full, m, edge))
                return if (accentShare(full, m) > 0.03f) finish(m, full, edge, size, null)
                    else GlassIcon(normalize(m, size).asImageBitmap(), GRAPHITE, glyphColor = 0xFFFFFFFF.toInt())
            if (isGlyph(m) && !colourArt) return if (busy(full, m, colours = false)) picture(full) else finish(m, full, bg, size, bgLayer)
        }

        // 2. Everything that differs from the background is the drawing.
        // A background layer that is itself a picture (Araz puts its whole logo there too) cannot be
        // compared pixel by pixel; then the plain colour around the edge is the background.
        val bgBmp = bgLayer?.let { layerOnly(it, size) }
        val bgIsPicture = bgBmp != null && edgeEnergy(bgBmp) > 0.02f
        if (bgIsPicture) bg = ringColor(full)
        var mask = clean(if (bgBmp != null && !bgIsPicture) differenceFrom(full, bgBmp) else differenceMask(full, bg))

        // 3. A picture-icon (old square icon, or the whole old icon in the foreground): the glyph
        //    is the white (or black) drawing on the coloured art, found by lightness.
        if (coverage(mask) > 0.6f || (!adaptive && ringShare(full) < 0.5f)) {
            val pick = listOf(toneMask(full, light = true), toneMask(full, light = false)).map { clean(it) }.firstOrNull { isGlyph(it) }
            // Old square icons are small pictures: lettering in them breaks up when made a glyph
            // (Ozio's word), so they keep their art sooner.
            if (pick != null && busy(full, pick, legacy = !adaptive)) return picture(full)
            if (pick != null) {
                val third = full.width / 3
                val a = averageOutside(full, pick, 0, third) ?: ringColor(full)
                val b = averageOutside(full, pick, full.width - third, full.width) ?: a
                val g = field(full, pick) { _, m -> 1f - m }?.let { glass(it.first, it.second) }
                return if (g != null) GlassIcon(normalize(pick, size).asImageBitmap(), g.second, field = g.first.asImageBitmap(), glyphColor = g.third)
                else GlassIcon(normalize(pick, size).asImageBitmap(), readable(a), color2 = readable(b).takeIf { distance(a, b) > 0.12f })
            }
        }

        // 4. A plate inside the icon (atb360: purple card on white; Azercell-like: white card):
        //    the plate is the real background and the drawing is what sits on it.
        val plateBg = bg
        repeat(2) {
            if (isGlyph(mask) && solidness(mask) < 0.7f) return@repeat
            val plate = plateColor(full, mask) ?: return@repeat
            val inner = clean(insidePlate(full, mask, plate))
            if (coverage(inner) >= 0.01f) { bg = plate; mask = inner }
        }
        // Lettering and detailed logos (a word, a card with text) come out mangled as a one-colour
        // glyph (owner, 29.11: logos looked crude): those keep their own artwork.
        if (coverage(mask) >= 0.012f && busy(full, mask, legacy = !adaptive)) return picture(full)
        if (isGlyph(mask)) return finish(mask, full, bg, size, bgLayer, peeled = bg != plateBg)
        // A solid but shaped logo (not a plain square): its silhouette, like a themed icon.
        if (coverage(mask) in 0.012f..0.6f && solidness(mask) < 0.93f) return if (busy(full, mask, legacy = !adaptive)) picture(full) else finish(mask, full, bg, size, bgLayer, peeled = bg != plateBg)

        // 5. Nothing clean to pull out (photo-like art): the original picture.
        return picture(full)
    }

    internal fun picture(full: Bitmap): GlassIcon {
        val art = filled(full)
        keyed(art)?.let { (logo, bg) -> return GlassIcon(logo.asImageBitmap(), bg, whiteGlyph = false, keyed = true) }
        val (soft, tint) = onGlass(art)
        return GlassIcon(soft.asImageBitmap(), tint, whiteGlyph = false)
    }

    /**
     * Full-bleed art with no plain edge to take away (Duolingo's face, Balatro's cards, Heetch's
     * two bands, Hoop Land's pixel man) stood out as flat opaque stickers among the glass tiles
     * (owner, 30.11: «некоторые иконки выделяются»). The same rule for every such picture: its
     * main colour becomes the glass tint and lets the glass through (about half), everything that
     * differs from it (eyes, cards, letters, figures) stays nearly solid, and the lower part
     * deepens a little like every glass tile. The light and rim are drawn on top in GlassAppIcon.
     */
    private fun onGlass(art: Bitmap): Pair<Bitmap, Int> {
        val w = art.width; val h = art.height
        val px = IntArray(w * h); art.getPixels(px, 0, w, 0, 0, w, h)
        val counts = HashMap<Int, Int>()
        for (c in px) if ((c ushr 24) > 200) { val q = c and 0xE0E0E0; counts[q] = (counts[q] ?: 0) + 1 }
        if (counts.isEmpty()) return art to (average(art, null) ?: 0xFF64748B.toInt())
        val topQ = counts.maxBy { it.value }.key
        var r = 0L; var g = 0L; var b = 0L; var n = 0L
        for (c in px) if ((c ushr 24) > 200 && (c and 0xE0E0E0) == topQ) { r += (c shr 16) and 0xFF; g += (c shr 8) and 0xFF; b += c and 0xFF; n++ }
        val main = argb(r / n, g / n, b / n)
        val out = IntArray(w * h)
        for (y in 0 until h) {
            val deep = 1f - 0.16f * ((y.toFloat() / h - 0.45f) / 0.55f).coerceIn(0f, 1f)
            for (x in 0 until w) {
                val c = px[y * w + x]
                val k = 0.55f + 0.4f * ((distance(c, main) - 0.06f) / 0.16f).coerceIn(0f, 1f)
                val a = ((c ushr 24) * k).toInt()
                val cr = (((c shr 16) and 0xFF) * deep).toInt(); val cg = (((c shr 8) and 0xFF) * deep).toInt(); val cb = ((c and 0xFF) * deep).toInt()
                out[y * w + x] = (a shl 24) or (cr shl 16) or (cg shl 8) or cb
            }
        }
        return Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888) to main
    }

    /**
     * The artwork without its background: when the icon's edge is one plain colour (white
     * behind YouTube's red button, blue behind ABB's letters), that colour fades out and
     * becomes the glass tint. Photo-like art with no plain edge stays whole. Null if nothing
     * of the logo would be left.
     */
    private fun keyed(art: Bitmap): Pair<Bitmap, Int>? {
        val w = art.width; val h = art.height
        val px = IntArray(w * h); art.getPixels(px, 0, w, 0, 0, w, h)
        val band = (w * 0.07f).toInt().coerceAtLeast(2)
        val ring = ArrayList<Int>()
        for (y in 0 until h) for (x in 0 until w) {
            if (x >= band && x < w - band && y >= band && y < h - band) continue
            // The corners are cut by the tile's round shape: not part of the background.
            val cx = minOf(x, w - 1 - x); val cy = minOf(y, h - 1 - y)
            if (cx < w * 0.18f && cy < h * 0.18f) continue
            val c = px[y * w + x]
            if ((c ushr 24) > 220) ring.add(c)
        }
        if (ring.size < 40) return null
        val counts = HashMap<Int, Int>()
        for (c in ring) { val q = c and 0xF0F0F0; counts[q] = (counts[q] ?: 0) + 1 }
        val topQ = counts.maxBy { it.value }.key
        var r = 0L; var g = 0L; var b = 0L; var n = 0L
        for (c in ring) if ((c and 0xF0F0F0) == topQ) { r += (c shr 16) and 0xFF; g += (c shr 8) and 0xFF; b += c and 0xFF; n++ }
        val bg = argb(r / n, g / n, b / n)
        // A plain edge: nearly all of it that one colour (gradients and photos are not).
        if (ring.count { distance(it, bg) < 0.12f } < ring.size * 0.85f) return null
        val out = IntArray(w * h)
        var kept = 0
        for (i in px.indices) {
            val c = px[i]
            val d = distance(c, bg)
            // Soft step: the background goes, anti-aliased edges fade, the logo stays.
            val k = ((d - 0.07f) / 0.13f).coerceIn(0f, 1f)
            val a = ((c ushr 24) * k).toInt()
            if (a > 160) kept++
            out[i] = (a shl 24) or (c and 0xFFFFFF)
        }
        if (kept < w * h * 0.03f) return null
        return Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888) to bg
    }

    /**
     * A round logo filling the whole icon (Fragrantica, Fragrance Direct: a circle on a white
     * square): our rounded tile cut its edge unevenly (owner, 29.11: «халтурно»). The circle is
     * set in the middle of the tile, smaller, on the icon's own background, as the app drew it.
     */
    private fun disc(full: Bitmap, px: IntArray): Bitmap? {
        val w = full.width; val h = full.height
        fun at(x: Int, y: Int) = px[y.coerceIn(0, h - 1) * w + x.coerceIn(0, w - 1)]
        val k = 2
        val corners = listOf(at(k, k), at(w - 1 - k, k), at(k, h - 1 - k), at(w - 1 - k, h - 1 - k))
        // An old round icon on nothing (Sharp Camera): it goes on white, like round logos do.
        val clear = corners.all { (it ushr 24) < 30 }
        if (!clear && corners.any { (it ushr 24) < 230 }) return null
        val bg = if (clear) 0xFFFFFFFF.toInt() else corners[0]
        if (!clear && corners.any { distance(it, bg) > 0.08f }) return null
        fun art(c: Int) = (c ushr 24) > 200 && (clear || distance(c, bg) > 0.1f)
        var l = w; var t = h; var r = -1; var b = -1
        for (y in 0 until h) for (x in 0 until w) if (art(px[y * w + x])) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y }
        if (r < 0) return null
        val bw = r - l + 1; val bh = b - t + 1
        if (maxOf(bw, bh) < w * 0.6f || kotlin.math.abs(bw - bh) > w * 0.08f) return null
        val side = maxOf(bw, bh)
        // Round: the box's corners are background, the middle of each side is drawing.
        val c = (side * 0.1f).toInt()
        if (!listOf(at(l + c, t + c), at(r - c, t + c), at(l + c, b - c), at(r - c, b - c)).all { !art(it) }) return null
        val band = (side * 0.06f).toInt().coerceAtLeast(2)
        val cx = (l + r) / 2; val cy = (t + b) / 2
        fun hits(xs: IntRange, ys: IntRange) = ys.any { y -> xs.any { x -> art(at(x, y)) } }
        if (!(hits(cx - 2..cx + 2, t..t + band) && hits(cx - 2..cx + 2, b - band..b) && hits(l..l + band, cy - 2..cy + 2) && hits(r - band..r, cy - 2..cy + 2))) return null
        // And all the way round its edge (a cross or a square logo touches only in places).
        var round = 0; var run = 0; var longest = 0
        for (a in 0 until 96) {
            val ang = (a % 48) * Math.PI * 2 / 48
            val hit = (40..49).any { q -> art(at((cx + kotlin.math.cos(ang) * side * q / 100).toInt(), (cy + kotlin.math.sin(ang) * side * q / 100).toInt())) }
            if (hit && a < 48) round++
            run = if (hit) run + 1 else 0
            longest = maxOf(longest, minOf(run, 48))
        }
        // A circle bigger than the icon (cut by its edge) shows less of its rim.
        val cut = side >= w * 0.9f
        if (round < (if (cut) 20 else 42)) return null
        // A rim is drawn in long arcs; a cross or star only touches the edge in short spots (Starex).
        if (longest < 10) return null
        var inside = 0; var all = 0
        val rr = side * 0.45f
        for (y in (cy - rr).toInt()..(cy + rr).toInt()) for (x in (cx - rr).toInt()..(cx + rr).toInt()) {
            if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > rr * rr) continue
            all++; if (art(at(x, y))) inside++
        }
        // A smaller one must be a filled disc, not a round line drawing (ChatGPT's knot).
        if (!cut && inside < all * 0.7f) return null
        // Only a rim around a logo on the background (Fragrance Direct), and the rim cut by the
        // edge: the broken rim goes, the logo stays, as big as it was.
        val rim = cut && inside < all * 0.5f
        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = android.graphics.Canvas(out)
        cv.drawColor(bg or (0xFF shl 24))
        val d = if (rim) w * 0.96f else w * 0.8f
        val o = (w - d) / 2f
        // Cut to a true circle: a circle cut off by the icon's own edge gets its round edge back.
        cv.save()
        cv.clipPath(android.graphics.Path().apply { addCircle(w / 2f, h / 2f, d / 2f * (if (rim) 0.84f else if (cut) 0.92f else 1f), android.graphics.Path.Direction.CW) })
        cv.drawBitmap(full, android.graphics.Rect(l, t, r + 1, b + 1), android.graphics.RectF(o, o, o + d, o + d), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG or android.graphics.Paint.ANTI_ALIAS_FLAG))
        cv.restore()
        return out
    }

    /**
     * An old icon drawn smaller than its canvas (Ozio, Colibri: a small square with empty space
     * around) is enlarged to fill the tile, so it does not sit as a card inside our card.
     */
    private fun filled(full: Bitmap): Bitmap {
        val square = unpadded(full)
        val w = square.width; val h = square.height
        val px = IntArray(w * h); square.getPixels(px, 0, w, 0, 0, w, h)
        return disc(square, px) ?: square
    }

    private fun unpadded(full: Bitmap): Bitmap {
        val w = full.width; val h = full.height
        val px = IntArray(w * h); full.getPixels(px, 0, w, 0, 0, w, h)
        var l = w; var t = h; var r = -1; var b = -1
        for (y in 0 until h) for (x in 0 until w) if ((px[y * w + x] ushr 24) > 40) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y }
        if (r < 0) return full
        val side = maxOf(r - l + 1, b - t + 1)
        if (side >= w * 0.9f) return full
        // Only a solid square art: a round or shaped logo keeps its own margin.
        var solid = 0
        for (y in t..b) for (x in l..r) if ((px[y * w + x] ushr 24) > 200) solid++
        if (solid < (r - l + 1) * (b - t + 1) * 0.86f) return full
        // Just inside the art's edge, which is often a rounded or soft corner.
        val inset = side * 0.035f
        val src = android.graphics.Rect((l + inset).toInt(), (t + inset).toInt(), (r + 1 - inset).toInt(), (b + 1 - inset).toInt())
        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        android.graphics.Canvas(out).drawBitmap(full, src, android.graphics.Rect(0, 0, w, h), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
        return out
    }

    /** Lettering, or a logo whose detail the one-colour glyph would lose (text inside a shape). */
    // A themed (monochrome) icon from the app itself is made to be one colour: Google's own many-colour
    // logos keep their glyph there (owner likes Drive, Maps, Messages so).
    private fun busy(full: Bitmap, mask: Bitmap, colours: Boolean = true, legacy: Boolean = false): Boolean = complexity(mask, 128) >= (if (legacy) BUSY - 2 else BUSY) || complexity(mask, 50) >= BUSY + 2 || lostDetail(full, mask) > 0.3f || (colours && manyColours(full, mask))

    /**
     * The drawing is more than one colour (Google One's four, Starex's orange cross on white,
     * Birbank's striped ribbon): made one white glyph it loses its brand look (owner, 29.11:
     * «некачественные иконки»), so it keeps its own art. Shades of one colour still count as one.
     */
    private fun manyColours(full: Bitmap, mask: Bitmap, outside: Boolean = true): Boolean {
        val w = mask.width; val h = mask.height
        val m = IntArray(w * h); mask.getPixels(m, 0, w, 0, 0, w, h)
        val f = IntArray(w * h); Bitmap.createScaledBitmap(full, w, h, true).getPixels(f, 0, w, 0, 0, w, h)
        val inside = ArrayList<Int>(); val around = ArrayList<Int>()
        // The tile's corners are left out: the round icon mask cuts them, they are not art.
        val r = w * 0.2f
        for (i in m.indices) {
            if ((f[i] ushr 24) <= 200) continue
            val x = i % w; val y = i / w
            if ((x < r || x > w - r) && (y < r || y > h - r)) continue
            if ((m[i] ushr 24) > 240) inside.add(f[i]) else if ((m[i] ushr 24) < 15) around.add(f[i])
        }
        // The glyph: one colour. Around it: one colour too (else a second colour of the logo,
        // like Starex's orange, Birbank's ribbon, would vanish into the glass).
        return mixed(inside, 0.12f) || (outside && mixed(around, 0.08f))
    }

    private fun mixed(px: List<Int>, share: Float): Boolean {
        if (px.size < 50) return false
        val counts = HashMap<Int, Int>()
        for (c in px) { val q = c and 0xE0E0E0; counts[q] = (counts[q] ?: 0) + 1 }
        val top = counts.maxBy { it.value }.key or (0xFF shl 24)
        val far = px.count { c -> distance(c, top) > 0.22f && kotlin.math.abs(hueOf(c) - hueOf(top)).let { minOf(it, 360f - it) } > 25f || distance(c, top) > 0.45f }
        return far > px.size * share
    }

    private fun hueOf(c: Int): Float {
        val hsv = FloatArray(3); android.graphics.Color.colorToHSV(c, hsv)
        return if (hsv[1] < 0.15f) -1000f else hsv[0]
    }

    /**
     * Edges in the original art deep inside the glyph (lettering or marks drawn on a shape),
     * against the glyph's own outline: near 0 when the glyph is a flat shape, high when the
     * one-colour glyph would swallow what was drawn on it (mygov: black word on a blue circle).
     */
    private fun lostDetail(full: Bitmap, mask: Bitmap): Float {
        val w = mask.width; val h = mask.height
        val m = IntArray(w * h); mask.getPixels(m, 0, w, 0, 0, w, h)
        val f = IntArray(w * h); Bitmap.createScaledBitmap(full, w, h, true).getPixels(f, 0, w, 0, 0, w, h)
        fun lum(c: Int) = (((c shr 16) and 0xFF) * 54 + ((c shr 8) and 0xFF) * 183 + (c and 0xFF) * 19) shr 8
        fun solid(x: Int, y: Int) = x in 0 until w && y in 0 until h && (m[y * w + x] ushr 24) > 240
        val r = maxOf(2, w / 72)
        var inner = 0; var outline = 0
        for (y in 0 until h - 1) for (x in 0 until w - 1) {
            val i = y * w + x
            if (kotlin.math.abs((m[i] ushr 24) - (m[i + 1] ushr 24)) > 100 || kotlin.math.abs((m[i] ushr 24) - (m[i + w] ushr 24)) > 100) outline++
            if (!(solid(x - r, y) && solid(x + r, y) && solid(x, y - r) && solid(x, y + r))) continue
            if (kotlin.math.abs(lum(f[i]) - lum(f[i + 1])) > 64 || kotlin.math.abs(lum(f[i]) - lum(f[i + w])) > 64) inner++
        }
        return inner / (outline + 20f)
    }

    /** Most of the drawing is dark grey or black (no colour of its own) and the tile behind it is light. */
    private fun darkLogoOnLight(full: Bitmap, mask: Bitmap, bg: Int): Boolean {
        if (lightness(bg) < 0.78f) return false
        val px = inMask(full, mask)
        if (px.size < 50) return false
        return px.count { chroma(it) < 0.12f && lightness(it) < 0.4f } > px.size * 0.55f
    }

    /** The share of the drawing in a clear colour (the Camera's blue lens). */
    private fun accentShare(full: Bitmap, mask: Bitmap): Float {
        val px = inMask(full, mask)
        return if (px.isEmpty()) 0f else px.count { saturation(it) > 0.35f && lightness(it) > 0.15f } / px.size.toFloat()
    }

    /** The full icon's opaque pixels where the mask is solid. */
    private fun inMask(full: Bitmap, mask: Bitmap): List<Int> {
        val w = mask.width; val h = mask.height
        val m = IntArray(w * h); mask.getPixels(m, 0, w, 0, 0, w, h)
        val f = IntArray(w * h); Bitmap.createScaledBitmap(full, w, h, true).getPixels(f, 0, w, 0, 0, w, h)
        return m.indices.filter { (m[it] ushr 24) > 200 && (f[it] ushr 24) > 200 }.map { f[it] }
    }

    /** Pieces plus holes at which a glyph counts as lettering or a detailed logo. */
    private const val BUSY = 7

    /** The one glass colour of many-colour logos on white. */
    private const val GRAPHITE = 0xFF3A3E46.toInt()

    /**
     * How many separate pieces and enclosed holes a glyph has, at full size: a symbol has a
     * few (a gear: 2), a word or a card of text many (each letter, each "o" and "a").
     */
    private fun complexity(mask: Bitmap, level: Int): Int {
        val n = mask.width.coerceAtMost(mask.height)
        val px = IntArray(n * n); mask.getPixels(px, 0, n, 0, 0, n, n)
        val on = BooleanArray(n * n) { (px[it] ushr 24) > level }
        val seen = BooleanArray(n * n)
        val stack = IntArray(n * n)
        var pieces = 0; var holes = 0
        for (start in 0 until n * n) {
            if (seen[start]) continue
            val v = on[start]
            var sp = 0; stack[sp++] = start; seen[start] = true
            var area = 0; var edge = false
            while (sp > 0) {
                val i = stack[--sp]; area++
                val x = i % n; val y = i / n
                if (x == 0 || y == 0 || x == n - 1 || y == n - 1) edge = true
                if (x > 0 && !seen[i - 1] && on[i - 1] == v) { seen[i - 1] = true; stack[sp++] = i - 1 }
                if (x < n - 1 && !seen[i + 1] && on[i + 1] == v) { seen[i + 1] = true; stack[sp++] = i + 1 }
                if (y > 0 && !seen[i - n] && on[i - n] == v) { seen[i - n] = true; stack[sp++] = i - n }
                if (y < n - 1 && !seen[i + n] && on[i + n] == v) { seen[i + n] = true; stack[sp++] = i + n }
            }
            if (area < n * n / 6000) continue // specks
            if (v) pieces++ else if (!edge) holes++
        }
        return pieces + holes
    }

    private fun finish(mask: Bitmap, full: Bitmap, bg: Int, size: Int, bgLayer: Drawable?, peeled: Boolean = false): GlassIcon {
        val main = readable(glassColor(full, mask, bg))
        val f = when {
            // A card inside the icon became the background: its one colour.
            peeled -> null
            // Light background (Google apps): the logo's own colours, spread where they sit.
            // A white or grey logo has none, then the background's own tint is used.
            lightness(bg) >= 0.78f -> field(full, mask) { c, m -> if (saturation(c) > 0.25f) m else 0f }
                ?: bgLayer?.let { layerOnly(it, size).let { b -> val vivid = vividShare(b) > 0.15f; field(b, null) { c, _ -> if (!vivid || saturation(c) > 0.2f) 1f else 0f } } }
            // Coloured background layer: its own colours and gradients (a coloured shape on
            // white, like Telegram's circle, gives its colour to the whole glass).
            bgLayer != null -> layerOnly(bgLayer, size).let { b -> val vivid = vividShare(b) > 0.15f; field(b, null) { c, _ -> if (!vivid || saturation(c) > 0.2f) 1f else 0f } }
            // Otherwise the art around the glyph.
            else -> field(full, mask) { _, m -> 1f - m }
        }
        val g = f?.let { glass(it.first, it.second) }
        // Many logo colours on white (Google's apps) blend into a muddy tint (Google One came out
        // olive): all of them get the same graphite glass, as Drive, Maps and Play already look.
        if (g != null && !peeled && lightness(bg) >= 0.78f && chroma(g.second) < 0.3f && manyColours(full, mask, outside = false))
            return GlassIcon(normalize(mask, size).asImageBitmap(), GRAPHITE, glyphColor = 0xFFFFFFFF.toInt())
        if (g == null) {
            // One colour (a card that became the background).
            val raw = glassColor(full, mask, bg)
            val light = lightness(raw) > 0.66f
            return GlassIcon(normalize(mask, size).asImageBitmap(), if (light) raw else main, glyphColor = if (light) shade(raw, 0.2f) else 0xFFFFFFFF.toInt())
        }
        return GlassIcon(normalize(mask, size).asImageBitmap(), g.second, field = g.first.asImageBitmap(), glyphColor = g.third)
    }

    /**
     * A small colour picture of [src]: each of 5×5 cells takes the weighted average colour of
     * its pixels (weight from [weight], given the pixel colour and the [mask] value 0..1 there),
     * empty cells borrow from the nearest coloured ones, then it is softened and made readable
     * under a white glyph. Returns the picture (32×32, smooth) and its average colour.
     */
    private fun field(src: Bitmap, mask: Bitmap?, weight: (Int, Float) -> Float): Pair<IntArray, Int>? {
        val w = src.width; val h = src.height
        val px = IntArray(w * h); src.getPixels(px, 0, w, 0, 0, w, h)
        val m = IntArray(w * h); mask?.getPixels(m, 0, w, 0, 0, w, h)
        val n = 5
        val sr = FloatArray(n * n); val sg = FloatArray(n * n); val sb = FloatArray(n * n); val sw = FloatArray(n * n)
        for (y in 0 until h) for (x in 0 until w) {
            val i = y * w + x
            val c = px[i]
            if ((c ushr 24) < 200) continue
            val k = weight(c, (m[i] ushr 24) / 255f)
            if (k <= 0.01f) continue
            val cell = (y * n / h) * n + (x * n / w)
            sr[cell] += k * ((c shr 16) and 0xFF); sg[cell] += k * ((c shr 8) and 0xFF); sb[cell] += k * (c and 0xFF); sw[cell] += k
        }
        val total = sw.sum()
        if (total < w * h * 0.004f) return null
        val out = IntArray(n * n)
        val minW = total / (n * n) * 0.08f
        for (cy in 0 until n) for (cx in 0 until n) {
            var r = 0f; var g = 0f; var b = 0f; var ws = 0f
            for (oy in 0 until n) for (ox in 0 until n) {
                val o = oy * n + ox
                if (sw[o] < minW) continue
                val d2 = ((ox - cx) * (ox - cx) + (oy - cy) * (oy - cy)).toFloat()
                val k = if (d2 == 0f) 1000f * sw[o] else sw[o] / (d2 * d2)
                r += k * sr[o] / sw[o]; g += k * sg[o] / sw[o]; b += k * sb[o] / sw[o]; ws += k
            }
            out[cy * n + cx] = argb((r / ws).toLong().coerceIn(0, 255), (g / ws).toLong().coerceIn(0, 255), (b / ws).toLong().coerceIn(0, 255))
        }
        var ar = 0L; var ag = 0L; var ab = 0L
        for (c in out) { ar += (c shr 16) and 0xFF; ag += (c shr 8) and 0xFF; ab += c and 0xFF }
        return out to argb(ar / out.size, ag / out.size, ab / out.size)
    }

    /**
     * Glass from the colour cells. Dark and middle colours keep a white glyph (too light cells
     * are toned down a little); a light icon overall (yellow, cream, pale) keeps its colours as
     * they are and gets a dark glyph instead, like themed icons do, rather than turning muddy.
     * Returns the soft picture, its main colour and the glyph colour.
     */
    private fun glass(cells: IntArray, avg: Int): Triple<Bitmap, Int, Int> {
        val light = lightness(avg) > 0.66f
        val shown = if (light) cells.map { capLight(it, 0.93f) }.toIntArray() else cells.map { readable(it) }.toIntArray()
        val n = 5
        val small = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888).apply { setPixels(shown, 0, n, 0, 0, n, n) }
        // Two smooth steps up so the cells melt into a soft gradient.
        val big = Bitmap.createScaledBitmap(Bitmap.createScaledBitmap(small, 10, 10, true), 32, 32, true)
        val main = if (light) avg else readable(avg)
        val glyph = if (light) shade(avg, 0.2f) else 0xFFFFFFFF.toInt()
        return Triple(big, main, glyph)
    }

    private fun capLight(c: Int, max: Float): Int {
        val l = lightness(c)
        if (l <= max) return c
        val k = max / l
        return argb((((c shr 16) and 0xFF) * k).toLong(), (((c shr 8) and 0xFF) * k).toLong(), ((c and 0xFF) * k).toLong())
    }

    /** The same hue at lightness [to] (a dark glyph colour that still belongs to the icon). */
    private fun shade(c: Int, to: Float): Int {
        val l = lightness(c).coerceAtLeast(0.01f)
        val k = to / l
        return argb((((c shr 16) and 0xFF) * k).toLong().coerceIn(0, 255), (((c shr 8) and 0xFF) * k).toLong().coerceIn(0, 255), ((c and 0xFF) * k).toLong().coerceIn(0, 255))
    }

    /** Share of clearly coloured (not white / grey / black) pixels. */
    private fun vividShare(b: Bitmap): Float {
        val px = IntArray(b.width * b.height); b.getPixels(px, 0, b.width, 0, 0, b.width, b.height)
        return px.count { (it ushr 24) > 200 && saturation(it) > 0.2f && lightness(it) > 0.08f } / px.size.toFloat()
    }

    /** How much sharp detail a layer has (0 for a flat colour or a smooth gradient). */
    private fun edgeEnergy(b: Bitmap): Float {
        val w = b.width; val h = b.height
        val px = IntArray(w * h); b.getPixels(px, 0, w, 0, 0, w, h)
        var sharp = 0
        for (y in 0 until h - 1) for (x in 0 until w - 1) {
            val c = px[y * w + x]; val r = px[y * w + x + 1]; val d = px[(y + 1) * w + x]
            if (lumDiff(c, r) > 40 || lumDiff(c, d) > 40) sharp++
        }
        return sharp / (w * h).toFloat()
    }

    private fun lumDiff(a: Int, b: Int): Int {
        fun l(c: Int) = (((c shr 16) and 0xFF) * 54 + ((c shr 8) and 0xFF) * 183 + (c and 0xFF) * 19) shr 8
        return kotlin.math.abs(l(a) - l(b))
    }

    /** A drawing, not a block and not a speck. */
    private fun isGlyph(m: Bitmap): Boolean = coverage(m) in 0.012f..0.5f && solidness(m) < 0.8f

    /** Drops faint pixels (soft edges of a picture pasted on a background) that would show as a frame. */
    private fun clean(m: Bitmap): Bitmap {
        val w = m.width; val h = m.height
        val px = IntArray(w * h); m.getPixels(px, 0, w, 0, 0, w, h)
        for (i in px.indices) {
            val a = px[i] ushr 24
            px[i] = if (a < 70) 0 else (((a - 70) * 255 / 185) shl 24) or 0xFFFFFF
        }
        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { setPixels(px, 0, w, 0, 0, w, h) }
    }

    /** A monochrome layer that is really a colour picture (many saturated pixels). */
    private fun isColourPicture(mono: Drawable, size: Int): Boolean {
        val bmp = layerOnly(mono, size)
        val px = IntArray(size * size); bmp.getPixels(px, 0, size, 0, 0, size, size)
        var n = 0; var col = 0
        for (c in px) {
            if ((c ushr 24) < 200) continue
            n++
            val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
            if (max(r, max(g, b)) - min(r, min(g, b)) > 60) col++
        }
        return n > 0 && col > n * 0.25f
    }

    /** The colour filling most of the drawing's box, if one colour does (a card / plate). */
    private fun plateColor(full: Bitmap, mask: Bitmap): Int? {
        val w = full.width; val h = full.height
        val px = IntArray(w * h); full.getPixels(px, 0, w, 0, 0, w, h)
        val m = IntArray(w * h); mask.getPixels(m, 0, w, 0, 0, w, h)
        val counts = HashMap<Int, Int>(); var n = 0
        for (i in px.indices) {
            if ((m[i] ushr 24) < 200 || (px[i] ushr 24) < 230) continue
            val q = px[i] and 0xE0E0E0
            counts[q] = (counts[q] ?: 0) + 1; n++
        }
        val top = counts.maxByOrNull { it.value } ?: return null
        if (n == 0 || top.value < n * 0.55f) return null
        var r = 0L; var g = 0L; var b = 0L; var k = 0L
        for (i in px.indices) if ((m[i] ushr 24) >= 200 && (px[i] and 0xE0E0E0) == top.key) {
            r += (px[i] shr 16) and 0xFF; g += (px[i] shr 8) and 0xFF; b += px[i] and 0xFF; k++
        }
        return argb(r / k, g / k, b / k)
    }

    /** Inside the plate's box: what differs from the plate colour (text and marks on the card). */
    private fun insidePlate(full: Bitmap, plateMask: Bitmap, plate: Int): Bitmap {
        val w = full.width; val h = full.height
        val m = IntArray(w * h); plateMask.getPixels(m, 0, w, 0, 0, w, h)
        var l = w; var t = h; var r = -1; var b = -1
        for (y in 0 until h) for (x in 0 until w) if ((m[y * w + x] ushr 24) > 128) {
            l = min(l, x); r = max(r, x); t = min(t, y); b = max(b, y)
        }
        val diff = differenceMask(full, plate)
        if (r < 0) return diff
        // Stay a little inside the card so its own rounded edge is not taken for a drawing.
        val inset = ((r - l) * 0.06f).toInt()
        val px = IntArray(w * h); diff.getPixels(px, 0, w, 0, 0, w, h)
        for (y in 0 until h) for (x in 0 until w) {
            if (x < l + inset || x > r - inset || y < t + inset || y > b - inset) px[y * w + x] = 0
        }
        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { setPixels(px, 0, w, 0, 0, w, h) }
    }

    /**
     * Keeps the hue but makes sure a white glyph stays readable on it: light colours
     * (pale blue, light green, light grey) are darkened just enough; dark ones stay as they are.
     */
    fun readable(c: Int): Int {
        val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
        val lum = (0.2126f * r + 0.7152f * g + 0.0722f * b) / 255f
        if (lum <= 0.56f) return c
        val k = 0.56f / lum
        return argb((r * k).toLong(), (g * k).toLong(), (b * k).toLong())
    }

    /** Average colour of the art outside the glyph, on the diagonal band from [from] to [to]. */
    private fun averageOutside(full: Bitmap, mask: Bitmap, from: Int, to: Int): Int? {
        val w = full.width; val h = full.height
        val px = IntArray(w * h); full.getPixels(px, 0, w, 0, 0, w, h)
        val m = IntArray(w * h); mask.getPixels(m, 0, w, 0, 0, w, h)
        var r = 0L; var g = 0L; var b = 0L; var n = 0L
        for (i in px.indices) {
            val d = (i % w + i / w) / 2
            if (d !in from until to) continue
            val c = px[i]
            if ((c ushr 24) < 200 || (m[i] ushr 24) > 60) continue
            r += (c shr 16) and 0xFF; g += (c shr 8) and 0xFF; b += c and 0xFF; n++
        }
        return if (n == 0L) null else argb(r / n, g / n, b / n)
    }

    private fun distance(a: Int, b: Int): Float {
        val dr = ((a shr 16) and 0xFF) - ((b shr 16) and 0xFF)
        val dg = ((a shr 8) and 0xFF) - ((b shr 8) and 0xFF)
        val db = (a and 0xFF) - (b and 0xFF)
        return sqrt((dr * dr + dg * dg + db * db).toFloat()) / 441.7f
    }

    /** Share of the outer ring taken by its most common colour: low means a gradient or a picture. */
    private fun ringShare(bmp: Bitmap): Float {
        val w = bmp.width; val h = bmp.height
        val px = IntArray(w * h); bmp.getPixels(px, 0, w, 0, 0, w, h)
        val counts = HashMap<Int, Int>(); var total = 0
        val e = w / 10
        for (y in 0 until h) for (x in 0 until w) {
            if (x in e until w - e && y in e until h - e) continue
            val c = px[y * w + x]
            if ((c ushr 24) < 230) continue
            val q = c and 0xE0E0E0
            counts[q] = (counts[q] ?: 0) + 1; total++
        }
        if (total == 0) return 1f
        return (counts.values.maxOrNull() ?: 0) / total.toFloat()
    }

    /** White where the icon is near-white and greyish ([light]), or near-black ([light] = false). */
    private fun toneMask(full: Bitmap, light: Boolean): Bitmap {
        val w = full.width; val h = full.height
        val px = IntArray(w * h); full.getPixels(px, 0, w, 0, 0, w, h)
        val out = IntArray(w * h)
        for (i in px.indices) {
            val c = px[i]
            val a = c ushr 24
            if (a < 5) continue
            val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
            val hi = max(r, max(g, b)); val lo = min(r, min(g, b))
            val sat = if (hi == 0) 0f else (hi - lo) / hi.toFloat()
            val k = if (light) ((hi / 255f - 0.80f) / 0.12f).coerceIn(0f, 1f) * ((0.35f - sat) / 0.15f).coerceIn(0f, 1f)
            else ((0.22f - hi / 255f) / 0.10f).coerceIn(0f, 1f)
            out[i] = ((k * a).toInt() shl 24) or 0xFFFFFF
        }
        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { setPixels(out, 0, w, 0, 0, w, h) }
    }

    /** The icon as shown in a normal launcher, filling the square (no mask). */
    private fun composite(d: Drawable, size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && d is AdaptiveIconDrawable) {
            val pad = size / 4 // layers are 108 dp, the visible part the middle 72 dp
            for (l in listOfNotNull(d.background, d.foreground)) {
                val m = l.mutate()
                m.setBounds(-pad, -pad, size + pad, size + pad)
                m.draw(c)
            }
        } else {
            d.setBounds(0, 0, size, size)
            d.draw(c)
        }
        return bmp
    }

    private fun layerAlpha(layer: Drawable, size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val l = layer.mutate()
        val pad = size / 4
        l.setBounds(-pad, -pad, size + pad, size + pad)
        l.colorFilter = PorterDuffColorFilter(android.graphics.Color.WHITE, PorterDuff.Mode.SRC_IN)
        l.draw(Canvas(bmp))
        return bmp
    }

    /** Adaptive icon background: its layer's average colour (falls back to the edge ring). */
    private fun backgroundColor(bgLayer: Drawable?, full: Bitmap): Int {
        if (bgLayer == null) return ringColor(full)
        val s = 24
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val l = bgLayer.mutate()
        l.setBounds(-s / 4, -s / 4, s + s / 4, s + s / 4)
        l.draw(Canvas(bmp))
        return average(bmp, null) ?: ringColor(full)
    }

    /** Colour along the outer edge of the visible icon (legacy and full-bleed icons). */
    fun ringColor(bmp: Bitmap): Int {
        val w = bmp.width; val h = bmp.height
        val px = IntArray(w * h); bmp.getPixels(px, 0, w, 0, 0, w, h)
        // Bounding box of opaque pixels (round legacy icons have transparent corners).
        var l = w; var t = h; var r = -1; var b = -1
        for (y in 0 until h) for (x in 0 until w) if ((px[y * w + x] ushr 24) > 200) {
            l = min(l, x); r = max(r, x); t = min(t, y); b = max(b, y)
        }
        if (r < 0) return 0xFF64748B.toInt()
        val cx = (l + r) / 2f; val cy = (t + b) / 2f
        val rx = (r - l) / 2f; val ry = (b - t) / 2f
        val counts = HashMap<Int, Int>()
        for (y in t..b) for (x in l..r) {
            val c = px[y * w + x]
            if ((c ushr 24) < 230) continue
            val nx = (x - cx) / rx; val ny = (y - cy) / ry
            val dist = max(kotlin.math.abs(nx), kotlin.math.abs(ny))
            val round = sqrt(nx * nx + ny * ny)
            if (dist < 0.82f && round < 0.82f) continue
            // Quantise so near-equal shades count together; the most common one is the background.
            val q = c and 0xF0F0F0
            counts[q] = (counts[q] ?: 0) + 1
        }
        val top = counts.maxByOrNull { it.value }?.key ?: return average(bmp, null) ?: 0xFF64748B.toInt()
        // Average the real pixels of that shade for an exact colour.
        var rs = 0L; var gs = 0L; var bs = 0L; var n = 0L
        for (c in px) if ((c ushr 24) >= 230 && (c and 0xF0F0F0) == top) {
            rs += (c shr 16) and 0xFF; gs += (c shr 8) and 0xFF; bs += c and 0xFF; n++
        }
        return argb(rs / n, gs / n, bs / n)
    }

    /** White where the icon differs from its background colour; soft edges kept. */
    private fun differenceMask(full: Bitmap, bg: Int): Bitmap {
        val w = full.width; val h = full.height
        val px = IntArray(w * h); full.getPixels(px, 0, w, 0, 0, w, h)
        val br = (bg shr 16) and 0xFF; val bgG = (bg shr 8) and 0xFF; val bb = bg and 0xFF
        val out = IntArray(w * h)
        for (i in px.indices) {
            val c = px[i]
            val a = (c ushr 24) / 255f
            if (a < 0.02f) continue
            val dr = ((c shr 16) and 0xFF) - br
            val dg = ((c shr 8) and 0xFF) - bgG
            val db = (c and 0xFF) - bb
            val dist = sqrt((dr * dr + dg * dg + db * db).toFloat()) / 441.7f
            val k = ((dist - 0.10f) / 0.18f).coerceIn(0f, 1f)
            val alpha = (k * a * 255).toInt()
            out[i] = (alpha shl 24) or 0xFFFFFF
        }
        // Pixels outside the icon's own shape (transparent) never count.
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        bmp.setPixels(out, 0, w, 0, 0, w, h)
        return bmp
    }

    /**
     * Glass colour = the icon's background, exactly. Only when the background is (near) white
     * the glass takes the logo's colour instead, otherwise a white glyph would vanish.
     */
    private fun glassColor(full: Bitmap, mask: Bitmap, bg: Int): Int {
        if (lightness(bg) < 0.78f) return bg
        // Light background: the logo's own main colour (most common, not an average of many).
        val w = full.width; val h = full.height
        val px = IntArray(w * h); full.getPixels(px, 0, w, 0, 0, w, h)
        val m = IntArray(w * h); mask.getPixels(m, 0, w, 0, 0, w, h)
        val counts = HashMap<Int, Int>()
        for (i in px.indices) {
            if ((m[i] ushr 24) < 160 || (px[i] ushr 24) < 200) continue
            val q = px[i] and 0xE0E0E0
            if (lightness(q or (0xFF shl 24)) > 0.85f) continue
            counts[q] = (counts[q] ?: 0) + 1
        }
        // Many-coloured logo with a grey part: a real colour of the logo, not its grey.
        val vivid = counts.filterKeys { saturation(it) > 0.35f }
        if (vivid.values.sum() > counts.values.sum() * 0.3f) { counts.clear(); counts.putAll(vivid) }
        // White logo on a light background: the background, made readable later.
        val top = counts.maxByOrNull { it.value }?.key ?: return bg
        var r = 0L; var g = 0L; var b = 0L; var n = 0L
        for (i in px.indices) if ((m[i] ushr 24) >= 160 && (px[i] and 0xE0E0E0) == top) {
            r += (px[i] shr 16) and 0xFF; g += (px[i] shr 8) and 0xFF; b += px[i] and 0xFF; n++
        }
        return if (n == 0L) 0xFF64748B.toInt() else argb(r / n, g / n, b / n)
    }

    /** How far from grey, by the colour's own amount (dark greys count as grey, unlike [saturation]). */
    private fun chroma(c: Int): Float {
        val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
        return (max(r, max(g, b)) - min(r, min(g, b))) / 255f
    }

    private fun saturation(c: Int): Float {
        val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
        val hi = max(r, max(g, b)); val lo = min(r, min(g, b))
        return if (hi == 0) 0f else (hi - lo) / hi.toFloat()
    }

    private fun lightness(c: Int): Float {
        val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
        return (0.2126f * r + 0.7152f * g + 0.0722f * b) / 255f
    }

    private fun layerOnly(layer: Drawable, size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val l = layer.mutate()
        val pad = size / 4
        l.setBounds(-pad, -pad, size + pad, size + pad)
        l.draw(Canvas(bmp))
        return bmp
    }

    private fun differenceFrom(full: Bitmap, base: Bitmap): Bitmap {
        val w = full.width; val h = full.height
        val a = IntArray(w * h); full.getPixels(a, 0, w, 0, 0, w, h)
        val b = IntArray(w * h); base.getPixels(b, 0, w, 0, 0, w, h)
        val out = IntArray(w * h)
        for (i in a.indices) {
            val c = a[i]; val k0 = b[i]
            val dr = ((c shr 16) and 0xFF) - ((k0 shr 16) and 0xFF)
            val dg = ((c shr 8) and 0xFF) - ((k0 shr 8) and 0xFF)
            val db = (c and 0xFF) - (k0 and 0xFF)
            val dist = sqrt((dr * dr + dg * dg + db * db).toFloat()) / 441.7f
            val k = ((dist - 0.04f) / 0.10f).coerceIn(0f, 1f)
            out[i] = ((k * (c ushr 24)).toInt() shl 24) or 0xFFFFFF
        }
        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { setPixels(out, 0, w, 0, 0, w, h) }
    }

    private fun coverage(mask: Bitmap): Float {
        val w = mask.width; val h = mask.height
        val px = IntArray(w * h); mask.getPixels(px, 0, w, 0, 0, w, h)
        return px.count { (it ushr 24) > 128 } / px.size.toFloat()
    }

    /** How much of the glyph's own bounding box it fills (1 = a solid rectangle). */
    private fun solidness(mask: Bitmap): Float {
        val w = mask.width; val h = mask.height
        val px = IntArray(w * h); mask.getPixels(px, 0, w, 0, 0, w, h)
        var l = w; var t = h; var r = -1; var b = -1; var n = 0
        for (y in 0 until h) for (x in 0 until w) if ((px[y * w + x] ushr 24) > 128) {
            l = min(l, x); r = max(r, x); t = min(t, y); b = max(b, y); n++
        }
        if (r < 0) return 1f
        return n / ((r - l + 1f) * (b - t + 1f))
    }

    /** Trims the glyph to its content and centres it at one common size. */
    private fun normalize(mask: Bitmap, size: Int): Bitmap {
        val w = mask.width; val h = mask.height
        val px = IntArray(w * h); mask.getPixels(px, 0, w, 0, 0, w, h)
        var l = w; var t = h; var r = -1; var b = -1
        for (y in 0 until h) for (x in 0 until w) if ((px[y * w + x] ushr 24) > 40) {
            l = min(l, x); r = max(r, x); t = min(t, y); b = max(b, y)
        }
        val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        if (r < 0) return out
        val bw = (r - l + 1).toFloat(); val bh = (b - t + 1).toFloat()
        // Square-ish glyphs get GLYPH of the tile; wide word-logos may use more width so they stay readable.
        val scale = min(GLYPH_WIDE * size / bw, GLYPH * size / bh)
        val dw = bw * scale; val dh = bh * scale
        val dst = RectF((size - dw) / 2f, (size - dh) / 2f, (size + dw) / 2f, (size + dh) / 2f)
        Canvas(out).drawBitmap(mask, Rect(l, t, r + 1, b + 1), dst, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        return smoothEdges(out, (size / 108).coerceAtLeast(1), scale)
    }

    /**
     * Clean edges for every glyph: low-resolution icons, and glyphs cut from a picture pixel by
     * pixel, come out with stair-steps once enlarged. The edge is softened a little and then made
     * crisp again (blur, then an S-curve on the opacity): the steps melt into one smooth outline,
     * like a vector shape, while thin lines keep their weight. Stronger the more the glyph was enlarged.
     */
    private fun smoothEdges(bmp: Bitmap, base: Int, enlarged: Float): Bitmap {
        val w = bmp.width; val h = bmp.height
        val px = IntArray(w * h); bmp.getPixels(px, 0, w, 0, 0, w, h)
        val a = FloatArray(w * h) { (px[it] ushr 24) / 255f }
        val radius = if (enlarged > 1.6f) base * 2 else base
        val tmp = FloatArray(w * h)
        repeat(2) {
            for (y in 0 until h) {
                var acc = 0f
                for (x in -radius..radius) acc += a[y * w + x.coerceIn(0, w - 1)]
                for (x in 0 until w) {
                    tmp[y * w + x] = acc / (2 * radius + 1)
                    acc += a[y * w + (x + radius + 1).coerceAtMost(w - 1)] - a[y * w + (x - radius).coerceAtLeast(0)]
                }
            }
            for (x in 0 until w) {
                var acc = 0f
                for (y in -radius..radius) acc += tmp[y.coerceIn(0, h - 1) * w + x]
                for (y in 0 until h) {
                    a[y * w + x] = acc / (2 * radius + 1)
                    acc += tmp[(y + radius + 1).coerceAtMost(h - 1) * w + x] - tmp[(y - radius).coerceAtLeast(0) * w + x]
                }
            }
        }
        for (i in px.indices) {
            // S-curve: 0.32 → 0, 0.68 → 1, smooth in between (a crisp but antialiased edge).
            val t = ((a[i] - 0.32f) / 0.36f).coerceIn(0f, 1f)
            val v = t * t * (3f - 2f * t)
            val al = (v * 255f).toInt()
            val rgb = if ((px[i] ushr 24) > 0) px[i] and 0xFFFFFF else 0xFFFFFF
            px[i] = (al shl 24) or rgb
        }
        bmp.setPixels(px, 0, w, 0, 0, w, h)
        return bmp
    }

    /** The average colour of a picture's opaque pixels (an icon pack's picture: its glass tint and palette). */
    fun averageColor(bmp: Bitmap): Int = average(bmp, null) ?: 0xFF64748B.toInt()

    private fun average(bmp: Bitmap, skip: ((Int) -> Boolean)?): Int? {
        val px = IntArray(bmp.width * bmp.height)
        bmp.getPixels(px, 0, bmp.width, 0, 0, bmp.width, bmp.height)
        var r = 0L; var g = 0L; var b = 0L; var n = 0L
        for (c in px) {
            if ((c ushr 24) < 128 || skip?.invoke(c) == true) continue
            r += (c shr 16) and 0xFF; g += (c shr 8) and 0xFF; b += c and 0xFF; n++
        }
        return if (n == 0L) null else argb(r / n, g / n, b / n)
    }

    private fun argb(r: Long, g: Long, b: Long) = (0xFF shl 24) or (r.toInt() shl 16) or (g.toInt() shl 8) or b.toInt()

    fun isNearWhite(c: Int): Boolean {
        val r = (c shr 16) and 0xFF; val g = (c shr 8) and 0xFF; val b = c and 0xFF
        return min(r, min(g, b)) > 215
    }
}
