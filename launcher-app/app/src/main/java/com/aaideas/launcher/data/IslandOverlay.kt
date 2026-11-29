package com.aaideas.launcher.data

import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.WindowManager
import androidx.compose.ui.platform.ComposeView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.aaideas.launcher.BuildConfig
import com.aaideas.launcher.ui.DynamicIsland

/**
 * Premium. Paid features; until Play billing exists the test builds have them unlocked.
 * Later the over-apps island moves into a module that Play downloads after purchase.
 */
object Premium {
    fun unlocked(context: Context): Boolean =
        // Until Play billing exists: the test switch in settings (test builds only).
        BuildConfig.DEBUG || (BuildConfig.TEST_BUILD && context.getSharedPreferences("launcher", Context.MODE_PRIVATE).getBoolean("premium", false))
}

/**
 * The island over every app (premium, off by default): a small window of its own at the
 * front camera, kept by [LiveListener]. Needs "Display over other apps", asked for only when
 * the owner switches the option on. Steps aside while the launcher's home screen is showing.
 */
class IslandOverlay(private val context: Context) : LifecycleOwner, SavedStateRegistryOwner {
    private val wm = context.getSystemService(WindowManager::class.java)
    private val registry = LifecycleRegistry(this)
    private val saved = SavedStateRegistryController.create(this)
    override val lifecycle: Lifecycle get() = registry
    override val savedStateRegistry: SavedStateRegistry get() = saved.savedStateRegistry
    private var view: ComposeView? = null

    fun show() {
        if (view != null || !allowed(context)) return
        saved.performRestore(null)
        registry.currentState = Lifecycle.State.RESUMED
        val v = ComposeView(context).apply {
            setViewTreeLifecycleOwner(this@IslandOverlay)
            setViewTreeSavedStateRegistryOwner(this@IslandOverlay)
            setContent {
                DynamicIsland(
                    onOpen = { pi -> runCatching { pi?.send() } },
                    onOpenApp = { pkg ->
                        context.packageManager.getLaunchIntentForPackage(pkg)?.let {
                            runCatching { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                        }
                    },
                    floating = true,
                    onBigWindow = { big -> resize(big) },
                )
            }
            // A tap anywhere outside the island closes it.
            setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_OUTSIDE) Live.outsideTaps++; false }
        }
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            if (Build.VERSION.SDK_INT >= 28) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            title = "Şüşə island"
        }
        // Sit on the camera: its height decides where the pill goes.
        val cut = if (Build.VERSION.SDK_INT >= 30) wm.currentWindowMetrics.windowInsets.displayCutout?.boundingRects?.firstOrNull() else null
        if (cut != null) {
            lp.y = (cut.top - 4 * context.resources.displayMetrics.density).toInt().coerceAtLeast(0)
            lp.x = (cut.exactCenterX() - context.resources.displayMetrics.widthPixels / 2f).toInt()
        } else lp.y = (8 * context.resources.displayMetrics.density).toInt()
        runCatching { wm.addView(v, lp); view = v; params = lp }
    }

    private var params: WindowManager.LayoutParams? = null

    /** Open: the whole width and room for the big card; closed: just the pill. */
    private fun resize(big: Boolean) {
        val v = view ?: return
        val lp = params ?: return
        lp.width = if (big) WindowManager.LayoutParams.MATCH_PARENT else WindowManager.LayoutParams.WRAP_CONTENT
        lp.height = if (big) (320 * context.resources.displayMetrics.density).toInt() else WindowManager.LayoutParams.WRAP_CONTENT
        runCatching { wm.updateViewLayout(v, lp) }
    }

    fun hide() {
        view?.let { runCatching { wm.removeView(it) } }
        view = null
        if (registry.currentState != Lifecycle.State.INITIALIZED) registry.currentState = Lifecycle.State.DESTROYED
    }

    companion object {
        fun allowed(context: Context) = Settings.canDrawOverlays(context)
        fun askIntent(context: Context) = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
    }
}
