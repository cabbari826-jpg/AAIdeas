@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.aaideas.launcher.ui

import androidx.compose.foundation.clickable
import com.aaideas.launcher.R
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.input.pointer.PointerEventPass
import kotlin.math.abs
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.key
import androidx.compose.ui.draw.clip
import com.aaideas.launcher.data.GlassKind
import com.aaideas.launcher.data.HomeGrid
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.statusBarsIgnoringVisibility
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.zIndex
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Rect
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.data.AppEntry
import com.aaideas.launcher.data.GlassIcon
import com.aaideas.launcher.data.HomeLayout
import com.aaideas.launcher.data.WeatherNow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

const val COLUMNS = 4
const val ROWS_PER_PAGE = 5
val SIDE = 22.dp

private val ru: Locale get() = Locale.getDefault()

/** Everything the home screen shows and reports back. */
class HomeUi(
    val layout: HomeLayout,
    val icons: Map<String, GlassIcon>,
    val colors: Map<String, Int>,
    val iconSize: Dp,
    val labels: Boolean,
    val now: Long,
    val weather: WeatherNow?,
    val weatherNeedsPermission: Boolean,
    val weatherNote: String?,
    val showMakeDefault: Boolean,
    val onOpen: (AppEntry, Rect) -> Unit,
    val onMenu: (AppEntry, Rect) -> Unit,
    val onSearch: () -> Unit,
    val onSettings: () -> Unit,
    val onClock: () -> Unit,
    val onCalendar: () -> Unit,
    val onWeather: () -> Unit,
    val onMakeDefault: () -> Unit,
    val onDismissMakeDefault: () -> Unit,
    /** Swipe down anywhere on the home screen: notification shade. Swipe up: search. */
    val onSwipeDown: () -> Unit = {},
    val onSwipeUp: () -> Unit = {},
    /** The home pages with widgets among the icons; null = icons only (tests). */
    val pages: List<List<HomeGrid.Item>>? = null,
    /** Draws one widget (a stack member) other than weather and date. */
    val widget: @Composable (Int, Modifier) -> Unit = { _, _ -> },
    /** Long press on an empty spot of a page. */
    val onEmptyLongPress: (Int) -> Unit = { onSettings() },
    /** Long press on the clock: its editor. */
    val onClockLongPress: () -> Unit = {},
    /** The clock dragged to another row of the first page. */
    val onClockDrop: (Int) -> Unit = {},
    /** A widget dropped by drag and drop at a column and row of the page it is on. */
    val onWidgetDrop: (Int, Int, Int, Int) -> Unit = { _, _, _, _ -> },
    /** An icon dropped by drag and drop on a page, column and row. */
    val onAppDrop: (AppEntry, Int, Int, Int) -> Unit = { _, _, _, _ -> },
    /** The search bar above the dock; off, search opens with a swipe up only. */
    val searchBar: Boolean = true,
)

/** Page 0 is the main home screen (clock on top), then more pages; widgets sit among the icons. */
const val HOME_PAGE = 0

@Composable
fun HomeScreen(ui: HomeUi, pager: PagerState, modifier: Modifier = Modifier) {
    val pages = ui.pages ?: remember(ui.layout) { HomeGrid.pack(ui.layout.favourites + ui.layout.rest, emptyList()) }
    // The status bar's room is kept even while it is hidden for the island, so nothing jumps.
    val dragging = WidgetDrag.id != null
    // Carried to another page: hold the widget or icon at the screen's edge and the page turns
    // (owner, 29.11: «нельзя переместить виджет из одного экрана на другой»), like Pixel and iOS.
    val edge = with(androidx.compose.ui.platform.LocalDensity.current) { 28.dp.toPx() }
    androidx.compose.runtime.LaunchedEffect(WidgetDrag.id) {
        if (WidgetDrag.id == null || WidgetDrag.id == CLOCK_DRAG) return@LaunchedEffect
        WidgetDrag.origin = pager.currentPage
        WidgetDrag.shift = 0
        var held = 0 // steps of 40 ms at the edge
        while (WidgetDrag.id != null) {
            val x = WidgetDrag.fingerX
            val dir = when {
                x < edge && pager.currentPage > 0 -> -1
                x > WidgetDrag.width - edge && WidgetDrag.width > 0f && pager.currentPage < pages.size - 1 -> 1
                else -> 0
            }
            held = if (dir == 0) 0 else held + 1
            // A short hold at the edge, so passing by it does not turn the page; held on, the
            // next page turns after a longer pause.
            if (held > 9) {
                pager.animateScrollToPage(pager.currentPage + dir)
                WidgetDrag.shift = pager.currentPage - WidgetDrag.origin
                held = -10
            }
            kotlinx.coroutines.delay(40)
        }
    }
    Column(
        modifier.fillMaxSize().windowInsetsPadding(androidx.compose.foundation.layout.WindowInsets.statusBarsIgnoringVisibility).navigationBarsPadding()
            .onSizeChangedPx { WidgetDrag.width = it }
            .pointerInput(Unit) {
                // Only watches the finger (nothing is consumed): where it is while something is carried.
                awaitPointerEventScope { while (true) { awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull()?.let { WidgetDrag.fingerX = it.position.x } } }
            },
    ) {
        HorizontalPager(
            state = pager,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            // While carrying, the page it came from stays alive: it still draws the carried item.
            beyondViewportPageCount = if (dragging) pages.size else 1,
        ) { page ->
            Box(
                Modifier.fillMaxSize()
                    .zIndex(if (dragging && page == WidgetDrag.origin) 1f else 0f)
                    .pointerInput(page) { detectTapGestures(onLongPress = { if (!PressGuard.recent) ui.onEmptyLongPress(page) }) }
                    .pointerInput(Unit) { detectVerticalSwipe(ui.onSwipeDown, ui.onSwipeUp) },
            ) {
                GridPage(pages.getOrNull(page).orEmpty(), ui, page)
                if (page == HOME_PAGE && ui.showMakeDefault) Box(Modifier.align(Alignment.BottomCenter).padding(horizontal = SIDE).padding(bottom = 6.dp)) { MakeDefaultCard(ui) }
            }
        }
        PageDots(count = pages.size, current = pager.currentPage)
        if (ui.searchBar) SearchPill(onClick = ui.onSearch, modifier = Modifier.padding(horizontal = SIDE).padding(top = 14.dp, bottom = 16.dp))
        else Spacer(Modifier.height(14.dp))
        Dock(ui, Modifier.padding(horizontal = SIDE).padding(bottom = 18.dp))
    }
}

/**
 * One home page: 4 columns × 5 rows. Widgets are the big glass cards: they reach the page edges
 * (like the search bar and the dock), with 14 dp between neighbours, and are 160 dp tall for two
 * rows. Rows that hold widgets take the widget's height; rows of icons keep the usual spacing.
 */
@Composable
private fun GridPage(items: List<HomeGrid.Item>, ui: HomeUi, page: Int) {
    BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = SIDE).padding(top = 26.dp, bottom = 8.dp)) {
        val gap = 14.dp
        val cellW = maxWidth / HomeGrid.COLS
        // A widget row is a square cell, so a 2×2 widget is square (owner, 29.11: taller rows made
        // widgets longer than wide); icons beside it sit tight to its top, room for icon and label.
        val widgetRow = maxOf((WIDGET_H + gap) / 2, cellW)
        val clockRow = CLOCK_H / 2
        val kind = IntArray(HomeGrid.ROWS) // 0 icons, 1 widget, 2 clock
        for (it in items) for (r in it.row until it.row + it.h) {
            if (it is HomeGrid.Clock) kind[r] = 2 else if (it is HomeGrid.Widget) kind[r] = maxOf(kind[r], 1)
        }
        val fixed = (0 until HomeGrid.ROWS).sumOf { r -> when (kind[r]) { 1 -> widgetRow.value.toDouble(); 2 -> clockRow.value.toDouble(); else -> 0.0 } }.dp
        val iconRows = kind.count { it == 0 }
        val iconRow = if (iconRows == 0) 0.dp else minOf(maxHeight / HomeGrid.ROWS, (maxHeight - fixed) / iconRows)
        val heights = kind.map { when (it) { 1 -> widgetRow; 2 -> clockRow; else -> iconRow } }
        fun top(r: Int) = heights.take(r).fold(0.dp) { acc, h -> acc + h }
        fun span(r: Int, h: Int) = heights.subList(r, r + h).fold(0.dp) { acc, x -> acc + x }
        // This page's rows, for an item carried here from another page.
        with(androidx.compose.ui.platform.LocalDensity.current) { WidgetDrag.rows[page] = (0 until HomeGrid.ROWS).map { r -> top(r).toPx() to heights[r].toPx() } }
        for (it in items) {
            when (it) {
                is HomeGrid.App -> {
                    // Icons right under a widget keep the same 28 dp as under the weather cards before.
                    val pad = if (it.row > 0 && kind[it.row] == 0 && kind[it.row - 1] == 1) gap else 0.dp
                    val app = it.app
                    // Hold an icon, then drag it to any cell; it lands where it is let go (owner, 29.11).
                    val dragged = WidgetDrag.id == APP_DRAG && AppDrag.key == app.key
                    if (dragged) {
                        val a = it
                        val density = androidx.compose.ui.platform.LocalDensity.current
                        WidgetDrag.onDrop = { _, o ->
                            with(density) {
                                val col = kotlin.math.round((cellW * a.col).toPx() / cellW.toPx() + o.x / cellW.toPx()).toInt().coerceIn(0, HomeGrid.COLS - 1)
                                val y = (top(a.row) + heights[a.row] / 2).toPx() + o.y
                                val to = page + WidgetDrag.shift
                                val rows = WidgetDrag.rows[to] ?: (0 until HomeGrid.ROWS).map { r -> top(r).toPx() to heights[r].toPx() }
                                var row = 0
                                var best = Float.MAX_VALUE
                                for (r in rows.indices) { val d = kotlin.math.abs(rows[r].first + rows[r].second / 2 - y); if (d < best) { best = d; row = r } }
                                ui.onAppDrop(app, to, col, row)
                            }
                        }
                    }
                    Box(
                        Modifier.offset(x = cellW * it.col, y = top(it.row) + pad).size(cellW, heights[it.row])
                            .then(if (dragged) Modifier.zIndex(10f).graphicsLayer { translationX = WidgetDrag.offset.x + WidgetDrag.shift * WidgetDrag.width; translationY = WidgetDrag.offset.y; scaleX = 1.1f; scaleY = 1.1f } else Modifier),
                        contentAlignment = Alignment.TopCenter,
                    ) {
                        AppCell(app, ui.icons[app.key], ui.colors[app.key], ui.iconSize, ui.labels, { r -> ui.onOpen(app, r) }, { r -> ui.onMenu(app, r) }, onLift = { AppDrag.key = app.key })
                    }
                }
                is HomeGrid.Clock -> {
                    // The clock moves like a widget: hold, then drag it to another row.
                    val dragged = WidgetDrag.id == CLOCK_DRAG
                    if (dragged) {
                        val c = it
                        val density = androidx.compose.ui.platform.LocalDensity.current
                        WidgetDrag.onDrop = { _, o ->
                            with(density) {
                                val y = top(c.row).toPx() + o.y
                                var row = 0
                                var best = Float.MAX_VALUE
                                for (r in 0..HomeGrid.ROWS - c.h) { val d = kotlin.math.abs(top(r).toPx() - y); if (d < best) { best = d; row = r } }
                                ui.onClockDrop(row)
                            }
                        }
                    }
                    Box(
                        Modifier.offset(y = top(it.row)).size(maxWidth, span(it.row, it.h))
                            .then(if (dragged) Modifier.zIndex(10f).graphicsLayer { translationY = WidgetDrag.offset.y; scaleX = 1.04f; scaleY = 1.04f } else Modifier),
                        contentAlignment = Alignment.TopCenter,
                    ) { Clock(ui) }
                }
                is HomeGrid.Widget -> {
                    val left = cellW * it.col + if (it.col > 0) gap / 2 else 0.dp
                    val right = cellW * (it.col + it.w) - if (it.col + it.w < HomeGrid.COLS) gap / 2 else 0.dp
                    val members = it.widget.members
                    val dragged = WidgetDrag.id?.let { d -> d in members } == true
                    if (dragged) {
                        // Where it lands: the grid cell nearest the card's top-left corner.
                        val w = it
                        val density = androidx.compose.ui.platform.LocalDensity.current
                        WidgetDrag.onDrop = { id, o ->
                            with(density) {
                                val x = (cellW * w.col).toPx() + o.x
                                val y = top(w.row).toPx() + o.y
                                // Any cell of the grid (owner, 29.11: «чтобы внутри сетки был», where I leave it).
                                val col = kotlin.math.round(x / cellW.toPx()).toInt().coerceIn(0, HomeGrid.COLS - w.w)
                                val to = page + WidgetDrag.shift
                                val rows = WidgetDrag.rows[to] ?: (0 until HomeGrid.ROWS).map { r -> top(r).toPx() to heights[r].toPx() }
                                var row = 0
                                var best = Float.MAX_VALUE
                                for (r in 0..HomeGrid.ROWS - w.h) { val d = kotlin.math.abs(rows[r].first - y); if (d < best) { best = d; row = r } }
                                ui.onWidgetDrop(id, to, col, row)
                            }
                        }
                    }
                    val mod = Modifier.offset(x = left, y = top(it.row)).size(right - left, span(it.row, it.h) - gap)
                        .then(if (dragged) Modifier.zIndex(10f).graphicsLayer { translationX = WidgetDrag.offset.x + WidgetDrag.shift * WidgetDrag.width; translationY = WidgetDrag.offset.y; scaleX = 1.04f; scaleY = 1.04f; shape = WidgetShape; shadowElevation = 24f } else Modifier)
                    if (members.size == 1) Member(members[0], ui, mod.clip(WidgetShape))
                    else key(members) { WidgetStack(members, mod) { id, m -> Member(id, ui, m) } }
                }
            }
        }
    }
}

/** The id the clock is dragged by (no widget has it). */
const val CLOCK_DRAG = Int.MIN_VALUE + 7
/** The id an icon is dragged by; [AppDrag.key] says which. */
const val APP_DRAG = Int.MIN_VALUE + 9
object AppDrag { var key: String? = null }

/** A two-row widget is as tall as the weather card always was. */
private val WIDGET_H = 160.dp
/** The clock with its date, and the space under it. */
private val CLOCK_H = 160.dp

/** One widget: weather and date are drawn here (they use the home screen's data), the rest by [HomeUi.widget]. */
@Composable
private fun Member(id: Int, ui: HomeUi, modifier: Modifier) {
    val date = Date(ui.now)
    when (GlassKind.of(id)) {
        GlassKind.WEATHER -> {
            val w = ui.weather
            InfoCard(
                top = w?.city?.ifEmpty { stringResource(R.string.weather) } ?: stringResource(R.string.weather),
                big = w?.let { "${it.temp}°" } ?: "—",
                bottom = when {
                    w != null -> "${w.text} · ${w.max}°/${w.min}°"
                    ui.weatherNeedsPermission -> stringResource(R.string.weather_tap)
                    else -> ui.weatherNote ?: stringResource(R.string.loading)
                },
                onClick = ui.onWeather,
                modifier = modifier.longPress(dragId = id) { WidgetLongPress.fire(id) },
            )
        }
        GlassKind.DATE -> InfoCard(
            top = SimpleDateFormat("EEEE", ru).format(date).uppercase(ru),
            big = SimpleDateFormat("d", ru).format(date),
            bottom = capital(SimpleDateFormat("LLLL yyyy", ru).format(date)),
            onClick = ui.onCalendar,
            modifier = modifier.longPress(dragId = id) { WidgetLongPress.fire(id) },
        )
        else -> ui.widget(id, modifier)
    }
}

/** Long press on the weather or date widget opens the same widget menu as the others. */
object WidgetLongPress {
    var handler: (Int) -> Unit = {}
    fun fire(id: Int) = handler(id)
}

/**
 * Drag and drop of a widget: hold it, then move the finger (the menu that opened goes away).
 * The page that shows it follows the finger and, on release, puts it in the nearest free spot.
 */
object WidgetDrag {
    var id by androidx.compose.runtime.mutableStateOf<Int?>(null); private set
    var offset by androidx.compose.runtime.mutableStateOf(androidx.compose.ui.geometry.Offset.Zero); private set
    /** Called once the drag starts (the activity closes the long-press menu). */
    var onStart: () -> Unit = {}
    /** Set by the page that shows the dragged widget: where to put it for a given finger offset. */
    var onDrop: ((Int, androidx.compose.ui.geometry.Offset) -> Unit)? = null
    /** Where the finger is across the screen, and the screen's width (px). */
    var fingerX = 0f
    var width = 0f
    /** The page the carried item came from, and how many pages it has been carried since. */
    var origin = -1
    var shift by androidx.compose.runtime.mutableIntStateOf(0)
    /** Each page's rows (top, height in px), so an item lands on the row it is let go at. */
    val rows = HashMap<Int, List<Pair<Float, Float>>>()
    fun start(member: Int) { id = member; offset = androidx.compose.ui.geometry.Offset.Zero; shift = 0 }
    fun move(dx: Float, dy: Float) { if (id != null) offset += androidx.compose.ui.geometry.Offset(dx, dy) }
    fun end() { val m = id ?: return; onDrop?.invoke(m, offset); id = null; offset = androidx.compose.ui.geometry.Offset.Zero; shift = 0 }
    /** Put back without moving (held, then let go). */
    fun cancel() { id = null; offset = androidx.compose.ui.geometry.Offset.Zero; shift = 0 }
}

/**
 * Swipe down / up on a page. Decides only once the finger has clearly moved, and only for a
 * mostly vertical move; anything sideways is left alone so the pages always turn.
 */
private suspend fun androidx.compose.ui.input.pointer.PointerInputScope.detectVerticalSwipe(onDown: () -> Unit, onUp: () -> Unit) {
    val decide = viewConfiguration.touchSlop * 2
    val fire = 48.dp.toPx()
    awaitEachGesture {
        val first = awaitFirstDown(requireUnconsumed = false)
        var dx = 0f; var dy = 0f
        var vertical = false
        while (true) {
            val ev = awaitPointerEvent(PointerEventPass.Main)
            val ch = ev.changes.firstOrNull { it.id == first.id } ?: break
            if (!ch.pressed) break
            val d = ch.positionChange()
            dx += d.x; dy += d.y
            if (!vertical && ch.isConsumed) return@awaitEachGesture // a widget (stack, list) took it
            if (!vertical) {
                if (abs(dx) > decide && abs(dx) >= abs(dy)) return@awaitEachGesture // sideways: pages
                if (abs(dy) > decide && abs(dy) > abs(dx) * 1.7f) vertical = true
            }
            if (vertical) { ch.consume(); continue }
            // Same event after the pager has seen it: if the pager started turning, step aside.
            val late = awaitPointerEvent(PointerEventPass.Final).changes.firstOrNull { it.id == first.id }
            if (late == null || late.isConsumed) return@awaitEachGesture
        }
        if (vertical) { if (dy > fire) onDown() else if (dy < -fire) onUp() }
    }
}

@Composable
private fun Clock(ui: HomeUi) {
    Box(
        Modifier.fillMaxSize().padding(horizontal = SIDE)
            .longPress(dragId = CLOCK_DRAG) { ui.onClockLongPress() }
            .pointerInput(Unit) { detectTapGestures(onTap = { ui.onClock() }) },
        contentAlignment = Alignment.TopCenter,
    ) { DepthClock { HomeClock(ui.now, Modifier.fillMaxSize()) } }
}

@Composable
private fun InfoCard(top: String, big: String, bottom: String, onClick: () -> Unit, modifier: Modifier) {
    val ink = LocalInk.current
    Column(
        modifier
            .glass(WidgetShape)
            .clickable(MutableInteractionSource(), null, onClick = onClick)
            .padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(top, color = ink.text, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, letterSpacing = 0.3.sp)
        Text(big, color = ink.text, fontSize = 50.sp, fontWeight = FontWeight.Light)
        Spacer(Modifier.height(8.dp))
        Text(bottom, color = ink.text, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun PageDots(count: Int, current: Int) {
    val ink = LocalInk.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
        repeat(count) { i ->
            Box(
                Modifier.padding(horizontal = 4.dp).size(8.dp).clip(CircleShape)
                    .background(ink.text.copy(alpha = if (i == current) 0.9f else 0.3f)),
            )
        }
    }
}

@Composable
fun SearchPill(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val ink = LocalInk.current
    Row(
        modifier.fillMaxWidth().height(52.dp)
            .glass(RoundedCornerShape(26.dp))
            .clickable(MutableInteractionSource(), null, onClick = onClick)
            .padding(horizontal = 20.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        GlyphIcon(Glyphs.Search, ink.text, 22.dp)
        Text(stringResource(R.string.search), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun Dock(ui: HomeUi, modifier: Modifier) {
    Box(
        modifier.fillMaxWidth().height(ui.iconSize + 28.dp).glass(RoundedCornerShape(34.dp)),
        contentAlignment = Alignment.Center,
    ) {
        Row(Modifier.fillMaxWidth()) {
            for (i in 0 until COLUMNS) {
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    ui.layout.dock.getOrNull(i)?.let { app ->
                        AppCell(app, ui.icons[app.key], ui.colors[app.key], ui.iconSize, false, { ui.onOpen(app, it) }, { ui.onMenu(app, it) })
                    }
                }
            }
        }
    }
}

@Composable
private fun MakeDefaultCard(ui: HomeUi) {
    val ink = LocalInk.current
    Column(
        Modifier.fillMaxWidth().glass(RoundedCornerShape(28.dp), extraWhite = 0.18f).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(stringResource(R.string.default_title), color = ink.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        Text(stringResource(R.string.default_text), color = ink.text, fontSize = 14.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GlassButton(stringResource(R.string.not_now), ui.onDismissMakeDefault, Modifier.weight(1f))
            GlassButton(stringResource(R.string.do_it), ui.onMakeDefault, Modifier.weight(1f), strong = true)
        }
    }
}

fun capital(s: String) = s.replaceFirstChar { it.titlecase(ru) }

private fun Modifier.onSizeChangedPx(onWidth: (Float) -> Unit) = onSizeChanged { onWidth(it.width.toFloat()) }
