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
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
)

/** Page 0 is the main home screen (clock on top), then more pages; widgets sit among the icons. */
const val HOME_PAGE = 0

@Composable
fun HomeScreen(ui: HomeUi, pager: PagerState, modifier: Modifier = Modifier) {
    val pages = ui.pages ?: remember(ui.layout) { HomeGrid.pack(ui.layout.favourites + ui.layout.rest, emptyList()) }
    Column(modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        HorizontalPager(
            state = pager,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            beyondViewportPageCount = 1,
        ) { page ->
            Box(
                Modifier.fillMaxSize()
                    .pointerInput(page) { detectTapGestures(onLongPress = { if (!PressGuard.recent) ui.onEmptyLongPress(page) }) }
                    .pointerInput(Unit) { detectVerticalSwipe(ui.onSwipeDown, ui.onSwipeUp) },
            ) {
                GridPage(pages.getOrNull(page).orEmpty(), ui)
                if (page == HOME_PAGE && ui.showMakeDefault) Box(Modifier.align(Alignment.BottomCenter).padding(horizontal = SIDE).padding(bottom = 6.dp)) { MakeDefaultCard(ui) }
            }
        }
        PageDots(count = pages.size, current = pager.currentPage)
        SearchPill(onClick = ui.onSearch, modifier = Modifier.padding(horizontal = SIDE).padding(top = 14.dp, bottom = 16.dp))
        Dock(ui, Modifier.padding(horizontal = SIDE).padding(bottom = 18.dp))
    }
}

/**
 * One home page: a 4 × 5 grid. Icons sit at the top of their cell; a widget's edges line up with
 * the icons' edges (left, right and top), and its bottom with the bottom of the icon labels.
 */
@Composable
private fun GridPage(items: List<HomeGrid.Item>, ui: HomeUi) {
    BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = SIDE).padding(top = 26.dp, bottom = 8.dp)) {
        val cellW = maxWidth / HomeGrid.COLS
        val cellH = maxHeight / HomeGrid.ROWS
        val inset = ((cellW - ui.iconSize) / 2).coerceAtLeast(4.dp)
        val iconBlock = ui.iconSize + if (ui.labels) 24.dp else 0.dp
        for (it in items) {
            val place = Modifier.offset(x = cellW * it.col, y = cellH * it.row).size(cellW * it.w, cellH * it.h)
            when (it) {
                is HomeGrid.App -> Box(place, contentAlignment = Alignment.TopCenter) {
                    val app = it.app
                    AppCell(app, ui.icons[app.key], ui.colors[app.key], ui.iconSize, ui.labels, { r -> ui.onOpen(app, r) }, { r -> ui.onMenu(app, r) })
                }
                is HomeGrid.Clock -> Box(place, contentAlignment = Alignment.Center) { Clock(ui) }
                is HomeGrid.Widget -> Box(place) {
                    val mod = Modifier.padding(horizontal = inset).fillMaxWidth().height(cellH * (it.h - 1) + iconBlock)
                    val members = it.widget.members
                    if (members.size == 1) Member(members[0], ui, mod.clip(WidgetShape))
                    else key(members) { WidgetStack(members, mod) { id, m -> Member(id, ui, m) } }
                }
            }
        }
    }
}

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
                modifier = modifier.longPress { WidgetLongPress.fire(id) },
            )
        }
        GlassKind.DATE -> InfoCard(
            top = SimpleDateFormat("EEEE", ru).format(date).uppercase(ru),
            big = SimpleDateFormat("d", ru).format(date),
            bottom = capital(SimpleDateFormat("LLLL yyyy", ru).format(date)),
            onClick = ui.onCalendar,
            modifier = modifier.longPress { WidgetLongPress.fire(id) },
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
    val ink = LocalInk.current
    val date = Date(ui.now)
    Column(
        Modifier.clickable(MutableInteractionSource(), null, onClick = ui.onClock),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(SimpleDateFormat("H:mm", ru).format(date), style = TextStyle(color = ink.text, fontSize = 84.sp, fontWeight = FontWeight.Light, shadow = Shadow(ink.shadow, blurRadius = 6f)))
        Text(capital(SimpleDateFormat("EEEE, d MMMM", ru).format(date)), style = TextStyle(color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, shadow = Shadow(ink.shadow, blurRadius = 4f)))
    }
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
