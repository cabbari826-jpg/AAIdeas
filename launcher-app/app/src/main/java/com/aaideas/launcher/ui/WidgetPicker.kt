package com.aaideas.launcher.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import com.aaideas.launcher.R
import com.aaideas.launcher.data.WidgetChoice
import com.aaideas.launcher.data.WidgetSize
import com.aaideas.launcher.data.startSize
import kotlin.math.roundToInt

/**
 * Adding a widget, laid out like the iPhone and Pixel galleries (owner, 29.11: the old list was
 * «говно»): a solid sheet rising from the bottom, a search field, the launcher's own widgets
 * large at the top, then every app that has widgets. An app opens its page: the widgets side by
 * side to swipe through, each at its real size on a piece of the wallpaper, and one «Добавить».
 */
@Composable
fun WidgetPickerOverlay(choices: List<WidgetChoice>?, onPick: (WidgetChoice) -> Unit, onBack: () -> Unit, startApp: String? = null) {
    val ink = LocalInk.current
    val dark = ink.text.luminance() > 0.5f
    val c = SheetColors(dark)
    var app by remember { mutableStateOf(startApp) }
    var query by remember { mutableStateOf("") }
    BackHandler(enabled = app != null) { app = null }
    var pull by remember { mutableFloatStateOf(0f) }
    val density = LocalDensity.current
    Box(Modifier.fillMaxSize()) {
        // The home screen stays in sight above the sheet, dimmed; a tap there closes.
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.38f)).clickable(MutableInteractionSource(), null, onClick = onBack))
        Column(
            Modifier.fillMaxSize().statusBarsPadding().padding(top = 18.dp)
                .offset { IntOffset(0, pull.roundToInt()) }
                .clip(RoundedCornerShape(topStart = 34.dp, topEnd = 34.dp))
                .background(c.sheet)
                .clickable(MutableInteractionSource(), null) { },
        ) {
            // The handle: drag the sheet down to close it.
            Box(
                Modifier.fillMaxWidth().height(28.dp).pointerInput(Unit) {
                    detectVerticalDragGestures(
                        onDragEnd = { if (pull > with(density) { 120.dp.toPx() }) onBack(); pull = 0f },
                        onDragCancel = { pull = 0f },
                    ) { ch, dy -> ch.consume(); pull = (pull + dy).coerceAtLeast(0f) }
                },
                contentAlignment = Alignment.Center,
            ) { Box(Modifier.size(40.dp, 5.dp).clip(CircleShape).background(c.text.copy(alpha = 0.25f))) }
            val all = choices.orEmpty()
            val chosen = app
            if (chosen == null) Gallery(all, choices == null, query, { query = it }, c, onOpen = { app = it }, onBack)
            else AppPage(chosen, all.filter { it.appLabel == chosen }, all.filter { it.glass != null }, c, onBack = { app = null }, onPick)
        }
    }
}

/** The sheet's own solid colours: dark or light, following the home screen's text. */
private class SheetColors(dark: Boolean) {
    val sheet = if (dark) Color(0xFF16191E) else Color(0xFFF2F3F6)
    val card = if (dark) Color(0xFF23272E) else Color.White
    val text = if (dark) Color.White else Color(0xFF15181D)
    val sub = text.copy(alpha = 0.55f)
    val field = if (dark) Color(0xFF2A2F37) else Color(0xFFE3E6EB)
    val accent = Color(0xFF0A84FF)
}

private val Side = 20.dp

@Composable
private fun Gallery(
    all: List<WidgetChoice>, loading: Boolean, query: String, onQuery: (String) -> Unit, c: SheetColors,
    onOpen: (String) -> Unit, onClose: () -> Unit,
) {
    val q = query.trim()
    val match = { w: WidgetChoice -> q.isEmpty() || w.appLabel.contains(q, true) || w.label.contains(q, true) }
    val own = all.filter { it.glass != null && match(it) }
    val apps = all.filter { it.glass == null && match(it) }.groupBy { it.appLabel }.toList()
    Row(Modifier.fillMaxWidth().padding(horizontal = Side), verticalAlignment = Alignment.CenterVertically) {
        Text(stringResource(R.string.widgets_title), color = c.text, fontSize = 28.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        Text(stringResource(R.string.cancel), color = c.accent, fontSize = 17.sp, fontWeight = FontWeight.Medium,
            modifier = Modifier.clickable(MutableInteractionSource(), null, onClick = onClose).padding(vertical = 8.dp))
    }
    SearchField(query, onQuery, c, Modifier.padding(horizontal = Side).padding(top = 12.dp, bottom = 8.dp))
    when {
        loading -> Hint(stringResource(R.string.loading), c)
        own.isEmpty() && apps.isEmpty() -> Hint(stringResource(R.string.widgets_none), c)
        else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = Side, end = Side, top = 8.dp, bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            // Ours first, large, two to a row: tap opens their page with the sizes.
            if (own.isNotEmpty()) {
                // Small ones two to a row, wide and large ones across the whole row, each tile in
                // the widget's own proportions.
                val rows = ArrayList<List<WidgetChoice>>()
                var pend: WidgetChoice? = null
                for (w in own) {
                    if (w.glass?.startSize == WidgetSize.SMALL) { val p0 = pend; if (p0 != null) { rows += listOf(p0, w); pend = null } else pend = w }
                    else rows += listOf(w)
                }
                pend?.let { rows += listOf(it) }
                items(rows.size) { i ->
                    val row = rows[i]
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        for (w in row) {
                            val open = { onOpen(w.appLabel + "\u0000" + w.label) }
                            val sz = w.glass?.startSize ?: WidgetSize.SMALL
                            Column(Modifier.weight(1f).clickable(MutableInteractionSource(), null, onClick = open)) {
                                WallTile(Modifier.fillMaxWidth().aspectRatio(sz.w / sz.h.toFloat())) { Preview(w, square = sz == WidgetSize.SMALL, onTap = open) }
                                Text(w.label, color = c.text, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.padding(top = 8.dp, start = 4.dp))
                            }
                        }
                        if (row.size == 1 && row[0].glass?.startSize == WidgetSize.SMALL) Spacer(Modifier.weight(1f))
                    }
                }
            }
            if (apps.isNotEmpty()) item {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.card)) {
                    apps.forEachIndexed { i, (label, list) ->
                        AppRow(label, list, c) { onOpen(label) }
                        if (i < apps.lastIndex) Box(Modifier.padding(start = 72.dp).fillMaxWidth().height(0.6.dp).background(c.text.copy(alpha = 0.1f)))
                    }
                }
            }
        }
    }
}

@Composable
private fun SearchField(query: String, onQuery: (String) -> Unit, c: SheetColors, modifier: Modifier) {
    Row(
        modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(14.dp)).background(c.field).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        GlyphIcon(Glyphs.Search, c.sub, 18.dp)
        Box(Modifier.weight(1f)) {
            if (query.isEmpty()) Text(stringResource(R.string.widgets_search), color = c.sub, fontSize = 16.sp)
            BasicTextField(query, onQuery, singleLine = true, textStyle = TextStyle(color = c.text, fontSize = 16.sp), cursorBrush = SolidColor(c.accent), modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun Hint(text: String, c: SheetColors) {
    Box(Modifier.fillMaxWidth().padding(top = 60.dp), contentAlignment = Alignment.Center) { Text(text, color = c.sub, fontSize = 16.sp) }
}

/** One app in the list: its icon, its name, how many widgets, a chevron. */
@Composable
private fun AppRow(label: String, list: List<WidgetChoice>, c: SheetColors, onClick: () -> Unit) {
    val context = LocalContext.current
    val pkg = list.firstNotNullOfOrNull { it.info?.provider?.packageName }
    val icon = remember(pkg) { pkg?.let { runCatching { context.packageManager.getApplicationIcon(it).toBitmap(96, 96).asImageBitmap() }.getOrNull() } }
    Row(
        Modifier.fillMaxWidth().clickable(MutableInteractionSource(), null, onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp).clip(RoundedCornerShape(11.dp)).background(c.field), contentAlignment = Alignment.Center) {
            if (icon != null) Image(icon, null, Modifier.fillMaxSize()) else GlyphIcon(Glyphs.Widgets, c.sub, 20.dp)
        }
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(label, color = c.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(androidx.compose.ui.res.pluralStringResource(R.plurals.widgets_count, list.size, list.size), color = c.sub, fontSize = 13.sp)
        }
        GlyphIcon(Glyphs.Right, c.sub, 18.dp)
    }
}

/**
 * One app's widgets, swiped through side by side (sizes and kinds), each at its real proportions
 * on the wallpaper; under them the name, the size and one button to add it.
 */
@Composable
private fun AppPage(key: String, list0: List<WidgetChoice>, ownAll: List<WidgetChoice>, c: SheetColors, onBack: () -> Unit, onPick: (WidgetChoice) -> Unit) {
    // Our own widgets open as one page of all of them, starting at the one tapped.
    val own = key.contains('\u0000')
    val title = if (own) key.substringBefore('\u0000') else key
    val list = if (own) ownAll else list0
    val start = if (own) list.indexOfFirst { it.label == key.substringAfter('\u0000') }.coerceAtLeast(0) else 0
    Row(Modifier.fillMaxWidth().padding(horizontal = Side - 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(44.dp).clip(CircleShape).clickable(MutableInteractionSource(), null, onClick = onBack), contentAlignment = Alignment.Center) {
            GlyphIcon(Glyphs.Back, c.accent, 24.dp)
        }
        Text(title, color = c.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        Spacer(Modifier.size(44.dp))
    }
    if (list.isEmpty()) { Hint(stringResource(R.string.widgets_none), c); return }
    val pager = rememberPagerState(initialPage = start) { list.size }
    Column(Modifier.fillMaxSize().navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
        HorizontalPager(pager, Modifier.fillMaxWidth().weight(1f), contentPadding = PaddingValues(horizontal = Side), pageSpacing = 14.dp) { i ->
            val w = list[i]
            BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                val (cw, ch) = cellsOf(w)
                // The real proportions of the cells it takes, as large as fits.
                val ratio = cw / ch.toFloat()
                val tileW = minOf(maxWidth, maxHeight * ratio)
                WallTile(Modifier.width(tileW).aspectRatio(ratio)) { Preview(w, square = false) { onPick(w) } }
            }
        }
        // Where we are among them.
        Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            for (i in list.indices) Box(Modifier.size(7.dp).clip(CircleShape).background(c.text.copy(alpha = if (i == pager.currentPage) 0.85f else 0.22f)))
        }
        val w = list.getOrNull(pager.currentPage)
        Text(w?.label.orEmpty(), color = c.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 16.dp))
        Text(w?.cells.orEmpty(), color = c.sub, fontSize = 15.sp, modifier = Modifier.padding(top = 2.dp))
        Box(
            Modifier.padding(horizontal = Side).padding(top = 20.dp, bottom = 20.dp).fillMaxWidth().height(54.dp)
                .clip(RoundedCornerShape(27.dp)).background(androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(Color(0xFF0A84FF), Color(0xFF5E5CE6))))
                .clickable(MutableInteractionSource(), null) { w?.let(onPick) },
            contentAlignment = Alignment.Center,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GlyphIcon(Glyphs.Plus, Color.White, 20.dp)
                Text(stringResource(R.string.widgets_add), color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

private fun cellsOf(w: WidgetChoice): Pair<Int, Int> {
    w.glass?.let { return it.startSize.w to it.startSize.h }
    val p = w.cells.split('×'); return (p.getOrNull(0)?.toIntOrNull() ?: 2).coerceIn(1, 4) to (p.getOrNull(1)?.toIntOrNull() ?: 2).coerceIn(1, 4)
}

/** The widget itself, live (ours) or the app's preview picture; a tap goes to the parent. */
@Composable
private fun BoxScope.Preview(w: WidgetChoice, square: Boolean, onTap: () -> Unit) {
    val g = w.glass
    Box(Modifier.fillMaxSize().padding(if (square) 10.dp else 12.dp), contentAlignment = Alignment.Center) {
        if (g != null) {
            val sz = g.startSize
            val ratio = sz.w / sz.h.toFloat()
            BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                val wDp = minOf(maxWidth, maxHeight * ratio)
                // Drawn at its home size, then scaled down to fit, so it looks exactly as at home.
                val home = if (sz == WidgetSize.SMALL) 170.dp else 360.dp
                val k = wDp / home
                Box(Modifier.size(wDp, wDp / ratio), contentAlignment = Alignment.Center) {
                    GlassWidget(
                        -(g.code) - 4096, GlassActions(demo = true), onLongPress = {},
                        Modifier.wrapContentSize(unbounded = true).requiredSize(home, home / ratio).graphicsLayer { scaleX = k; scaleY = k },
                    )
                }
            }
        } else w.preview?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(18.dp))) }
            ?: GlyphIcon(Glyphs.Widgets, Color.White, 40.dp)
        // Only a picture here: the tap belongs to the card (the photo and note widgets would take it).
        Box(Modifier.matchParentSize().clickable(MutableInteractionSource(), null, onClick = onTap))
    }
}

/** A rounded piece of the home screen's blurred wallpaper, exactly what lies behind this spot at home. */
@Composable
internal fun WallTile(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val b = LocalBackdrop.current
    var at by remember { mutableStateOf(Offset.Zero) }
    Box(
        modifier.clip(RoundedCornerShape(26.dp))
            .onGloballyPositioned { at = it.positionInWindow() }
            .drawBehind {
                val img: ImageBitmap? = b.blurred
                if (img != null && b.window.width > 0) {
                    val k = b.window.width / img.width.toFloat()
                    drawImage(img, dstOffset = IntOffset((-at.x).toInt(), (-at.y).toInt()), dstSize = IntSize(b.window.width, (img.height * k).toInt()))
                } else drawRect(Color(0xFF5A6B7D))
            },
        contentAlignment = Alignment.Center,
        content = content,
    )
}
