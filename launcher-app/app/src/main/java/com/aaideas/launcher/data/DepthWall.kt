package com.aaideas.launcher.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.coroutines.resume

/**
 * Volumetric wallpaper (premium): the subject of the wallpaper (a mountain, a cat, people) is cut
 * out on the phone and drawn again over the clock, so it seems to stand in front of it.
 * The cut-out is the size of the wallpaper and is kept on disk, one per wallpaper.
 * Nothing leaves the phone; the model comes from Google Play services the first time.
 */
object DepthWall {
    enum class Status { IDLE, DOWNLOADING, WORKING, READY, NO_SUBJECT, FAILED }
    var status by mutableStateOf(Status.IDLE); private set

    private fun file(context: Context, key: String) = File(context.filesDir, "depth-$key.png")

    /** A cheap fingerprint of the wallpaper, so a new one gets a new cut-out. */
    fun key(b: Bitmap): String {
        var h = b.width * 31 + b.height
        for (y in 0 until 12) for (x in 0 until 8) h = h * 31 + b.getPixel(x * (b.width - 1) / 7, y * (b.height - 1) / 11)
        return Integer.toHexString(h)
    }

    /** The cut-out for this wallpaper: from disk, or made now (downloading the model first if needed). */
    suspend fun foreground(context: Context, wall: Bitmap): Bitmap? {
        val key = withContext(Dispatchers.Default) { key(wall) }
        val f = file(context, key)
        if (f.exists()) return withContext(Dispatchers.IO) { BitmapFactory.decodeFile(f.path) }?.also { status = Status.READY }
        val options = SubjectSegmenterOptions.Builder().enableForegroundBitmap().build()
        val segmenter = SubjectSegmentation.getClient(options)
        try {
            status = Status.DOWNLOADING
            val installed = suspendCancellableCoroutine { c ->
                ModuleInstall.getClient(context).installModules(ModuleInstallRequest.newBuilder().addApi(segmenter).build())
                    .addOnSuccessListener { c.resume(true) }.addOnFailureListener { c.resume(false) }
            }
            if (!installed) { status = Status.FAILED; return null }
            status = Status.WORKING
            val fg = suspendCancellableCoroutine<Bitmap?> { c ->
                segmenter.process(InputImage.fromBitmap(wall, 0))
                    .addOnSuccessListener { c.resume(it.foregroundBitmap) }.addOnFailureListener { c.resume(null) }
            }
            if (fg == null || !hasSubject(fg)) { status = Status.NO_SUBJECT; return null }
            withContext(Dispatchers.IO) {
                context.filesDir.listFiles { x -> x.name.startsWith("depth-") }?.forEach { it.delete() }
                f.outputStream().use { fg.compress(Bitmap.CompressFormat.PNG, 100, it) }
            }
            status = Status.READY
            return fg
        } catch (e: Exception) {
            status = Status.FAILED; return null
        } finally {
            segmenter.close()
        }
    }

    private fun hasSubject(fg: Bitmap): Boolean {
        var n = 0
        for (y in 0 until 40) for (x in 0 until 20) if (fg.getPixel(x * (fg.width - 1) / 19, y * (fg.height - 1) / 39) ushr 24 > 128) n++
        return n >= 8
    }

    /**
     * How much of [rect] (window pixels) the subject covers, 0..1. Above about a half the time
     * would be hard to read, so the clock then stays in front.
     */
    fun cover(fg: Bitmap, windowW: Int, left: Float, top: Float, w: Float, h: Float): Float {
        if (w <= 0f || h <= 0f) return 0f
        val s = fg.width / windowW.toFloat()
        var n = 0; var all = 0
        for (j in 0 until 10) for (i in 0 until 24) {
            val x = ((left + w * (i + 0.5f) / 24) * s).toInt(); val y = ((top + h * (j + 0.5f) / 10) * s).toInt()
            if (x !in 0 until fg.width || y !in 0 until fg.height) continue
            all++; if (fg.getPixel(x, y) ushr 24 > 128) n++
        }
        return if (all == 0) 0f else n / all.toFloat()
    }
}
