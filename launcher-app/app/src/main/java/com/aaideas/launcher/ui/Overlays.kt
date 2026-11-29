package com.aaideas.launcher.ui

import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.nestedscroll.nestedScroll
import android.content.pm.ShortcutInfo
import com.aaideas.launcher.R
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.data.AppEntry
import com.aaideas.launcher.data.GlassIcon
import kotlin.math.roundToInt

/** Light veil over the (blurred) home screen behind an overlay. Tap closes. */
@Composable
fun Veil(onDismiss: () -> Unit) {
    Box(
        Modifier.fillMaxSize()
            .background(Color(0x33D2E4EA))
            .clickable(MutableInteractionSource(), null, onClick = onDismiss),
    )
}

/**
 * Our own short word before Android's permission question (owner, 29.11: «Устройства поблизости»
 * sounded like constant scanning). What it reads, what it never does; then the system dialog.
 */
@Composable
fun PermissionNote(title: String, text: String, onAllow: () -> Unit, onDismiss: () -> Unit) {
    val ink = LocalInk.current
    Veil(onDismiss)
    Box(Modifier.fillMaxSize().padding(horizontal = 28.dp), contentAlignment = Alignment.Center) {
        Column(
            Modifier.fillMaxWidth().glass(RoundedCornerShape(30.dp), extraWhite = 0.35f).padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(title, color = ink.text, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
            Text(text, color = ink.text.copy(alpha = 0.85f), fontSize = 15.sp, lineHeight = 21.sp)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                GlassButton(androidx.compose.ui.res.stringResource(com.aaideas.launcher.R.string.not_now), onDismiss, Modifier.weight(1f))
                GlassButton(androidx.compose.ui.res.stringResource(com.aaideas.launcher.R.string.gw_devices_allow), onAllow, Modifier.weight(1f), strong = true)
            }
        }
    }
}

/**
 * Behind full pages (Settings, «Оформление», widgets): the wallpaper so strongly blurred that
 * nothing of the home screen reads through (owner, 29.11: the see-through page was confusing).
 * Glass on the page takes its colour from that same blur, so cards and background match.
 */
@Composable
fun FrostedPage(solid: Boolean = false, content: @Composable () -> Unit) {
    val b = LocalBackdrop.current
    val ink = LocalInk.current
    if (solid) { SolidPage(content); return }
    val frost = b.frosted ?: b.blurred
    Box(Modifier.fillMaxSize().clickable(MutableInteractionSource(), null) { }) {
        if (frost != null) androidx.compose.foundation.Image(frost, null, contentScale = androidx.compose.ui.layout.ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
        // A light frost on dark wallpapers' white text, a dark one under dark text would fight it: follow the text.
        Box(Modifier.fillMaxSize().background(if (ink.text == Color.White) Color(0x59101418) else Color(0x66E8EFF2)))
        androidx.compose.runtime.CompositionLocalProvider(LocalBackdrop provides Backdrop(frost, b.window, b.sharp, null, frost)) { content() }
    }
}

/** Settings-like pages people read: a plain background, nothing of the wallpaper behind (owner, 29.11). */
val LocalSolidPage = androidx.compose.runtime.staticCompositionLocalOf { false }

/** The page colours for a plain page: dark under white text, light under dark text. */
class PageColors(val dark: Boolean) {
    val page = if (dark) Color(0xFF111418) else Color(0xFFF2F3F6)
    val card = if (dark) Color(0xFF1E2228) else Color.White
    val line = if (dark) Color.White.copy(alpha = 0.08f) else Color.Black.copy(alpha = 0.06f)
}

@Composable
private fun SolidPage(content: @Composable () -> Unit) {
    val b = LocalBackdrop.current
    val ink = LocalInk.current
    val c = PageColors(ink.text.luminance() > 0.5f)
    // Glass inside (the back button) shows this plain page, not the wallpaper.
    val plain = remember(c.page) { android.graphics.Bitmap.createBitmap(4, 4, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(c.page.toArgb()) }.asImageBitmap() }
    Box(Modifier.fillMaxSize().background(c.page).clickable(MutableInteractionSource(), null) { }) {
        androidx.compose.runtime.CompositionLocalProvider(
            LocalBackdrop provides Backdrop(plain, b.window, plain, plain, plain),
            LocalSolidPage provides true,
        ) { content() }
    }
}

// ---------------------------------------------------------------- Search

@Composable
fun SearchOverlay(
    apps: List<AppEntry>,
    icons: Map<String, GlassIcon>,
    colors: Map<String, Int>,
    iconSize: androidx.compose.ui.unit.Dp,
    onOpen: (AppEntry, Rect) -> Unit,
    onMenu: (AppEntry, Rect) -> Unit,
    onWebSearch: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val ink = LocalInk.current
    var query by rememberSaveable { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    val found = remember(query, apps) {
        val q = query.trim()
        if (q.isEmpty()) apps else apps.filter { it.label.contains(q, ignoreCase = true) }
    }
    // A dense frost, so the home screen does not read through the results; a tap on it closes.
    run {
        val b = LocalBackdrop.current
        val frost = b.frosted ?: b.blurred
        Box(Modifier.fillMaxSize().clickable(MutableInteractionSource(), null, onClick = onDismiss)) {
            if (frost != null) androidx.compose.foundation.Image(frost, null, contentScale = androidx.compose.ui.layout.ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
            Box(Modifier.fillMaxSize().background(if (ink.text == Color.White) Color(0x66101418) else Color(0x80E8EFF2)))
        }
    }
    // Leaving search the usual ways (owner, 29.11: «выйти оттуда — та ещё задача»): Back, Home,
    // a tap on empty space, «Отмена», or pulling the list down from its top (as on iPhone and
    // Pixel). Scrolling the list puts the keyboard away.
    val keyboard = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    val density = androidx.compose.ui.platform.LocalDensity.current
    val pull = remember {
        object : androidx.compose.ui.input.nestedscroll.NestedScrollConnection {
            var pulled = 0f
            override fun onPreScroll(available: androidx.compose.ui.geometry.Offset, source: androidx.compose.ui.input.nestedscroll.NestedScrollSource): androidx.compose.ui.geometry.Offset {
                if (kotlin.math.abs(available.y) > 1f) keyboard?.hide()
                if (available.y < 0f) pulled = 0f
                return androidx.compose.ui.geometry.Offset.Zero
            }
            override fun onPostScroll(consumed: androidx.compose.ui.geometry.Offset, available: androidx.compose.ui.geometry.Offset, source: androidx.compose.ui.input.nestedscroll.NestedScrollSource): androidx.compose.ui.geometry.Offset {
                // What the list could not scroll any further up is a pull on the whole page.
                if (available.y > 0f && source == androidx.compose.ui.input.nestedscroll.NestedScrollSource.UserInput) {
                    pulled += available.y
                    if (pulled > with(density) { 90.dp.toPx() }) { pulled = 0f; onDismiss() }
                }
                return androidx.compose.ui.geometry.Offset.Zero
            }
        }
    }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().padding(horizontal = SIDE)) {
        Row(Modifier.padding(top = 14.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(
            Modifier.weight(1f).height(54.dp).glass(RoundedCornerShape(27.dp), extraWhite = 0.2f).padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            GlyphIcon(Glyphs.Search, ink.text, 22.dp)
            Box(Modifier.weight(1f)) {
                if (query.isEmpty()) Text(stringResource(R.string.search_apps), color = ink.text.copy(alpha = 0.6f), fontSize = 16.sp, fontWeight = FontWeight.Medium)
                BasicTextField(
                    value = query,
                    onValueChange = { query = it },
                    singleLine = true,
                    textStyle = TextStyle(color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium),
                    cursorBrush = SolidColor(ink.text),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = {
                        found.firstOrNull()?.let { onOpen(it, Rect.Zero) } ?: if (query.isNotBlank()) onWebSearch(query) else Unit
                    }),
                    modifier = Modifier.fillMaxWidth().focusRequester(focus),
                )
            }
        }
        Text(
            stringResource(R.string.cancel), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium,
            modifier = Modifier.clickable(MutableInteractionSource(), null, onClick = onDismiss).padding(vertical = 14.dp),
        )
        }
        if (query.isNotBlank()) {
            Row(
                Modifier.padding(top = 12.dp).fillMaxWidth().height(48.dp).glass(RoundedCornerShape(24.dp))
                    .clickable(MutableInteractionSource(), null) { onWebSearch(query) }.padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                GlyphIcon(Glyphs.Globe, ink.text, 20.dp)
                Text(stringResource(R.string.search_web, query.trim()), color = ink.text, fontSize = 15.sp, maxLines = 1)
            }
        }
        LazyVerticalGrid(
            columns = GridCells.Fixed(COLUMNS),
            modifier = Modifier.padding(top = 16.dp).fillMaxWidth().weight(1f).nestedScroll(pull),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            items(found, key = { it.key }) { app ->
                AppCell(app, icons[app.key], colors[app.key], iconSize, true, { onOpen(app, it) }, { onMenu(app, it) })
            }
        }
    }
}

// ---------------------------------------------------------------- Long-press menu

val GlassColors = listOf(
    0xFFEF4444, 0xFFF97316, 0xFFF59E0B, 0xFF22A35A, 0xFF10B981, 0xFF0EA5E9,
    0xFF3B82F6, 0xFF6366F1, 0xFF8B5CF6, 0xFFEC4899, 0xFFA16207, 0xFF64748B,
).map { it.toInt() }

@Composable
fun AppMenuOverlay(
    app: AppEntry,
    anchor: Rect,
    icon: GlassIcon?,
    customColor: Int?,
    iconSize: androidx.compose.ui.unit.Dp,
    shortcuts: List<ShortcutInfo>,
    onShortcut: (ShortcutInfo) -> Unit,
    onColor: (Int?) -> Unit,
    onDetails: () -> Unit,
    onHide: () -> Unit,
    onUninstall: () -> Unit,
    onDismiss: () -> Unit,
) {
    var pickColor by remember { mutableStateOf(false) }
    val density = LocalDensity.current
    Veil(onDismiss)
    Layout(
        content = {
            Box { LiftedIcon(icon, app.label, iconSize, customColor) }
            Box(Modifier.statusBarsPadding().navigationBarsPadding()) {
                if (pickColor) ColorPanel(customColor ?: icon?.color, onColor) else MenuPanel(app, shortcuts, onShortcut, { pickColor = true }, onDetails, onHide, onUninstall)
            }
        },
        modifier = Modifier.fillMaxSize(),
    ) { measurables, c ->
        val side = with(density) { 24.dp.roundToPx() }
        val gap = with(density) { 14.dp.roundToPx() }
        val iconP = measurables[0].measure(Constraints())
        val menuP = measurables[1].measure(Constraints(maxWidth = c.maxWidth - 2 * side, maxHeight = c.maxHeight))
        layout(c.maxWidth, c.maxHeight) {
            val ix = anchor.left.roundToInt()
            val iy = anchor.top.roundToInt()
            iconP.place(ix, iy)
            val below = anchor.bottom.roundToInt() + gap
            val y = if (below + menuP.height <= c.maxHeight - gap) below
            else (anchor.top.roundToInt() - gap - menuP.height).coerceAtLeast(gap)
            menuP.place(side, y)
        }
    }
}

@Composable
private fun MenuPanel(
    app: AppEntry,
    shortcuts: List<ShortcutInfo>,
    onShortcut: (ShortcutInfo) -> Unit,
    onPickColor: () -> Unit,
    onDetails: () -> Unit,
    onHide: () -> Unit,
    onUninstall: () -> Unit,
) {
    val ink = LocalInk.current
    Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(30.dp), extraWhite = 0.25f).padding(vertical = 6.dp)) {
        Text(app.label, color = ink.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 20.dp, top = 10.dp, bottom = 6.dp))
        if (shortcuts.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (s in shortcuts) {
                    Box(
                        Modifier.weight(1f).height(60.dp).glass(RoundedCornerShape(20.dp), extraWhite = 0.15f)
                            .clickable(MutableInteractionSource(), null) { onShortcut(s) }.padding(horizontal = 10.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text((s.shortLabel ?: s.longLabel ?: "").toString(), color = ink.text, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 2)
                    }
                }
            }
        }
        MenuRow(Glyphs.Palette, stringResource(R.string.glass_color), ink.text, onPickColor)
        Sep()
        MenuRow(Glyphs.Info, stringResource(R.string.app_info), ink.text, onDetails)
        Sep()
        MenuRow(Glyphs.Eye, stringResource(R.string.hide), ink.text, onHide)
        Sep()
        MenuRow(Glyphs.Trash, stringResource(R.string.uninstall), Color(0xFFB42318), onUninstall)
    }
}

@Composable
private fun ColorPanel(current: Int?, onColor: (Int?) -> Unit) {
    val ink = LocalInk.current
    Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(30.dp), extraWhite = 0.25f).padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text(stringResource(R.string.glass_color), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
        for (row in GlassColors.chunked(6)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                for (c in row) {
                    Box(
                        Modifier.size(40.dp).clip(CircleShape).background(Color(c))
                            .then(if (c == current) Modifier.border(3.dp, Color.White, CircleShape) else Modifier)
                            .clickable { onColor(c) },
                    )
                }
            }
        }
        GlassButton(stringResource(R.string.like_app), { onColor(null) }, Modifier.fillMaxWidth())
    }
}

@Composable
fun MenuRow(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String, color: Color, onClick: () -> Unit, trailing: String? = null) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        GlyphIcon(icon, color, 22.dp)
        Text(text, color = color, fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
        trailing?.let { Text(it, color = color.copy(alpha = 0.7f), fontSize = 14.sp) }
    }
}

@Composable
fun Sep() {
    Box(Modifier.padding(horizontal = 18.dp).fillMaxWidth().height(1.dp).background(LocalInk.current.text.copy(alpha = 0.12f)))
}

@Suppress("unused")
@Composable
private fun Gap(w: Int) = Spacer(Modifier.width(w.dp))
