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
        // Exactly one island over the apps, even if Android starts the listener twice (owner,
        // 29.11: the island was drawn twice, one over the other).
        current?.takeIf { it !== this }?.hide()
        current = this
        saved.performRestore(null)
        registry.currentState = Lifecycle.State.RESUMED
        val cut = if (Build.VERSION.SDK_INT >= 30) wm.currentWindowMetrics.windowInsets.displayCutout?.boundingRects?.firstOrNull() else null
        val v = ComposeView(context).apply {
            setViewTreeLifecycleOwner(this@IslandOverlay)
            setViewTreeSavedStateRegistryOwner(this@IslandOverlay)
            setContent { com.aaideas.launcher.ui.WithUiFont {
                DynamicIsland(
                    onOpen = { pi -> runCatching { pi?.send() } },
                    onOpenApp = { pkg ->
                        context.packageManager.getLaunchIntentForPackage(pkg)?.let {
                            runCatching { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                        }
                    },
                    floating = true,
                    onBigWindow = { big -> resize(big) },
                    screenCutout = cut,
                )
            } }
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
        // The window starts at the screen's top edge, centred on the camera; the island inside
        // keeps the same margin round the hole as on the home screen (owner, 29.11: «прилипает»).
        lp.y = 0
        pillX = if (cut != null) (cut.exactCenterX() - context.resources.displayMetrics.widthPixels / 2f).toInt() else 0
        lp.x = pillX
        runCatching { wm.addView(v, lp); view = v; params = lp }
    }

    private var params: WindowManager.LayoutParams? = null
    private var pillX = 0

    /** Open: the whole width and room for the big card; closed: just the pill. */
    private fun resize(big: Boolean) {
        val v = view ?: return
        val lp = params ?: return
        lp.width = if (big) WindowManager.LayoutParams.MATCH_PARENT else WindowManager.LayoutParams.WRAP_CONTENT
        lp.height = if (big) (360 * context.resources.displayMetrics.density).toInt() else WindowManager.LayoutParams.WRAP_CONTENT
        lp.x = if (big) 0 else pillX
        runCatching { wm.updateViewLayout(v, lp) }
    }

    fun hide() {
        view?.let { runCatching { wm.removeView(it) } }
        view = null
        if (current === this) current = null
        if (registry.currentState != Lifecycle.State.INITIALIZED) registry.currentState = Lifecycle.State.DESTROYED
    }

    companion object {
        private var current: IslandOverlay? = null
        fun allowed(context: Context) = Settings.canDrawOverlays(context)
        fun askIntent(context: Context) = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
    }
}
