package com.aaideas.launcher.data

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import androidx.compose.ui.graphics.asImageBitmap
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory

/**
 * Third-party icon packs from Google Play (the common Nova / ADW / Apex format): the pack lists
 * which drawable stands for which app in appfilter.xml. A pack icon is shown as the pack drew it,
 * in our glass shape; apps the pack does not cover keep Şüşə's glass icon.
 */
object IconPacks {
    private val ACTIONS = listOf(
        "com.novalauncher.THEME", "org.adw.launcher.THEMES", "com.gau.go.launcherex.theme",
        "com.anddoes.launcher.THEME", "com.teslacoilsw.launcher.THEME",
    )

    /** Installed packs: package to its name, sorted by name. */
    fun installed(context: Context): List<Pair<String, String>> {
        val pm = context.packageManager
        val seen = LinkedHashMap<String, String>()
        for (a in ACTIONS) {
            val found = runCatching { pm.queryIntentActivities(Intent(a), PackageManager.GET_META_DATA) }.getOrNull().orEmpty()
            for (ri in found) {
                val pkg = ri.activityInfo?.packageName ?: continue
                if (pkg !in seen) seen[pkg] = ri.loadLabel(pm)?.toString().orEmpty().ifEmpty { pkg }
            }
        }
        return seen.toList().sortedBy { it.second.lowercase() }
    }

    /** One loaded pack: component ("pkg/cls") to drawable name. */
    class Pack(val pkg: String, private val res: Resources, private val map: Map<String, String>) {
        fun has(c: ComponentName) = key(c) in map || c.packageName in map

        /** The pack's picture for [c] at [size] px, or null when the pack has none. */
        fun icon(c: ComponentName, size: Int): GlassIcon? {
            val name = map[key(c)] ?: map[c.packageName] ?: return null
            val id = res.getIdentifier(name, "drawable", pkg).takeIf { it != 0 }
                ?: res.getIdentifier(name, "mipmap", pkg).takeIf { it != 0 } ?: return null
            val d = runCatching { res.getDrawable(id, null) }.getOrNull() ?: return null
            val bmp = draw(d, size)
            return GlassIcon(bmp.asImageBitmap(), IconProcessor.averageColor(bmp), whiteGlyph = false)
        }

        private fun key(c: ComponentName) = "${c.packageName}/${c.className}"
    }

    fun load(context: Context, pkg: String): Pack? = runCatching {
        val res = context.packageManager.getResourcesForApplication(pkg)
        Pack(pkg, res, parse(res, pkg))
    }.getOrNull()

    /** appfilter.xml from the pack's res/xml, or its assets. Entries look like
     *  `<item component="ComponentInfo{pkg/cls}" drawable="name"/>`. */
    private fun parse(res: Resources, pkg: String): Map<String, String> {
        val out = HashMap<String, String>()
        val parser: XmlPullParser = res.getIdentifier("appfilter", "xml", pkg).takeIf { it != 0 }?.let { res.getXml(it) }
            ?: run {
                val stream = runCatching { res.assets.open("appfilter.xml") }.getOrNull() ?: return out
                XmlPullParserFactory.newInstance().newPullParser().apply { setInput(stream, "utf-8") }
            }
        var ev = parser.eventType
        while (ev != XmlPullParser.END_DOCUMENT) {
            if (ev == XmlPullParser.START_TAG && parser.name == "item") {
                val comp = parser.getAttributeValue(null, "component")
                val draw = parser.getAttributeValue(null, "drawable")
                if (comp != null && !draw.isNullOrEmpty()) {
                    val inner = comp.substringAfter("ComponentInfo{", "").substringBefore("}")
                    if (inner.contains('/')) {
                        val p = inner.substringBefore('/'); var c = inner.substringAfter('/')
                        if (c.startsWith(".")) c = p + c
                        out.putIfAbsent("$p/$c", draw)
                        out.putIfAbsent(p, draw)
                    }
                }
            }
            ev = runCatching { parser.next() }.getOrElse { XmlPullParser.END_DOCUMENT }
        }
        return out
    }

    private fun draw(d: Drawable, size: Int): Bitmap {
        val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        d.setBounds(0, 0, size, size); d.draw(Canvas(b))
        return b
    }
}
