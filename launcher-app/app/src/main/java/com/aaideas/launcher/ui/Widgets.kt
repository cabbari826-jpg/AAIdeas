package com.aaideas.launcher.ui

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.draw.drawBehind
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.key
import com.aaideas.launcher.R
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.data.PlacedWidget
import com.aaideas.launcher.data.WidgetChoice
import com.aaideas.launcher.data.startSize
import com.aaideas.launcher.data.WidgetSize

val WidgetShape = RoundedCornerShape(34.dp)

/**
 * Several widgets in one card, flipped with a swipe up or down (like Pixel's stack). The swipe
 * belongs to the stack while the finger is on it: the page scrolls only past its first or last
 * widget, and swipes sideways still turn the home pages. Dots on the right show which one is up.
 */
@Composable
fun WidgetStack(members: List<Int>, modifier: Modifier, widget: @Composable (Int, Modifier) -> Unit) {
    val ink = LocalInk.current
    val state = rememberPagerState { members.size }
    Box(modifier.clip(WidgetShape)) {
        VerticalPager(state, Modifier.fillMaxSize(), key = { members[it] }, beyondViewportPageCount = 1) { i ->
            widget(members[i], Modifier.fillMaxSize().clip(WidgetShape))
        }
        // The dots show only while flipping and a moment after, then fade (as on iPhone): left
        // standing they sat on the widget's own content (owner, 29.11: dots over the calendar).
        var dots by remember { mutableStateOf(true) }
        LaunchedEffect(state.currentPage, state.isScrollInProgress) {
            dots = true
            if (!state.isScrollInProgress) { kotlinx.coroutines.delay(1500); dots = false }
        }
        val alpha by androidx.compose.animation.core.animateFloatAsState(if (dots) 1f else 0f, androidx.compose.animation.core.tween(300), label = "dots")
        Column(
            Modifier.align(Alignment.CenterEnd).padding(end = 6.dp).graphicsLayer { this.alpha = alpha },
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            for (i in members.indices) {
                val on = i == state.currentPage
                Box(Modifier.size(6.dp).clip(CircleShape).background(ink.text.copy(alpha = if (on) 0.9f else 0.3f)))
            }
        }
    }
}


/** Long press on a widget: size, place, stack, remove. Same panel style as the app menu. */
@Composable
fun WidgetMenuOverlay(
    size: WidgetSize,
    onSize: (WidgetSize) -> Unit,
    canEarlier: Boolean,
    canLater: Boolean,
    canPrevPage: Boolean,
    onEarlier: () -> Unit,
    onLater: () -> Unit,
    onPrevPage: () -> Unit,
    onNextPage: () -> Unit,
    onRemove: () -> Unit,
    onDismiss: () -> Unit,
    onStack: (() -> Unit)? = null,
    onUnstack: (() -> Unit)? = null,
    /** The widget's own choices (calendar view, player progress), shown under the sizes. */
    options: (@Composable () -> Unit)? = null,
    /** The sizes this widget allows (other apps' widgets set their own limits). */
    sizes: List<WidgetSize> = WidgetSize.entries,
) {
    val ink = LocalInk.current
    Veil(onDismiss)
    Box(Modifier.fillMaxSize().padding(horizontal = SIDE * 2), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(28.dp), extraWhite = 0.3f).padding(vertical = 6.dp)) {
            // Size: three equal buttons.
            Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (z in sizes) {
                    val on = z == size
                    Box(
                        Modifier.weight(1f).height(44.dp)
                            .glass(RoundedCornerShape(22.dp), extraWhite = if (on) 0.45f else 0.1f)
                            .clickable(MutableInteractionSource(), null) { onSize(z) },
                        contentAlignment = Alignment.Center,
                    ) { Text(z.label, color = ink.text, fontSize = 15.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium) }
                }
            }
            Sep()
            if (options != null) { options(); Sep() }
            if (canEarlier) { MenuRow(Glyphs.Up, stringResource(R.string.widget_up), ink.text, onEarlier); Sep() }
            if (canLater) { MenuRow(Glyphs.Down, stringResource(R.string.widget_down), ink.text, onLater); Sep() }
            if (canPrevPage) { MenuRow(Glyphs.Left, stringResource(R.string.widget_prev_page), ink.text, onPrevPage); Sep() }
            MenuRow(Glyphs.Right, stringResource(R.string.widget_next_page), ink.text, onNextPage)
            Sep()
            if (onStack != null) { MenuRow(Glyphs.Stack, stringResource(R.string.stack_merge), ink.text, onStack); Sep() }
            if (onUnstack != null) { MenuRow(Glyphs.Unstack, stringResource(R.string.stack_split), ink.text, onUnstack); Sep() }
            MenuRow(Glyphs.Trash, stringResource(R.string.widget_remove), Color(0xFFB42318), onRemove)
        }
    }
}

/**
 * Long press on the clock: the same menu as a widget's (owner, 29.11: «часы нельзя редактировать
 * как на Android»): three sizes, move up or down (or drag it while holding), and its style.
 */
@Composable
fun ClockMenuOverlay(
    scale: Int,
    onScale: (Int) -> Unit,
    canEarlier: Boolean,
    canLater: Boolean,
    onEarlier: () -> Unit,
    onLater: () -> Unit,
    onStyle: () -> Unit,
    onDismiss: () -> Unit,
) {
    val ink = LocalInk.current
    Veil(onDismiss)
    Box(Modifier.fillMaxSize().padding(horizontal = SIDE * 2), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(28.dp), extraWhite = 0.3f).padding(vertical = 6.dp)) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for ((v, label) in listOf(85 to stringResource(R.string.clock_small), 100 to stringResource(R.string.clock_normal), 125 to stringResource(R.string.clock_big))) {
                    val on = when (v) { 85 -> scale < 93; 100 -> scale in 93..112; else -> scale > 112 }
                    Box(
                        Modifier.weight(1f).height(44.dp)
                            .glass(RoundedCornerShape(22.dp), extraWhite = if (on) 0.45f else 0.1f)
                            .clickable(MutableInteractionSource(), null) { onScale(v) },
                        contentAlignment = Alignment.Center,
                    ) { Text(label, color = ink.text, fontSize = 15.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, maxLines = 1) }
                }
            }
            Sep()
            MenuRow(Glyphs.Palette, stringResource(R.string.clock_style), ink.text, onStyle)
            if (canEarlier) { Sep(); MenuRow(Glyphs.Up, stringResource(R.string.widget_up), ink.text, onEarlier) }
            if (canLater) { Sep(); MenuRow(Glyphs.Down, stringResource(R.string.widget_down), ink.text, onLater) }
        }
    }
}

/** Long press on an empty spot of a home page. */
@Composable
fun HomeMenuOverlay(onAddWidget: () -> Unit, onSettings: () -> Unit, onDismiss: () -> Unit, onStyle: () -> Unit = {}) {
    val ink = LocalInk.current
    Veil(onDismiss)
    Box(Modifier.fillMaxSize().padding(horizontal = SIDE * 2), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(28.dp), extraWhite = 0.3f).padding(vertical = 6.dp)) {
            MenuRow(Glyphs.Widgets, stringResource(R.string.widget_add), ink.text, onAddWidget)
            Sep()
            MenuRow(Glyphs.Palette, stringResource(R.string.style), ink.text, onStyle)
            Sep()
            MenuRow(Glyphs.Settings, stringResource(R.string.settings), ink.text, onSettings)
        }
    }
}

/** The player's source button: apps it can play from, the current one marked. */
@Composable
fun MediaSourcesOverlay(
    apps: List<com.aaideas.launcher.data.AppEntry>,
    icons: Map<String, com.aaideas.launcher.data.GlassIcon>,
    colors: Map<String, Int>,
    current: String?,
    onPick: (com.aaideas.launcher.data.AppEntry) -> Unit,
    onDismiss: () -> Unit,
) {
    val ink = LocalInk.current
    Veil(onDismiss)
    Box(Modifier.fillMaxSize().padding(horizontal = SIDE * 2), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(28.dp), extraWhite = 0.3f).padding(vertical = 10.dp)) {
            Text(
                stringResource(R.string.gw_sources).uppercase(), color = ink.text.copy(alpha = 0.7f), fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold, letterSpacing = 0.6.sp, modifier = Modifier.padding(start = 20.dp, top = 4.dp, bottom = 6.dp),
            )
            for ((i, app) in apps.withIndex()) {
                if (i > 0) Sep()
                Row(
                    Modifier.fillMaxWidth().clickable { onPick(app) }.padding(horizontal = 18.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    GlassAppIcon(icons[app.key], app.label, 36.dp, colors[app.key], pkg = app.packageName)
                    Text(app.label, color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                    if (app.packageName == current) GlyphIcon(Glyphs.Check, ink.text, 20.dp)
                }
            }
        }
    }
}
