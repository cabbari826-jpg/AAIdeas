package com.aaideas.launcher.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import java.io.File

/**
 * Finished glass icons saved on the phone, so they are made once (first start, or when an app
 * updates) and afterwards appear together with the home screen instead of popping in.
 * [stamp] changes when the app updates or the processing changes, which makes a new file.
 */
class IconCache(context: Context) {
    private val dir = File(context.filesDir, "glass-icons").apply { mkdirs() }

    private fun base(key: String, stamp: String) = key.replace(Regex("[^A-Za-z0-9._-]"), "_") + "_" + stamp

    fun load(key: String, stamp: String): GlassIcon? = runCatching {
        val b = base(key, stamp)
        val meta = File(dir, "$b.txt").takeIf { it.exists() }?.readText()?.split('|') ?: return null
        val glyph = BitmapFactory.decodeFile(File(dir, "$b.g.png").path) ?: return null
        val field = File(dir, "$b.f.png").takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }
        GlassIcon(
            glyph = glyph.asImageBitmap(),
            color = meta[0].toInt(),
            whiteGlyph = meta[1] == "1",
            color2 = meta.getOrNull(2)?.toIntOrNull(),
            field = field?.asImageBitmap(),
            glyphColor = meta.getOrNull(3)?.toIntOrNull() ?: 0xFFFFFFFF.toInt(),
            keyed = meta.getOrNull(4) == "1",
        )
    }.getOrNull()

    fun save(key: String, stamp: String, icon: GlassIcon) {
        runCatching {
            val b = base(key, stamp)
            File(dir, "$b.g.png").outputStream().use { icon.glyph.asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }
            icon.field?.let { f -> File(dir, "$b.f.png").outputStream().use { f.asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) } }
            // Written last: a half-written icon is never read back.
            File(dir, "$b.txt").writeText("${icon.color}|${if (icon.whiteGlyph) 1 else 0}|${icon.color2 ?: ""}|${icon.glyphColor}|${if (icon.keyed) 1 else 0}")
        }
    }

    /** Removes icons of apps that are gone or were updated. */
    fun prune(keep: Collection<Pair<String, String>>) {
        val names = keep.map { (k, s) -> base(k, s) }.toHashSet()
        dir.listFiles()?.forEach { f ->
            val b = f.name.removeSuffix(".txt").removeSuffix(".g.png").removeSuffix(".f.png")
            if (b !in names) f.delete()
        }
    }
}
