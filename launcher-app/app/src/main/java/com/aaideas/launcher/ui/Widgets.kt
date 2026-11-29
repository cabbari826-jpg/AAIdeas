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

/** Full-screen list of every widget the installed apps offer, grouped by app. */
@Composable
fun WidgetPickerOverlay(choices: List<WidgetChoice>?, onPick: (WidgetChoice) -> Unit, onBack: () -> Unit) {
    // A solid page, not glass over the home screen (owner, 29.11: «всё прозрачное, непонятно,
    // что выйдет»): each widget is shown on a piece of the blurred wallpaper, as it will sit at home.
    val dark = LocalInk.current.text.luminance() > 0.5f
    Box(Modifier.fillMaxSize().background(if (dark) PickerDark else PickerLight).clickable(MutableInteractionSource(), null) { }) {
        WidgetPickerPage(choices, onPick, onBack)
    }
}

private val PickerDark = Color(0xFF14171C)
private val PickerLight = Color(0xFFEEF1F4)

/** A rounded piece of the home screen's blurred wallpaper, exactly what lies behind this spot at home. */
@Composable
private fun WallTile(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val b = LocalBackdrop.current
    var at by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
    Box(
        modifier.clip(RoundedCornerShape(24.dp))
            .onGloballyPositioned { at = it.positionInWindow() }
            .drawBehind {
                val img = b.blurred
                if (img != null && b.window.width > 0) {
                    val k = b.window.width / img.width.toFloat()
                    drawImage(img, dstOffset = androidx.compose.ui.unit.IntOffset((-at.x).toInt(), (-at.y).toInt()),
                        dstSize = androidx.compose.ui.unit.IntSize(b.window.width, (img.height * k).toInt()))
                } else drawRect(Color(0xFF5A6B7D))
            },
        contentAlignment = Alignment.Center,
        content = content,
    )
}

@Composable
private fun WidgetPickerPage(choices: List<WidgetChoice>?, onPick: (WidgetChoice) -> Unit, onBack: () -> Unit) {
    val ink = LocalInk.current
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(horizontal = SIDE)) {
        Box(Modifier.fillMaxWidth().padding(top = 10.dp, bottom = 14.dp).height(48.dp), contentAlignment = Alignment.Center) {
            Box(
                Modifier.align(Alignment.CenterStart).size(46.dp).glass(CircleShape, extraWhite = 0.12f)
                    .clickable(MutableInteractionSource(), null, onClick = onBack),
                contentAlignment = Alignment.Center,
            ) { GlyphIcon(Glyphs.Back, ink.text, 22.dp) }
            Text(stringResource(R.string.widgets_title), color = ink.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
        }
        when {
            choices == null -> Center(stringResource(R.string.loading))
            choices.isEmpty() -> Center(stringResource(R.string.widgets_none))
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(14.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 24.dp)) {
                val groups = choices.groupBy { it.appLabel }.toList()
                for ((app, list) in groups) {
                    item(key = "h:$app") {
                        Text(
                            app.uppercase(), color = ink.text.copy(alpha = 0.7f), fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
                            letterSpacing = 0.6.sp, modifier = Modifier.padding(start = 18.dp, top = 6.dp),
                        )
                    }
                    items(list, key = { "w:$app:${it.label}:${it.info?.provider?.className}" }) { c -> ChoiceCard(c, onPick) }
                }
            }
        }
    }
}

@Composable
private fun Center(text: String) {
    Box(Modifier.fillMaxWidth().padding(top = 60.dp), contentAlignment = Alignment.Center) {
        Text(text, color = LocalInk.current.text, fontSize = 16.sp, textAlign = TextAlign.Center)
    }
}

@Composable
private fun ChoiceCard(c: WidgetChoice, onPick: (WidgetChoice) -> Unit) {
    val ink = LocalInk.current
    val dark = ink.text.luminance() > 0.5f
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(30.dp)).background(if (dark) Color(0xFF22262D) else Color.White)
            .clickable(MutableInteractionSource(), null) { onPick(c) }
            .padding(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        WallTile(Modifier.fillMaxWidth().padding(0.dp)) { Box(Modifier.fillMaxWidth().padding(14.dp).then(if (c.glass != null) Modifier else Modifier.heightIn(min = 60.dp, max = 150.dp)), contentAlignment = Alignment.Center) {
            val g = c.glass
            if (g != null) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                val sz = g.startSize
                GlassWidget(
                    -(16 * 0 + g.code) - 4096, GlassActions(demo = true), onLongPress = {},
                    Modifier.then(if (sz == WidgetSize.SMALL) Modifier.size(152.dp, 190.dp) else Modifier.fillMaxWidth().height(if (sz == WidgetSize.WIDE) 190.dp else 400.dp)),
                )
            }
            else c.preview?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.heightIn(max = 150.dp).clip(RoundedCornerShape(18.dp))) }
                ?: GlyphIcon(Glyphs.Widgets, ink.text, 40.dp)
            // The preview only shows the widget: a tap anywhere on it adds it (owner, 29.11: the photo
            // preview took the tap for itself, and the note could be typed in before it was added).
            Box(Modifier.matchParentSize().clickable(MutableInteractionSource(), null) { onPick(c) })
        } }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            val cardInk = if (dark) Color.White else Color(0xFF1B1F24)
            Text(c.label, color = cardInk, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Text(c.cells, color = cardInk.copy(alpha = 0.6f), fontSize = 14.sp)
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
