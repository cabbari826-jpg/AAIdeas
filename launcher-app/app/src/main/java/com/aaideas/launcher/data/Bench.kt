package com.aaideas.launcher.data

import android.app.Activity
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.view.FrameMetrics
import android.view.Window
import kotlin.math.abs

/**
 * The smoothness check in Settings: while the launcher turns its pages by itself, every frame's
 * real draw time comes from Android (FrameMetrics) and the battery current is read four times a
 * second. Each glass mode gets the same run, so they compare fairly.
 */
object Bench {
    enum class Mode { LIQUID, PLAIN, OFF }
    class Phase(val mode: Mode, val hz: Int)
    class Result(
        val phase: Phase, val frames: Int, val seconds: Double, val p50: Double, val p95: Double,
        val jankPct: Double, val milliamps: Int?,
        /** Slowest frame (ms) and median GPU time per frame (ms, Android 12+; 0 when unknown). */
        val worst: Double = 0.0, val gpu: Double = 0.0,
        /** Median main-thread time per frame (input, animation, layout, draw), ms. */
        val ui: Double = 0.0,
        /** The refresh rate the screen really ran at, from the gaps between frames' vsyncs. */
        val realHz: Int = 0,
    ) {
        val fps: Double get() = frames / seconds
    }

    /** Collects frame times on a background thread. */
    class FrameMeter(private val window: Window) {
        private val thread = HandlerThread("frames").apply { start() }
        private val times = ArrayList<Double>()
        private val gpuTimes = ArrayList<Double>()
        private val uiTimes = ArrayList<Double>()
        private val vsyncs = ArrayList<Long>()
        private var janky = 0
        private var budgetNs = 16_666_667L
        private val listener = Window.OnFrameMetricsAvailableListener { _, m, _ ->
            if (m.getMetric(FrameMetrics.FIRST_DRAW_FRAME) == 1L) return@OnFrameMetricsAvailableListener
            val total = m.getMetric(FrameMetrics.TOTAL_DURATION)
            val deadline = if (Build.VERSION.SDK_INT >= 31) m.getMetric(FrameMetrics.DEADLINE) else budgetNs
            val gpu = if (Build.VERSION.SDK_INT >= 31) m.getMetric(FrameMetrics.GPU_DURATION) else 0L
            val ui = m.getMetric(FrameMetrics.INPUT_HANDLING_DURATION) + m.getMetric(FrameMetrics.ANIMATION_DURATION) +
                m.getMetric(FrameMetrics.LAYOUT_MEASURE_DURATION) + m.getMetric(FrameMetrics.DRAW_DURATION)
            val vsync = if (Build.VERSION.SDK_INT >= 26) m.getMetric(FrameMetrics.VSYNC_TIMESTAMP) else 0L
            synchronized(times) { times += total / 1e6; gpuTimes += gpu / 1e6; uiTimes += ui / 1e6; vsyncs += vsync; if (total > deadline) janky++ }
        }
        private var started = 0L

        fun start(hz: Float) {
            budgetNs = (1e9 / hz).toLong()
            synchronized(times) { times.clear(); gpuTimes.clear(); uiTimes.clear(); vsyncs.clear(); janky = 0 }
            started = System.nanoTime()
            window.addOnFrameMetricsAvailableListener(listener, Handler(thread.looper))
        }

        /** Frames, seconds, median ms, 95th percentile ms, janky %, worst ms, median GPU ms, median UI ms, real Hz. */
        fun stop(): DoubleArray {
            runCatching { window.removeOnFrameMetricsAvailableListener(listener) }
            val secs = (System.nanoTime() - started) / 1e9
            val t = synchronized(times) { times.sorted() }
            fun pct(p: Double) = if (t.isEmpty()) 0.0 else t[((t.size - 1) * p).toInt()]
            val g = synchronized(times) { gpuTimes.sorted() }
            val u = synchronized(times) { uiTimes.sorted() }
            // The screen's real rate: the smallest common gap between consecutive frames' vsyncs.
            val gaps = synchronized(times) { vsyncs.sorted().zipWithNext { a, b -> b - a }.filter { it in 3_000_000L..40_000_000L }.sorted() }
            val realHz = if (gaps.size < 10) 0.0 else 1e9 / gaps[gaps.size / 10]
            return doubleArrayOf(
                t.size.toDouble(), secs, pct(0.5), pct(0.95), if (t.isEmpty()) 0.0 else synchronized(times) { janky } * 100.0 / t.size,
                t.lastOrNull() ?: 0.0, if (g.isEmpty()) 0.0 else g[g.size / 2],
                if (u.isEmpty()) 0.0 else u[u.size / 2], realHz,
            )
        }

        fun close() = thread.quitSafely()
    }

    /** Average battery current in mA while [sampling] runs; null if the phone does not report it. */
    class Current(activity: Activity) {
        private val bm = activity.getSystemService(BatteryManager::class.java)
        private val samples = ArrayList<Long>()
        fun sample() {
            val v = bm?.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) ?: return
            if (v != Long.MIN_VALUE && v != 0L) samples += abs(v)
        }
        fun reset() = samples.clear()
        fun average(): Int? {
            if (samples.isEmpty()) return null
            val avg = samples.average()
            // Most phones report microamps, a few report milliamps.
            return (if (avg > 20_000) avg / 1000 else avg).toInt()
        }
    }

    fun charging(activity: Activity): Boolean =
        activity.getSystemService(BatteryManager::class.java)?.isCharging == true

    /** The highest refresh rate the screen offers at its current resolution. */
    fun maxHz(activity: Activity): Float {
        val d = if (Build.VERSION.SDK_INT >= 30) activity.display else @Suppress("DEPRECATION") activity.windowManager.defaultDisplay
        val cur = d?.mode ?: return 60f
        return d.supportedModes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }.maxOfOrNull { it.refreshRate } ?: cur.refreshRate
    }

    /**
     * Android 15+ votes a refresh rate per view: an animation nobody's finger drives (the test's
     * page turns) gets "normal" (60 Hz on a Pixel) however the window asks. During the test the
     * launcher says it needs the high rate, so the 120 Hz phases really run at 120 Hz.
     */
    fun voteHigh(activity: Activity, high: Boolean?) {
        if (Build.VERSION.SDK_INT < 35) return
        activity.window.decorView.setRequestedFrameRate(
            when (high) { true -> android.view.View.REQUESTED_FRAME_RATE_CATEGORY_HIGH; false -> android.view.View.REQUESTED_FRAME_RATE_CATEGORY_NORMAL; null -> android.view.View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT },
        )
    }

    /** Asks for a refresh rate (the system may still lower it, e.g. in battery saver). */
    fun preferHz(activity: Activity, hz: Float) {
        val d = if (Build.VERSION.SDK_INT >= 30) activity.display else @Suppress("DEPRECATION") activity.windowManager.defaultDisplay
        val cur = d?.mode ?: return
        val mode = d.supportedModes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
            .minByOrNull { abs(it.refreshRate - hz) } ?: return
        val w = activity.window
        w.attributes = w.attributes.apply { preferredDisplayModeId = mode.modeId; preferredRefreshRate = mode.refreshRate }
    }

    fun currentHz(activity: Activity): Float {
        val d = if (Build.VERSION.SDK_INT >= 30) activity.display else @Suppress("DEPRECATION") activity.windowManager.defaultDisplay
        return d?.refreshRate ?: 60f
    }

    fun report(results: List<Result>, device: String, charging: Boolean): String = buildString {
        appendLine("Şüşə — $device, Android ${Build.VERSION.RELEASE}")
        if (charging) appendLine("(charging: battery figures not reliable)")
        for (r in results) appendLine(
            "${r.phase.mode} @${r.phase.hz}Hz (screen ran %d Hz): %.0f fps, median %.1f ms, p95 %.1f ms, worst %.0f ms, UI %.1f ms, GPU %.1f ms, janky %.1f%%, %s".format(
                java.util.Locale.US, r.realHz, r.fps, r.p50, r.p95, r.worst, r.ui, r.gpu, r.jankPct, r.milliamps?.let { "$it mA" } ?: "mA n/a",
            ),
        )
    }
}
