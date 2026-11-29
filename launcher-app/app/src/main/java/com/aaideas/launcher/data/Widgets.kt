package com.aaideas.launcher.data

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.UserManager
import android.util.SizeF
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.ViewConfiguration
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.graphics.drawable.toBitmap
import java.text.Collator
import java.util.Locale
import kotlin.math.abs

/** Widget sizes in home-screen cells (4 columns × 5 rows a page). */
enum class WidgetSize(val w: Int, val h: Int, val tag: Char) {
    SMALL(2, 2, 'S'), WIDE(4, 2, 'W'), LARGE(4, 4, 'L');
    val label: String get() = "$w×$h"
    companion object { fun of(c: Char?) = entries.firstOrNull { it.tag == c } ?: WIDE }
}

/**
 * A widget on a home page, among the app icons. It holds one widget or a stack of several that
 * the owner flips through with a swipe up or down. Each member is a system widget id (> 0) or one
 * of the launcher's own glass widgets (< 0, see [GlassKind]). [page] 0 is the main home page.
 */
data class PlacedWidget(
    val members: List<Int>, val page: Int, val size: WidgetSize,
    /** Where the owner dropped it: row * COLS + col on its page; -1 = first free spot. */
    val at: Int = -1,
) {
    val id: Int get() = members.first()
}

/** The launcher's own glass widgets. A member id is -(serial * 16 + code). */
enum class GlassKind(val code: Int) {
    BATTERY(1), PLAYER(2), PHOTO(3), NOTE(4), SPEED(5), CALENDAR(6), WEATHER(7), DATE(8), PANEL(9);
    companion object {
        fun of(member: Int): GlassKind? = if (member >= 0) null else entries.firstOrNull { it.code == (-member) % 16 }
    }
}

/**
 * Per-widget choices made from the widget's long-press menu (calendar view, player progress),
 * kept by widget id. [version] makes the widgets redraw when one changes.
 */
object WidgetOptions {
    var version by androidx.compose.runtime.mutableIntStateOf(0); private set
    private fun sp(c: Context) = c.getSharedPreferences("widget_options", Context.MODE_PRIVATE)
    fun get(c: Context, id: Int): String? = sp(c).getString("w$id", null)
    fun set(c: Context, id: Int, value: String) { sp(c).edit().putString("w$id", value).apply(); version++ }
}

/** One widget in the picker. [info] is null only in screenshot tests. */
class WidgetChoice(
    val info: AppWidgetProviderInfo?,
    val appLabel: String,
    val label: String,
    val preview: ImageBitmap?,
    val cells: String,
    /** One of the launcher's own widgets (then [info] is null). */
    val glass: GlassKind? = null,
)

/**
 * Hosts other apps' widgets (AppWidgetHost). The list of placed widgets is kept in
 * SharedPreferences as "id:height" so it survives restarts; widgets whose app is gone are dropped.
 */
val GlassKind.title: Int get() = when (this) {
    GlassKind.BATTERY -> com.aaideas.launcher.R.string.gw_battery
    GlassKind.PLAYER -> com.aaideas.launcher.R.string.gw_player
    GlassKind.PHOTO -> com.aaideas.launcher.R.string.gw_photo
    GlassKind.NOTE -> com.aaideas.launcher.R.string.gw_note
    GlassKind.SPEED -> com.aaideas.launcher.R.string.gw_speed
    GlassKind.CALENDAR -> com.aaideas.launcher.R.string.gw_calendar
    GlassKind.WEATHER -> com.aaideas.launcher.R.string.weather
    GlassKind.DATE -> com.aaideas.launcher.R.string.gw_date
    GlassKind.PANEL -> com.aaideas.launcher.R.string.gw_panel
}
val GlassKind.startSize: WidgetSize get() = when (this) {
    GlassKind.BATTERY, GlassKind.PLAYER, GlassKind.PANEL -> WidgetSize.WIDE
    else -> WidgetSize.SMALL
}

class WidgetRepository(private val context: Context) {
    private val manager = AppWidgetManager.getInstance(context)
    private val host = Host(context)
    private val sp = context.getSharedPreferences("widgets", Context.MODE_PRIVATE)
    private val views = HashMap<Int, HostView>()
    private val density = context.resources.displayMetrics.density

    val placed = mutableStateListOf<PlacedWidget>().apply {
        val saved = sp.getString("list", null)
        if (saved == null) {
            // First start: weather and date on the main page, as before.
            add(PlacedWidget(listOf(-(1 * 16 + GlassKind.WEATHER.code)), 0, WidgetSize.SMALL))
            add(PlacedWidget(listOf(-(2 * 16 + GlassKind.DATE.code)), 0, WidgetSize.SMALL))
            sp.edit().putInt("serial", 2).apply()
        } else addAll(
            saved.split(',').mapNotNull { s ->
                // "id|id:page:S"; older "id:height" (the old widgets page) goes to the first app page.
                val parts = s.split(':')
                if (parts.size < 2) return@mapNotNull null
                val members = parts[0].split('|').mapNotNull { it.toIntOrNull() }
                    .filter { it < 0 || runCatching { manager.getAppWidgetInfo(it) }.getOrNull() != null }
                if (members.isEmpty()) return@mapNotNull null
                if (parts.size == 2) PlacedWidget(members, 1, WidgetSize.WIDE)
                else PlacedWidget(members, parts[1].toIntOrNull() ?: 1, WidgetSize.of(parts[2].firstOrNull()), parts.getOrNull(3)?.toIntOrNull() ?: -1)
            },
        )
        if (saved != null && !sp.getBoolean("homeDefaults", false)) {
            // Upgrading from the widgets page: weather and date become widgets on the main page.
            add(0, PlacedWidget(listOf(-(9001 * 16 + GlassKind.WEATHER.code)), 0, WidgetSize.SMALL))
            add(1, PlacedWidget(listOf(-(9002 * 16 + GlassKind.DATE.code)), 0, WidgetSize.SMALL))
        }
    }.also { sp.edit().putBoolean("homeDefaults", true).apply() }

    /** The page new widgets go to (where the owner long-pressed). */
    var targetPage = 0

    fun startListening() = runCatching { host.startListening() }
    fun stopListening() = runCatching { host.stopListening() }

    private fun save() = sp.edit().putString("list", placed.joinToString(",") { "${it.members.joinToString("|")}:${it.page}:${it.size.tag}:${it.at}" }).apply()

    /** The card a member is in. */
    fun cardOf(member: Int): Int = placed.indexOfFirst { member in it.members }

    /** One of the launcher's own widgets, as a new card at the end. */
    fun addGlass(kind: GlassKind) {
        val serial = sp.getInt("serial", 0) + 1
        sp.edit().putInt("serial", serial).apply()
        placed += PlacedWidget(listOf(-(serial * 16 + kind.code)), targetPage, kind.startSize); save()
    }

    /** Puts the next card's widgets into this card's stack. */
    fun stackWithNext(member: Int) {
        val i = cardOf(member)
        if (i < 0 || i >= placed.lastIndex) return
        val a = placed[i]; val b = placed.removeAt(i + 1)
        placed[i] = a.copy(members = a.members + b.members); save()
    }

    /** Takes a widget out of its stack: it becomes its own card just below. */
    fun unstack(member: Int) {
        val i = cardOf(member)
        if (i < 0 || placed[i].members.size < 2) return
        val c = placed[i]
        placed[i] = c.copy(members = c.members - member)
        placed.add(i + 1, c.copy(members = listOf(member))); save()
    }

    /** Every widget offered by installed apps (all profiles), grouped by app name. */
    fun choices(): List<WidgetChoice> {
        val um = context.getSystemService(UserManager::class.java)
        val collator = Collator.getInstance(Locale.getDefault()).apply { strength = Collator.PRIMARY }
        val pm = context.packageManager
        return um.userProfiles.flatMap { runCatching { manager.getInstalledProvidersForProfile(it) }.getOrDefault(emptyList()) }
            .filter { it.widgetCategory and AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN != 0 }
            .map { info ->
                val app = runCatching { pm.getApplicationLabel(pm.getApplicationInfo(info.provider.packageName, 0)).toString() }
                    .getOrDefault(info.provider.packageName)
                val preview = runCatching {
                    (info.loadPreviewImage(context, 0) ?: info.loadIcon(context, 0))?.let { d ->
                        val w = d.intrinsicWidth.takeIf { it > 0 } ?: (120 * density).toInt()
                        val h = d.intrinsicHeight.takeIf { it > 0 } ?: (120 * density).toInt()
                        val k = minOf(1f, 600f / maxOf(w, h))
                        d.toBitmap((w * k).toInt().coerceAtLeast(1), (h * k).toInt().coerceAtLeast(1)).asImageBitmap()
                    }
                }.getOrNull()
                WidgetChoice(info, app, info.loadLabel(pm) ?: app, preview, cells(info))
            }
            .sortedWith { a, b -> collator.compare(a.appLabel, b.appLabel).takeIf { it != 0 } ?: collator.compare(a.label, b.label) }
    }

    /** The launcher's own widgets, shown first in the picker. */
    // The date card duplicated the calendar: one calendar (today or month, chosen on the widget) replaces the date (owner, 29.11).
    fun glassChoices(): List<WidgetChoice> = GlassKind.entries.filter { it != GlassKind.DATE }.map {
        WidgetChoice(null, context.getString(com.aaideas.launcher.R.string.app_name), context.getString(it.title), null, it.startSize.label, it)
    }

    private fun cells(info: AppWidgetProviderInfo): String {
        if (Build.VERSION.SDK_INT >= 31 && info.targetCellWidth > 0 && info.targetCellHeight > 0) return "${info.targetCellWidth}×${info.targetCellHeight}"
        fun n(px: Int) = ((px / density + 30) / 70).toInt().coerceIn(1, 4)
        return "${n(info.minWidth)}×${n(info.minHeight)}"
    }

    /** Starting size for a new widget: the nearest of 2×2, 4×2, 4×4 to what it asks for. */
    private fun startSize(info: AppWidgetProviderInfo): WidgetSize {
        fun n(px: Int) = ((px / density + 30) / 70).toInt().coerceIn(1, 4)
        val w = if (Build.VERSION.SDK_INT >= 31 && info.targetCellWidth > 0) info.targetCellWidth else n(info.minWidth)
        val h = if (Build.VERSION.SDK_INT >= 31 && info.targetCellHeight > 0) info.targetCellHeight else n(info.minHeight)
        return when { h > 2 -> WidgetSize.LARGE; w > 2 -> WidgetSize.WIDE; else -> WidgetSize.SMALL }
    }

    /**
     * Sizes the widget may take, by its own rules (as Pixel Launcher reads them): not smaller than
     * it can shrink to, not bigger than it allows, and only in the directions it resizes. Our own
     * widgets take every size.
     */
    fun allowedSizes(id: Int, current: WidgetSize): List<WidgetSize> {
        if (id < 0) return WidgetSize.entries
        val info = info(id) ?: return WidgetSize.entries
        fun cells(px: Int) = ((px / density + 30) / 70).toInt().coerceIn(1, 4)
        val start = startSize(info)
        val horiz = info.resizeMode and AppWidgetProviderInfo.RESIZE_HORIZONTAL != 0
        val vert = info.resizeMode and AppWidgetProviderInfo.RESIZE_VERTICAL != 0
        val minW = cells(if (info.minResizeWidth > 0) info.minResizeWidth else info.minWidth)
        val minH = cells(if (info.minResizeHeight > 0) info.minResizeHeight else info.minHeight)
        val maxW = if (Build.VERSION.SDK_INT >= 31 && info.maxResizeWidth > 0) cells(info.maxResizeWidth) else 4
        val maxH = if (Build.VERSION.SDK_INT >= 31 && info.maxResizeHeight > 0) cells(info.maxResizeHeight) else 4
        val ok = WidgetSize.entries.filter { z ->
            (z.w == start.w || horiz) && (z.h == start.h || vert) &&
                z.w >= minOf(minW, start.w) && z.h >= minOf(minH, start.h) && z.w <= maxOf(maxW, start.w) && z.h <= maxOf(maxH, start.h)
        }
        return (ok + current).distinct().sortedBy { it.ordinal }
    }

    /** Step 1: a new id. Returns the id and whether the system already allows binding it. */
    fun allocate(info: AppWidgetProviderInfo): Pair<Int, Boolean> {
        val id = host.allocateAppWidgetId()
        val ok = runCatching { manager.bindAppWidgetIdIfAllowed(id, info.profile, info.provider, null) }.getOrDefault(false)
        return id to ok
    }

    fun info(id: Int): AppWidgetProviderInfo? = runCatching { manager.getAppWidgetInfo(id) }.getOrNull()

    fun needsConfigure(info: AppWidgetProviderInfo): Boolean {
        if (info.configure == null) return false
        // Android 12+: the widget may say setup is optional (it can be done later from the widget).
        if (Build.VERSION.SDK_INT >= 31 &&
            info.widgetFeatures and AppWidgetProviderInfo.WIDGET_FEATURE_CONFIGURATION_OPTIONAL != 0 &&
            info.widgetFeatures and AppWidgetProviderInfo.WIDGET_FEATURE_RECONFIGURABLE != 0) return false
        return true
    }

    fun startConfigure(activity: android.app.Activity, id: Int, requestCode: Int): Boolean =
        runCatching { host.startAppWidgetConfigureActivityForResult(activity, id, 0, requestCode, null) }.isSuccess

    /** Last step: the widget goes to the end of the widgets page. */
    fun add(id: Int) {
        val info = info(id) ?: return discard(id)
        if (cardOf(id) < 0) { placed += PlacedWidget(listOf(id), targetPage, startSize(info)); save() }
    }

    fun discard(id: Int) { runCatching { host.deleteAppWidgetId(id) } }

    /** Removes one widget; a stack keeps its other widgets. */
    fun remove(id: Int) {
        val i = cardOf(id)
        if (i >= 0) {
            val rest = placed[i].members - id
            if (rest.isEmpty()) placed.removeAt(i) else placed[i] = placed[i].copy(members = rest)
        }
        if (id > 0) { views.remove(id); discard(id) } else GlassStore.forget(context, id)
        save()
    }

    fun move(id: Int, by: Int) {
        val i = cardOf(id)
        val j = i + by
        if (i < 0 || j !in placed.indices) return
        val w = placed.removeAt(i); placed.add(j, w); save()
    }

    /**
     * Dropped by drag and drop at [col], [row] of [page]: it takes that spot first (other widgets
     * and the icons make room around it).
     */
    fun drop(id: Int, page: Int, col: Int, row: Int) {
        val i = cardOf(id)
        if (i < 0) return
        val w = placed.removeAt(i)
        val at = placed.indexOfFirst { it.page >= page }.let { if (it < 0) placed.size else it }
        placed.add(at, w.copy(page = page.coerceAtLeast(0), at = row * HomeGrid.COLS + col)); save()
    }

    fun resize(id: Int, size: WidgetSize) {
        val i = cardOf(id)
        if (i < 0) return
        placed[i] = placed[i].copy(size = size); save()
    }

    /** To another home page (from the page it is shown on now). */
    fun toPage(id: Int, page: Int) {
        val i = cardOf(id)
        if (i < 0) return
        val w = placed.removeAt(i)
        // First on its new page, so it lands at the top.
        val at = placed.indexOfFirst { it.page >= page }.let { if (it < 0) placed.size else it }
        placed.add(at, w.copy(page = page.coerceAtLeast(0), at = -1)); save()
    }

    /** The widget's view, made once and kept so it is not rebuilt on every page swipe. */
    fun view(id: Int, onLongPress: () -> Unit): HostView? {
        val v = views[id] ?: run {
            val info = info(id) ?: return null
            (host.createView(context.applicationContext, id, info) as? HostView)?.also { views[id] = it }
        } ?: return null
        v.onLongPress = onLongPress
        v.dragId = id
        return v
    }

    /** Tell the widget its real size so it picks the right layout. */
    fun report(id: Int, wDp: Float, hDp: Float) {
        val v = views[id] ?: return
        runCatching {
            if (Build.VERSION.SDK_INT >= 31) v.updateAppWidgetSize(Bundle(), listOf(SizeF(wDp, hDp)))
            else @Suppress("DEPRECATION") v.updateAppWidgetSize(null, wDp.toInt(), hDp.toInt(), wDp.toInt(), hDp.toInt())
        }
    }

    private class Host(context: Context) : AppWidgetHost(context, HOST_ID) {
        override fun onCreateView(context: Context, appWidgetId: Int, appWidget: AppWidgetProviderInfo?): AppWidgetHostView = HostView(context)
    }

    companion object {
        const val HOST_ID = 0x5355
    }
}

/**
 * The widget's view, with a long press that works even over its buttons
 * (the widget itself never sees a long press, like on Pixel).
 */
class HostView(context: Context) : AppWidgetHostView(context) {
    var onLongPress: (() -> Unit)? = null
    /** After the long press, moving the finger drags the widget instead (the menu closes). */
    var dragId: Int? = null
    private var dragging = false
    private var lx = 0f
    private var ly = 0f
    private val slop = ViewConfiguration.get(context).scaledTouchSlop
    private var x0 = 0f
    private var y0 = 0f
    private var fired = false
    // Held: the widget lifts (it can be dragged at once); its menu opens only if the finger stays
    // still a while longer (owner, 29.11: menu «при долгом удержании, а не сразу»).
    private val menu = Runnable { if (!dragging) onLongPress?.invoke() }
    private val check = Runnable {
        fired = true
        com.aaideas.launcher.ui.PressGuard.at = System.currentTimeMillis()
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        dragId?.let { com.aaideas.launcher.ui.WidgetDrag.start(it) }
        postDelayed(menu, 450)
    }

    override fun onInterceptTouchEvent(ev: MotionEvent): Boolean {
        track(ev)
        return fired
    }

    /**
     * Rounded like the launcher's own widgets (owner, 29.11: other apps' widgets looked square and
     * foreign), the way Pixel Launcher does it: the whole widget is cut to the card shape, and the
     * widget's own background (the view Android 12 widgets mark as their background, or the one
     * view filling the widget) gets the same corners, so a card drawn inside is rounded too.
     */
    private val radius = 34f * context.resources.displayMetrics.density

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        super.onLayout(changed, left, top, right, bottom)
        if (outlineProvider !is RoundedMark) { outlineProvider = RoundedMark(radius); clipToOutline = true }
        val bg = findViewById<android.view.View>(android.R.id.background) ?: singleFill(this)
        if (bg != null && bg !== this && bg.outlineProvider !is RoundedMark) {
            // A card smaller than the widget keeps the same look: corners in proportion to its inset.
            val inset = minOf(bg.left, bg.top, width - bg.right, height - bg.bottom).coerceAtLeast(0)
            bg.outlineProvider = RoundedMark((radius - inset).coerceAtLeast(radius * 0.5f))
            bg.clipToOutline = true
        }
    }

    /** The one view that fills (nearly) all of [g], looking through single-child wrappers. */
    private fun singleFill(g: android.view.ViewGroup): android.view.View? {
        var v: android.view.View = g
        repeat(3) {
            val vg = v as? android.view.ViewGroup ?: return null
            if (vg.childCount != 1) return if (v === g) null else v
            v = vg.getChildAt(0)
        }
        return v.takeIf { it.width >= width * 0.8f && it.height >= height * 0.8f }
    }

    private class RoundedMark(val r: Float) : android.view.ViewOutlineProvider() {
        override fun getOutline(view: android.view.View, outline: android.graphics.Outline) {
            outline.setRoundRect(0, 0, view.width, view.height, minOf(r, minOf(view.width, view.height) / 2f))
        }
    }

    override fun onTouchEvent(ev: MotionEvent): Boolean {
        track(ev)
        // Keep the gesture even where the widget has nothing to tap, so a long press is seen.
        return true
    }

    private fun track(ev: MotionEvent) {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                fired = false; dragging = false; x0 = ev.x; y0 = ev.y; lx = ev.rawX; ly = ev.rawY
                removeCallbacks(check); removeCallbacks(menu)
                postDelayed(check, ViewConfiguration.getLongPressTimeout().toLong() - 100)
            }
            MotionEvent.ACTION_MOVE -> {
                if (fired && dragId != null) {
                    if (!dragging && (abs(ev.x - x0) > slop || abs(ev.y - y0) > slop)) { dragging = true; removeCallbacks(menu); com.aaideas.launcher.ui.WidgetDrag.onStart() }
                    if (dragging) com.aaideas.launcher.ui.WidgetDrag.move(ev.rawX - lx, ev.rawY - ly)
                    lx = ev.rawX; ly = ev.rawY
                    parent?.requestDisallowInterceptTouchEvent(true)
                } else if (abs(ev.x - x0) > slop || abs(ev.y - y0) > slop) removeCallbacks(check)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> {
                removeCallbacks(check); removeCallbacks(menu)
                if (dragging) { dragging = false; com.aaideas.launcher.ui.WidgetDrag.end() }
                else if (fired && dragId != null) com.aaideas.launcher.ui.WidgetDrag.cancel()
            }
        }
    }
}
