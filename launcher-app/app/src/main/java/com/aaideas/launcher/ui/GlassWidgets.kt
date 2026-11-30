package com.aaideas.launcher.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.drawscope.clipRect
import android.os.SystemClock
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Batteries
import com.aaideas.launcher.data.Events
import com.aaideas.launcher.data.GlassKind
import com.aaideas.launcher.data.GlassStore
import com.aaideas.launcher.data.Live
import com.aaideas.launcher.data.NetSpeed
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs

/** A widget took this long press: the page behind it must not open settings too. */
object PressGuard {
    @Volatile var at = 0L
    val recent: Boolean get() = System.currentTimeMillis() - at < 1500
}

/** What the launcher's own widgets ask the activity for (permissions, pickers, settings). */
class GlassActions(
    val pickPhoto: (Int) -> Unit = {},
    val askBluetooth: () -> Unit = {},
    val askCalendar: () -> Unit = {},
    val openAccess: () -> Unit = {},
    val openCalendar: () -> Unit = {},
    /** Bumped when a photo is saved, so the photo widget reloads. */
    val photoVersion: Int = 0,
    /** Where the sound goes: Android's output picker. */
    val openOutput: (String?) -> Unit = {},
    /** The list of apps the player can switch to. */
    val pickSource: () -> Unit = {},
    /** Play again from the app that played last (its session is gone): no question asked. */
    val resume: (String) -> Unit = {},
    /** Opens an app by package (a tap on the player opens the app that plays). */
    val openApp: (String) -> Unit = {},
    /** Screenshot tests: fixed content instead of live data. */
    val demo: Boolean = false,
)

/** One of the launcher's own widgets, filling its card. */
@Composable
fun GlassWidget(id: Int, actions: GlassActions, onLongPress: () -> Unit, modifier: Modifier = Modifier) {
    val kind = GlassKind.of(id) ?: return
    BoxWithConstraints(modifier.longPress(id, onLongPress = onLongPress)) {
        // 2×2 widgets get a compact layout, 4×4 a roomy one.
        val form = when { maxWidth < 220.dp -> Form.SMALL; maxHeight > 300.dp -> Form.LARGE; else -> Form.WIDE }
        CompositionLocalProvider(LocalForm provides form) {
            when (kind) {
                GlassKind.BATTERY -> BatteryWidget(actions)
                GlassKind.PLAYER -> {
                    com.aaideas.launcher.data.WidgetOptions.version
                    val chosen = if (actions.demo) null else com.aaideas.launcher.data.WidgetOptions.get(LocalContext.current, id)
                    val style = chosen?.let { v -> PlayerProgress.entries.firstOrNull { it.name == v } } ?: LocalPlayerProgress.current
                    CompositionLocalProvider(LocalPlayerProgress provides style) { PlayerWidget(actions) }
                }
                GlassKind.PHOTO -> PhotoWidget(id, actions)
                GlassKind.NOTE -> NoteWidget(id, actions)
                GlassKind.SPEED -> SpeedWidget(actions)
                GlassKind.CALENDAR -> CalendarWidget(id, actions)
                GlassKind.WEATHER -> DemoInfo(stringResource(R.string.weather), "12°", "☁ 14°/8°")
                // The old date widget is the calendar's "today" view now.
                GlassKind.DATE -> CalendarWidget(id, actions, fixed = CalendarView.TODAY)
                GlassKind.PANEL -> PanelWidget(id, actions)
            }
        }
    }
}

enum class Form { SMALL, WIDE, LARGE }
val LocalForm = staticCompositionLocalOf { Form.WIDE }

/** Picker preview of the weather and date widgets (the real ones are drawn by the home screen). */
@Composable
private fun DemoInfo(top: String, big: String, bottom: String) {
    val ink = LocalInk.current
    Card {
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center) {
            Text(top, color = ink.text, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(big, color = ink.text, fontSize = 50.sp, fontWeight = FontWeight.Light)
            Text(bottom, color = ink.text, fontSize = 13.sp)
        }
    }
}

/**
 * Long press anywhere on the widget, even over its buttons or text: seen before the children
 * (Initial pass), and once it fires the rest of the touch is kept from them.
 */
/** How long a lifted widget is held still before its menu opens. */
private const val MENU_HOLD_MS = 450L

fun Modifier.longPress(dragId: Int? = null, onLift: () -> Unit = {}, onLongPress: () -> Unit): Modifier = pointerInput(onLongPress, dragId) {
    val slop = viewConfiguration.touchSlop
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        var moved = Offset.Zero
        val ended = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis - 100) {
            while (true) {
                val ev = awaitPointerEvent(PointerEventPass.Initial)
                val ch = ev.changes.firstOrNull { it.id == down.id } ?: return@withTimeoutOrNull true
                if (!ch.pressed) return@withTimeoutOrNull true
                moved += ch.positionChange()
                if (abs(moved.x) > slop || abs(moved.y) > slop) return@withTimeoutOrNull true
            }
            @Suppress("UNREACHABLE_CODE") true
        }
        if (ended == null) {
            // Held: the widget lifts and can be dragged at once; the menu opens only if the finger
            // stays still a while longer (owner, 29.11: menu «при долгом удержании, а не сразу»).
            PressGuard.at = System.currentTimeMillis()
            onLift()
            if (dragId != null) WidgetDrag.start(dragId)
            val lifted = System.currentTimeMillis()
            var menu = false
            var drag = Offset.Zero
            var dragging = false
            var done = false
            // The menu opening recomposes the item and can restart this gesture handler before the
            // finger is up: the lift must still drop (owner, 30.11: Gmail stayed big after the menu).
            try { while (true) {
                val left = MENU_HOLD_MS - (System.currentTimeMillis() - lifted)
                val ev = if (!menu && !dragging && left > 0) withTimeoutOrNull(left) { awaitPointerEvent(PointerEventPass.Initial) } else awaitPointerEvent(PointerEventPass.Initial)
                if (ev == null) { menu = true; onLongPress(); continue }
                val ch = ev.changes.firstOrNull { it.id == down.id }
                if (ch != null && ch.pressed) {
                    val d = ch.positionChange()
                    drag += d
                    if (dragId != null) {
                        if (!dragging && (abs(drag.x) > slop || abs(drag.y) > slop)) { dragging = true; WidgetDrag.onStart(); WidgetDrag.move(drag.x, drag.y) }
                        else if (dragging) WidgetDrag.move(d.x, d.y)
                    }
                }
                ev.changes.forEach { it.consume() }
                if (ev.changes.none { it.pressed }) break
            }
            done = true
            if (dragId != null) { if (dragging) WidgetDrag.end() else WidgetDrag.cancel() }
            } finally { if (!done && dragId != null && WidgetDrag.id == dragId) WidgetDrag.cancel() }
        }
    }
}

@Composable
internal fun Card(
    onClick: (() -> Unit)? = null, tint: Color? = null, tintScale: Float = 1f,
    /** The app's colours (all of them, as on its icon); wins over [tint]. */
    palette: Palette? = null,
    /** Part of the card (from the left) lit a little more: how far the track has played. */
    fill: Float? = null, fillBrush: (Size) -> Brush = { SolidColor(Color.White) }, fillAlpha: Float = 0.16f,
    /** Progress drawn along the card's rounded edge, clockwise from the top middle. */
    edge: Float? = null, edgeBrush: Brush = SolidColor(Color.White),
    content: @Composable BoxScope.() -> Unit,
) {
    val pad = if (LocalForm.current == Form.SMALL) 14.dp else 20.dp
    Box(
        Modifier.fillMaxSize().glass(
            WidgetShape, tint = palette?.main ?: tint, tint2 = palette?.second, tintImage = palette?.field, tintScale = tintScale,
        )
            .then(if (fill != null && fill > 0f) Modifier.drawBehind {
                val r = 34.dp.toPx()
                clipRect(right = size.width * fill.coerceIn(0f, 1f)) {
                    drawRoundRect(fillBrush(size), cornerRadius = CornerRadius(r, r), alpha = fillAlpha)
                }
            } else Modifier)
            .then(if (edge != null) Modifier.drawBehind { edgeProgress(edge, edgeBrush, 34.dp.toPx()) } else Modifier)
            .then(if (onClick != null) Modifier.clickable(MutableInteractionSource(), null, onClick = onClick) else Modifier)
            .padding(horizontal = pad, vertical = pad - 2.dp),
        content = content,
    )
}

@Composable
private fun Title(text: String, glyph: androidx.compose.ui.graphics.vector.ImageVector) {
    val ink = LocalInk.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        GlyphIcon(glyph, ink.text.copy(alpha = 0.8f), 16.dp)
        Spacer(Modifier.size(6.dp))
        Text(text.uppercase(), color = ink.text.copy(alpha = 0.8f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.6.sp)
    }
}

// --- Battery ----------------------------------------------------------------------------

@Composable
private fun BatteryWidget(actions: GlassActions) {
    val context = LocalContext.current
    val phoneName = stringResource(R.string.gw_phone)
    var items by remember { mutableStateOf<List<Batteries.Item>>(emptyList()) }
    var allowed by remember { mutableStateOf(actions.demo || Batteries.canReadDevices(context)) }
    LaunchedEffect(actions.demo) {
        if (actions.demo) {
            items = listOf(
                Batteries.Item(phoneName, 82, Batteries.Kind.PHONE, charging = true),
                Batteries.Item("Buds", 64, Batteries.Kind.HEADPHONES),
                Batteries.Item("Watch", 41, Batteries.Kind.WATCH),
            ); return@LaunchedEffect
        }
        while (true) {
            allowed = Batteries.canReadDevices(context)
            items = withContext(Dispatchers.IO) { listOf(Batteries.phone(context, phoneName)) + Batteries.devices(context) }
            // Soon after the first look (Bluetooth answers who is connected a moment later), then every 15 s.
            delay(if (items.size == 1) 2_000 else 15_000)
        }
    }
    Card {
        Column(Modifier.fillMaxSize()) {
            Title(stringResource(R.string.gw_battery), Glyphs.Bolt)
            Spacer(Modifier.weight(1f))
            // Equal columns, centred: one per device (and one to ask for headphones and watches).
            Row(Modifier.fillMaxWidth()) {
                val max = if (LocalForm.current == Form.SMALL) 2 else 4
                val shown = items.take(if (!allowed) max - 1 else max)
                for (it in shown) Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    Ring(if (it.level >= 0) it.level / 100f else 0f, glyphFor(it.kind), if (it.level >= 0) "${it.level}%" else "—", it.name, it.charging)
                }
                if (!allowed) Box(
                    Modifier.weight(1f).clickable(MutableInteractionSource(), null, onClick = actions.askBluetooth),
                    contentAlignment = Alignment.Center,
                ) { Ring(0f, Glyphs.Bluetooth, stringResource(R.string.gw_devices_allow), stringResource(R.string.gw_devices), false) }
            }
            Spacer(Modifier.weight(1f))
        }
    }
}

private fun glyphFor(k: Batteries.Kind) = when (k) {
    Batteries.Kind.PHONE -> Glyphs.Phone
    Batteries.Kind.HEADPHONES -> Glyphs.Headphones
    Batteries.Kind.WATCH -> Glyphs.Watch
    Batteries.Kind.OTHER -> Glyphs.Bluetooth
}

/** A charge ring with the device glyph inside, the percentage and name under it. Empty slots keep the spacing. */
@Composable
private fun Ring(level: Float?, glyph: androidx.compose.ui.graphics.vector.ImageVector?, value: String, name: String, charging: Boolean) {
    val ink = LocalInk.current
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(54.dp), contentAlignment = Alignment.Center) {
            if (level != null) Canvas(Modifier.fillMaxSize()) {
                val w = 4.dp.toPx()
                val tl = Offset(w / 2, w / 2); val sz = Size(size.width - w, size.height - w)
                drawArc(ink.text.copy(alpha = 0.18f), 0f, 360f, false, tl, sz, style = Stroke(w))
                val c = when { charging -> Color(0xFF34C759); level <= 0.2f -> Color(0xFFFF453A); else -> ink.text }
                if (level > 0f) drawArc(c, -90f, 360f * level, false, tl, sz, style = Stroke(w, cap = StrokeCap.Round))
            }
            glyph?.let { GlyphIcon(it, ink.text, 22.dp) }
        }
        Spacer(Modifier.height(6.dp))
        Text(value, color = ink.text, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        Text(name, color = ink.text.copy(alpha = 0.75f), fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 4.dp))
    }
}

// --- Player -----------------------------------------------------------------------------

/**
 * The player: what plays now, or what played last. It follows whichever app is playing and
 * takes that app's colour (Spotify green, YouTube red); without one it is plain glass with a
 * light grey tint. Two small buttons in the top right corner: where the sound goes, and which app.
 */
@Composable
private fun PlayerWidget(actions: GlassActions) {
    val ink = LocalInk.current
    val demo = actions.demo
    val m = if (demo) null else Live.media
    val form = LocalForm.current
    if (!demo && !Live.connected) {
        Card(onClick = actions.openAccess) {
            Column(Modifier.fillMaxSize()) {
                Title(stringResource(R.string.gw_player), Glyphs.Music)
                Spacer(Modifier.weight(1f))
                Text(stringResource(R.string.gw_player_access), color = ink.text, fontSize = if (form == Form.SMALL) 13.sp else 15.sp)
                Spacer(Modifier.weight(1f))
            }
        }
        return
    }
    val pkg = if (demo) "com.spotify.music" else m?.pkg
    // Two key colours of the app, softly blended (the full rainbow is for icons).
    val palette = pkg?.let { LocalAppPalette.current(it) }?.duo?.let { d ->
        // On a surface this big the brand colour shouts (Spotify's green): a deeper, richer shade,
        // blending into the dark grey of the launcher's own elements.
        Palette(deepen(d.main), lerp(d.second ?: d.main, PlayerGrey, 0.55f), null, d.ink)
    }
    val tinted = palette != null
    // On the app's colours the text is the icon's glyph colour (white, or dark on light colours); plain glass keeps the usual text colour.
    val text = palette?.ink ?: ink.text
    val title = if (demo) "Bayati Shiraz" else m?.title ?: stringResource(R.string.gw_nothing_playing)
    val sub = if (demo) "Alim Qasımov" else m?.artist.orEmpty()
    val playing = demo || m?.playing == true
    val c = m?.controller?.transportControls
    val play = {
        when {
            c != null -> if (m.playing) c.pause() else c.play()
            m != null && m.pkg.isNotEmpty() -> actions.resume(m.pkg)
            else -> actions.pickSource()
        }
    }
    // Time: ticks once a second while playing; the ticker stops when the music stops.
    var now by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    val ctx = LocalContext.current
    LaunchedEffect(playing, m) {
        var n = 0
        while (playing && !demo) {
            now = SystemClock.elapsedRealtime()
            // Every few seconds: make sure the song shown is still the one playing.
            if (n++ % 3 == 2) Live.check(ctx)
            delay(1000)
        }
    }
    val duration = if (demo) 195_000L else m?.duration ?: 0L
    val position = if (demo) 84_000L else m?.positionAt(now) ?: 0L
    val progress = if (duration > 0) (position.toFloat() / duration).coerceIn(0f, 1f) else null
    val style = LocalPlayerProgress.current
    val time = if (duration > 0) "${clock(position)} / ${clock(duration)}" else null
    CompositionLocalProvider(LocalInk provides ink.copy(text = text)) {
        Card(
            onClick = pkg?.takeIf { it.isNotEmpty() }?.let { p -> { actions.openApp(p) } } ?: actions.pickSource,
            palette = palette, tint = Color(0xFF2B2E33), tintScale = if (tinted) 0.75f else 0.3f,
            // Fill: the played part takes the app's colours more strongly (plain glass: a little lighter).
            fill = progress.takeIf { style == PlayerProgress.FILL },
            fillBrush = { sz -> palette?.brush(sz) ?: SolidColor(Color.White) }, fillAlpha = if (palette != null) 0.6f else 0.16f,
            // Edge: a line through the app's colours, lightened so it reads on them.
            edge = progress.takeIf { style == PlayerProgress.EDGE }, edgeBrush = palette?.lineBrush() ?: SolidColor(text),
        ) {
            Column(Modifier.fillMaxSize()) {
                Row(verticalAlignment = Alignment.Top) {
                    val art = remember(m?.art) { m?.art?.asImageBitmap() }
                    val artSize = if (form == Form.SMALL) 48.dp else 64.dp
                    Box(Modifier.size(artSize).clip(RoundedCornerShape(14.dp)).background(if (tinted) PlayerGrey.copy(alpha = 0.35f) else text.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) {
                        if (art != null) Image(art, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                        else GlyphIcon(Glyphs.Music, text, artSize * 0.45f)
                    }
                    if (form != Form.SMALL) {
                        Spacer(Modifier.size(14.dp))
                        Column(Modifier.weight(1f).padding(top = 4.dp)) {
                            TrackText(title, sub, text, 17)
                            time?.let { TimeText(it, text, 13) }
                        }
                    } else Spacer(Modifier.weight(1f))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SmallCircle(Glyphs.Speaker) { actions.openOutput(pkg) }
                        SmallCircle(Glyphs.Swap, actions.pickSource)
                    }
                }
                if (form == Form.SMALL) {
                    Spacer(Modifier.height(6.dp))
                    TrackText(title, sub, text, 14)
                    time?.let { TimeText(it, text, 11) }
                }
                Spacer(Modifier.weight(1f))
                val big = if (form == Form.SMALL) 40 else 50
                val side = if (form == Form.SMALL) 34 else 44
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    RoundButton(Glyphs.MRewind, side) { c?.skipToPrevious() }
                    RoundButton(if (playing) Glyphs.MPause else Glyphs.MPlay, big) { play() }
                    RoundButton(Glyphs.MForward, side) { c?.skipToNext() }
                }
            }
        }
    }
}

/** The launcher's own dark grey for elements inside coloured cards. */
val PlayerGrey = Color(0xFF1F2226)

/** A deeper, more saturated shade of a brand colour, for big surfaces. */
fun deepen(c: Color): Color {
    val hsv = FloatArray(3)
    android.graphics.Color.colorToHSV(c.toArgb(), hsv)
    hsv[1] = (hsv[1] * 1.2f).coerceAtMost(1f); hsv[2] = hsv[2] * 0.78f
    return Color(android.graphics.Color.HSVToColor(hsv))
}

/** How the player shows how far the track has gone (the owner picks one). */
enum class PlayerProgress { FILL, EDGE }
val LocalPlayerProgress = staticCompositionLocalOf { PlayerProgress.FILL }

@Composable
private fun TrackText(title: String, sub: String, color: Color, size: Int) {
    Text(title, color = color, fontSize = size.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    if (sub.isNotEmpty()) Text(sub, color = color.copy(alpha = 0.78f), fontSize = (size - 3).sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** 0:42, 3:15, 1:02:30. */
private fun clock(ms: Long): String {
    val s = ms / 1000; val h = s / 3600; val m = s % 3600 / 60; val sec = s % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, sec) else "%d:%02d".format(m, sec)
}

@Composable
private fun TimeText(t: String, color: Color, size: Int) {
    Text(t, color = color.copy(alpha = 0.78f), fontSize = size.sp, maxLines = 1, style = TextStyle(fontFamily = UiFont, fontFeatureSettings = "tnum"), modifier = Modifier.padding(top = 2.dp))
}

/** Progress along a rounded rectangle's edge, clockwise from the top middle, over a faint full track. */
private fun androidx.compose.ui.graphics.drawscope.DrawScope.edgeProgress(p: Float, brush: Brush, corner: Float) {
    val sw = 3.5.dp.toPx(); val h = sw / 2
    val l = h; val t = h; val r = size.width - h; val b = size.height - h
    val cr = (corner - h).coerceAtMost((r - l) / 2).coerceAtMost((b - t) / 2)
    val path = Path().apply {
        moveTo((l + r) / 2, t)
        lineTo(r - cr, t); arcTo(Rect(r - 2 * cr, t, r, t + 2 * cr), -90f, 90f, false)
        lineTo(r, b - cr); arcTo(Rect(r - 2 * cr, b - 2 * cr, r, b), 0f, 90f, false)
        lineTo(l + cr, b); arcTo(Rect(l, b - 2 * cr, l + 2 * cr, b), 90f, 90f, false)
        lineTo(l, t + cr); arcTo(Rect(l, t, l + 2 * cr, t + 2 * cr), 180f, 90f, false)
        close()
    }
    drawPath(path, Color.White.copy(alpha = 0.2f), style = Stroke(sw))
    val pm = PathMeasure().apply { setPath(path, false) }
    val seg = Path()
    pm.getSegment(0f, pm.length * p.coerceIn(0f, 1f), seg, true)
    drawPath(seg, brush, style = Stroke(sw, cap = StrokeCap.Round))
}

/** The two small round buttons in the player's corner. */
@Composable
private fun SmallCircle(glyph: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit) {
    Box(
        // Dark grey discs, like the player's other own elements, so they sit with the app's colours.
        Modifier.size(30.dp).clip(CircleShape).background(PlayerGrey.copy(alpha = 0.42f)).clickable(MutableInteractionSource(), null, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { GlyphIcon(glyph, LocalInk.current.text, 15.dp) }
}

@Composable
fun RoundButton(glyph: androidx.compose.ui.graphics.vector.ImageVector, sizeDp: Int, onClick: () -> Unit) {
    // Plain glyph, no round backing: the whole square stays tappable.
    Box(
        Modifier.size(sizeDp.dp).clickable(MutableInteractionSource(), null, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { GlyphIcon(glyph, LocalInk.current.text, (sizeDp * 0.56f).dp) }
}

// --- Photo ------------------------------------------------------------------------------

@Composable
private fun PhotoWidget(id: Int, actions: GlassActions) {
    val context = LocalContext.current
    val ink = LocalInk.current
    // Which photo: re-chosen every half hour (memories of this day first); a soft cross-fade.
    var clock by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(60_000); clock = System.currentTimeMillis() } }
    val slot = clock / (30 * 60_000L)
    var shown by remember { mutableStateOf<Pair<ImageBitmap, Int>?>(null) }
    com.aaideas.launcher.data.WidgetOptions.version
    val gallery = !actions.demo && com.aaideas.launcher.data.WidgetOptions.get(context, id) == com.aaideas.launcher.data.GlassStore.GALLERY &&
        com.aaideas.launcher.data.GlassStore.canReadGallery(context)
    LaunchedEffect(id, actions.photoVersion, slot, gallery) {
        shown = withContext(Dispatchers.IO) {
            if (gallery) return@withContext com.aaideas.launcher.data.GlassStore.fromGallery(context, System.currentTimeMillis(), 900)
                ?.let { (b, t) -> b.asImageBitmap() to com.aaideas.launcher.data.GlassStore.yearsAgo(t, System.currentTimeMillis()) }
            val shots = com.aaideas.launcher.data.GlassStore.shots(context, id)
            val now = System.currentTimeMillis()
            com.aaideas.launcher.data.GlassStore.pick(shots, now)?.let { s ->
                com.aaideas.launcher.data.GlassStore.load(s.file, 900)?.asImageBitmap()?.let { it to com.aaideas.launcher.data.GlassStore.yearsAgo(s.taken, now) }
            }
        }
    }
    val now = shown
    if (now != null) {
        Box(Modifier.fillMaxSize().clip(WidgetShape).clickable(MutableInteractionSource(), null) { if (!gallery) actions.pickPhoto(id) }) {
            androidx.compose.animation.Crossfade(now, animationSpec = androidx.compose.animation.core.tween(600), label = "photo") { (img, _) ->
                Image(img, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            }
            // A memory says how long ago it was, like «Воспоминания».
            if (now.second > 0) Text(
                pluralStringResource(R.plurals.years_ago, now.second, now.second),
                color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.align(Alignment.BottomStart).padding(14.dp)
                    .clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = 0.35f)).padding(horizontal = 10.dp, vertical = 5.dp),
            )
        }
    } else Card(onClick = { actions.pickPhoto(id) }) {
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            GlyphIcon(Glyphs.Image, ink.text, 40.dp)
            Spacer(Modifier.height(10.dp))
            Text(stringResource(R.string.gw_pick_photo), color = ink.text, fontSize = 15.sp, textAlign = TextAlign.Center)
        }
    }
}

// --- Note -------------------------------------------------------------------------------

/** The note being typed in, if any: the home screen ends the typing on a tap outside it, Back, or a page change. */
object NoteFocus {
    var active by mutableStateOf(false)
    var bounds = Rect.Zero
    var clear: () -> Unit = {}
}

@Composable
private fun NoteWidget(id: Int, actions: GlassActions) {
    val context = LocalContext.current
    val ink = LocalInk.current
    var text by remember { mutableStateOf(if (actions.demo) "Купить хлеб\nПозвонить маме в 18:00" else GlassStore.note(context, id)) }
    LaunchedEffect(text) { if (!actions.demo) { delay(400); GlassStore.saveNote(context, id, text) } }
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    var editing by remember { mutableStateOf(false) }
    // Typing ends with «Готово», a tap anywhere else, Back, or leaving the page (owner, 29.11:
    // the cursor and keyboard stayed everywhere).
    androidx.compose.runtime.DisposableEffect(editing) {
        if (editing) { NoteFocus.active = true; NoteFocus.clear = { focus.clearFocus() } }
        onDispose { if (editing) { NoteFocus.active = false; NoteFocus.clear = {} } }
    }
    Card {
        Column(Modifier.fillMaxSize().onGloballyPositioned { if (editing) NoteFocus.bounds = it.boundsInWindow() }) {
            Row(Modifier.fillMaxWidth().height(28.dp), verticalAlignment = Alignment.CenterVertically) {
                Title(stringResource(R.string.gw_note), Glyphs.Pencil)
                Spacer(Modifier.weight(1f))
                if (editing) Box(
                    Modifier.height(28.dp).glass(RoundedCornerShape(14.dp), extraWhite = 0.3f)
                        .clickable(MutableInteractionSource(), null) { focus.clearFocus() }.padding(horizontal = 12.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(stringResource(R.string.note_done), color = ink.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
            }
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().weight(1f)) {
                val style = TextStyle(fontFamily = UiFont, color = ink.text, fontSize = 17.sp, lineHeight = 24.sp)
                if (text.isEmpty()) Text(stringResource(R.string.gw_note_hint), style = style.copy(color = ink.text.copy(alpha = 0.5f)))
                BasicTextField(
                    text, { text = it }, textStyle = style, cursorBrush = SolidColor(ink.text),
                    modifier = Modifier.fillMaxSize().onFocusChanged { editing = it.isFocused },
                )
            }
        }
    }
}

// --- Internet speed ---------------------------------------------------------------------

private fun rate(bps: Long): String = when {
    bps >= 1_000_000 -> "%.1f MB/s".format(Locale.US, bps / 1e6)
    bps >= 1_000 -> "${bps / 1000} KB/s"
    else -> "$bps B/s"
}

@Composable
private fun SpeedWidget(actions: GlassActions) {
    val context = LocalContext.current
    val ink = LocalInk.current
    var live by remember { mutableStateOf(NetSpeed.Sample(0, 0)) }
    var net by remember { mutableStateOf<String?>(null) }
    var result by remember { mutableStateOf<NetSpeed.Test?>(null) }
    var running by remember { mutableStateOf(false) }
    var now by remember { mutableStateOf(0.0) }
    var startTest by remember { mutableLongStateOf(0L) }
    // The last minute of traffic, one sample a second (drawn on the 4×4 card).
    val hist = remember { androidx.compose.runtime.mutableStateListOf<NetSpeed.Sample>() }
    LaunchedEffect(actions.demo) {
        if (actions.demo) {
            net = "Wi-Fi"; live = NetSpeed.Sample(2_400_000, 86_000); result = NetSpeed.Test(18, 94.6)
            for (i in 0 until 60) hist += NetSpeed.Sample(
                (1_200_000 + 900_000 * kotlin.math.sin(i / 6.0) + 700_000 * kotlin.math.sin(i / 2.3) + if (i in 38..47) 2_600_000 else 0).toLong().coerceAtLeast(40_000),
                (90_000 + 60_000 * kotlin.math.sin(i / 4.0 + 1)).toLong(),
            )
            return@LaunchedEffect
        }
        NetSpeed.sample()
        while (true) {
            delay(1000); live = NetSpeed.sample(); net = NetSpeed.network(context)
            hist += live; if (hist.size > 60) hist.removeAt(0)
        }
    }
    LaunchedEffect(startTest) {
        if (startTest == 0L) return@LaunchedEffect
        running = true; now = 0.0
        result = withContext(Dispatchers.IO) { NetSpeed.test { now = it } }
        running = false
    }
    Card {
        Column(Modifier.fillMaxSize()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Title(stringResource(if (LocalForm.current == Form.SMALL) R.string.gw_speed_short else R.string.gw_speed), Glyphs.Gauge)
                Spacer(Modifier.weight(1f))
                if (LocalForm.current != Form.SMALL) Text(net ?: stringResource(R.string.gw_offline), color = ink.text.copy(alpha = 0.8f), fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            if (LocalForm.current == Form.LARGE) {
                SpeedLarge(live, hist, if (running) now else result?.mbps, result?.takeIf { !running }, running) { if (!running) startTest = System.currentTimeMillis() }
                return@Column
            }
            Spacer(Modifier.weight(1f))
            if (LocalForm.current == Form.SMALL) {
                val shown = if (running) now else result?.mbps
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(shown?.let { "%.0f".format(Locale.US, it) } ?: "—", color = ink.text, fontSize = 40.sp, fontWeight = FontWeight.Light)
                    Spacer(Modifier.size(4.dp))
                    Text(stringResource(R.string.gw_mbps), color = ink.text.copy(alpha = 0.8f), fontSize = 13.sp, modifier = Modifier.padding(bottom = 8.dp))
                }
                Text("↓ " + rate(live.downBps), color = ink.text.copy(alpha = 0.8f), fontSize = 12.sp)
                Spacer(Modifier.weight(1f))
                Box(
                    Modifier.fillMaxWidth().height(36.dp).glass(RoundedCornerShape(18.dp), extraWhite = 0.12f)
                        .clickable(MutableInteractionSource(), null) { if (!running) startTest = System.currentTimeMillis() },
                    contentAlignment = Alignment.Center,
                ) { Text(stringResource(if (running) R.string.gw_testing else R.string.gw_speed_test), color = ink.text, fontSize = 14.sp, fontWeight = FontWeight.Medium) }
                return@Column
            }
            Row(verticalAlignment = Alignment.Bottom) {
                val shown = if (running) now else result?.mbps
                Text(shown?.let { "%.0f".format(Locale.US, it) } ?: "—", color = ink.text, fontSize = 44.sp, fontWeight = FontWeight.Light)
                Spacer(Modifier.size(6.dp))
                Text(stringResource(R.string.gw_mbps), color = ink.text.copy(alpha = 0.8f), fontSize = 15.sp, modifier = Modifier.padding(bottom = 9.dp))
                Spacer(Modifier.weight(1f))
                Column(horizontalAlignment = Alignment.End, modifier = Modifier.padding(bottom = 6.dp)) {
                    Text("↓ " + rate(live.downBps), color = ink.text, fontSize = 13.sp)
                    Text("↑ " + rate(live.upBps), color = ink.text, fontSize = 13.sp)
                }
            }
            Spacer(Modifier.weight(1f))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    result?.takeIf { !running }?.let { stringResource(R.string.gw_ping, it.pingMs) } ?: "",
                    color = ink.text.copy(alpha = 0.8f), fontSize = 13.sp, modifier = Modifier.weight(1f),
                )
                Box(
                    Modifier.height(36.dp).glass(RoundedCornerShape(18.dp), extraWhite = 0.12f)
                        .clickable(MutableInteractionSource(), null) { if (!running) startTest = System.currentTimeMillis() }
                        .padding(horizontal = 16.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(stringResource(if (running) R.string.gw_testing else R.string.gw_speed_test), color = ink.text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                }
            }
        }
    }
}

/** Download (green to teal) and upload (indigo to violet): two-colour blends, as everywhere in the studio. */
private val DownColors = listOf(Color(0xFF34C759), Color(0xFF30B0C7))
private val UpColors = listOf(Color(0xFF5E5CE6), Color(0xFFBF5AF2))

/**
 * The 4×4 speed card shows more, not just bigger (owner, 29.11): the test result, the last minute
 * of traffic drawn as two curves (download filled, upload as a line), and ping, peak and network.
 */
@Composable
private fun androidx.compose.foundation.layout.ColumnScope.SpeedLarge(
    live: NetSpeed.Sample, hist: List<NetSpeed.Sample>, mbps: Double?, result: NetSpeed.Test?, running: Boolean, onTest: () -> Unit,
) {
    val ink = LocalInk.current
    Spacer(Modifier.height(10.dp))
    Row(verticalAlignment = Alignment.Bottom) {
        Text(mbps?.let { "%.0f".format(Locale.US, it) } ?: "—", color = ink.text, fontSize = 52.sp, fontWeight = FontWeight.Light)
        Spacer(Modifier.size(6.dp))
        Text(stringResource(R.string.gw_mbps), color = ink.text.copy(alpha = 0.8f), fontSize = 15.sp, modifier = Modifier.padding(bottom = 11.dp))
    }
    Spacer(Modifier.height(10.dp))
    // The last minute: a soft grid, download as a filled curve, upload as a line over it.
    val peak = maxOf(hist.maxOfOrNull { maxOf(it.downBps, it.upBps) } ?: 0L, 125_000L)
    Box(Modifier.fillMaxWidth().weight(1f)) {
        androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
            val w = size.width; val h = size.height
            for (i in 0..3) { val y = h * i / 3f; drawLine(ink.text.copy(alpha = 0.1f), Offset(0f, y), Offset(w, y), 1.dp.toPx()) }
            if (hist.size < 2) return@Canvas
            fun curve(v: (NetSpeed.Sample) -> Long): androidx.compose.ui.graphics.Path {
                val p = androidx.compose.ui.graphics.Path()
                val step = w / 59f
                val x0 = w - step * (hist.size - 1)
                hist.forEachIndexed { i, s ->
                    val x = x0 + step * i; val y = h - h * 0.92f * v(s) / peak
                    if (i == 0) p.moveTo(x, y) else {
                        val px = x0 + step * (i - 1); val py = h - h * 0.92f * v(hist[i - 1]) / peak
                        p.cubicTo((px + x) / 2, py, (px + x) / 2, y, x, y)
                    }
                }
                return p
            }
            val down = curve { it.downBps }
            val fill = androidx.compose.ui.graphics.Path().apply {
                addPath(down); lineTo(w, h); lineTo(w - w / 59f * (hist.size - 1), h); close()
            }
            drawPath(fill, Brush.verticalGradient(DownColors.map { it.copy(alpha = 0.38f) } + Color.Transparent))
            drawPath(down, Brush.horizontalGradient(DownColors), style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round))
            drawPath(curve { it.upBps }, Brush.horizontalGradient(UpColors), style = Stroke(2.dp.toPx(), cap = StrokeCap.Round))
        }
        Text(rate(peak), color = ink.text.copy(alpha = 0.6f), fontSize = 11.sp, modifier = Modifier.align(Alignment.TopEnd))
    }
    Text(stringResource(R.string.gw_last_min), color = ink.text.copy(alpha = 0.6f), fontSize = 11.sp, modifier = Modifier.padding(top = 4.dp))
    Spacer(Modifier.height(12.dp))
    // Three equal figures: now down, now up, ping.
    Row(Modifier.fillMaxWidth()) {
        @Composable fun Figure(colors: List<Color>, label: String, value: String) {
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(width = 22.dp, height = 4.dp).clip(RoundedCornerShape(2.dp)).background(Brush.horizontalGradient(colors)))
                Spacer(Modifier.height(6.dp))
                Text(value, color = ink.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                Text(label, color = ink.text.copy(alpha = 0.7f), fontSize = 12.sp, maxLines = 1)
            }
        }
        Figure(DownColors, stringResource(R.string.gw_download), rate(live.downBps))
        Figure(UpColors, stringResource(R.string.gw_upload), rate(live.upBps))
        Figure(listOf(ink.text.copy(alpha = 0.5f), ink.text.copy(alpha = 0.2f)), stringResource(R.string.gw_ping_label), result?.let { "${it.pingMs} ms" } ?: "—")
    }
    Spacer(Modifier.height(14.dp))
    Box(
        Modifier.fillMaxWidth().height(40.dp).glass(RoundedCornerShape(20.dp), extraWhite = 0.12f)
            .clickable(MutableInteractionSource(), null, onClick = onTest),
        contentAlignment = Alignment.Center,
    ) { Text(stringResource(if (running) R.string.gw_testing else R.string.gw_speed_test), color = ink.text, fontSize = 15.sp, fontWeight = FontWeight.Medium) }
}

// --- Calendar ---------------------------------------------------------------------------

/** What the calendar widget shows; chosen from its long-press menu. Unset: today on small cards, the month on 4×4. */
enum class CalendarView { TODAY, MONTH }
fun calendarView(value: String?, form: Form): CalendarView =
    CalendarView.entries.firstOrNull { it.name == value } ?: if (form == Form.LARGE) CalendarView.MONTH else CalendarView.TODAY

@Composable
private fun CalendarWidget(id: Int, actions: GlassActions, fixed: CalendarView? = null) {
    val context = LocalContext.current
    val ink = LocalInk.current
    val locale = Locale.getDefault()
    val today = remember { Calendar.getInstance() }
    var events by remember { mutableStateOf<List<Events.Event>>(emptyList()) }
    var allowed by remember { mutableStateOf(actions.demo || Events.allowed(context)) }
    LaunchedEffect(Unit) {
        if (actions.demo) {
            events = listOf(Events.Event("Stomatoloq", today.timeInMillis + 3 * 3600_000, false, 0xFF34C759.toInt()))
            return@LaunchedEffect
        }
        while (true) {
            allowed = Events.allowed(context)
            events = withContext(Dispatchers.IO) { Events.upcoming(context, max = 2) }
            delay(5 * 60_000)
        }
    }
    val form = LocalForm.current
    com.aaideas.launcher.data.WidgetOptions.version
    val view = fixed ?: calendarView(com.aaideas.launcher.data.WidgetOptions.get(context, id), form)
    if (view == CalendarView.MONTH && form != Form.LARGE) {
        // The month on a small card: the grid fills it; 4×2 keeps the next events on the right.
        Card(onClick = actions.openCalendar) {
            Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Column(Modifier.weight(if (form == Form.WIDE) 1.25f else 1f).fillMaxSize()) {
                    Text(
                        SimpleDateFormat("LLLL", locale).format(today.time).replaceFirstChar { it.titlecase(locale) },
                        color = Color(0xFFE5484D), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1,
                    )
                    MonthGrid(today, locale, Modifier.fillMaxWidth().weight(1f))
                }
                if (form == Form.WIDE) Column(Modifier.weight(1f).fillMaxSize(), verticalArrangement = Arrangement.Center) {
                    EventLines(events, allowed, actions, locale)
                }
            }
        }
        return
    }
    if (view == CalendarView.TODAY) {
        // 2×2: today and the next event. 4×2 and 4×4: today on the left, the next events on the right.
        Card(onClick = actions.openCalendar) {
            Row(Modifier.fillMaxSize()) {
                Column(Modifier.then(if (form != Form.SMALL) Modifier.width(110.dp) else Modifier.weight(1f))) {
                    Text(SimpleDateFormat("EEEE", locale).format(today.time).uppercase(locale), color = Color(0xFFE5484D), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                    Text(SimpleDateFormat("d", locale).format(today.time), color = ink.text, fontSize = 48.sp, fontWeight = FontWeight.Light)
                    if (form == Form.SMALL) {
                        Spacer(Modifier.weight(1f))
                        EventLines(events.take(1), allowed, actions, locale)
                    }
                }
                if (form != Form.SMALL) Column(Modifier.weight(1f).fillMaxSize(), verticalArrangement = Arrangement.Center) {
                    EventLines(events, allowed, actions, locale)
                }
            }
        }
        return
    }
    Card(onClick = actions.openCalendar) {
        Column(Modifier.fillMaxSize()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    SimpleDateFormat("LLLL yyyy", locale).format(today.time).replaceFirstChar { it.titlecase(locale) },
                    color = ink.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f),
                )
                if (!allowed) Text(
                    stringResource(R.string.gw_events_allow), color = ink.text.copy(alpha = 0.8f), fontSize = 13.sp, fontWeight = FontWeight.Medium,
                    modifier = Modifier.clickable(MutableInteractionSource(), null, onClick = actions.askCalendar),
                )
            }
            Spacer(Modifier.height(8.dp))
            MonthGrid(today, locale, Modifier.fillMaxWidth().weight(1f))
            if (allowed) {
                Spacer(Modifier.height(6.dp))
                if (events.isEmpty()) Text(stringResource(R.string.gw_no_events), color = ink.text.copy(alpha = 0.75f), fontSize = 13.sp)
                for (e in events) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 2.dp)) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(Color(e.color or 0xFF000000.toInt())))
                    Spacer(Modifier.size(8.dp))
                    Text(
                        (if (e.allDay) "" else SimpleDateFormat("EEE H:mm", locale).format(Date(e.begin)) + "  ") + e.title,
                        color = ink.text, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
private fun EventLines(events: List<Events.Event>, allowed: Boolean, actions: GlassActions, locale: Locale) {
    val ink = LocalInk.current
    if (!allowed) {
        Text(stringResource(R.string.gw_events_allow), color = ink.text.copy(alpha = 0.85f), fontSize = 13.sp, fontWeight = FontWeight.Medium,
            modifier = Modifier.clickable(MutableInteractionSource(), null, onClick = actions.askCalendar))
        return
    }
    if (events.isEmpty()) Text(stringResource(R.string.gw_no_events), color = ink.text.copy(alpha = 0.75f), fontSize = 13.sp)
    for (e in events) Row(verticalAlignment = Alignment.Top, modifier = Modifier.padding(vertical = 3.dp)) {
        Box(Modifier.padding(top = 3.dp).size(width = 3.dp, height = 30.dp).clip(CircleShape).background(Color(e.color or 0xFF000000.toInt())))
        Spacer(Modifier.size(8.dp))
        Column {
            Text(e.title, color = ink.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (!e.allDay) Text(SimpleDateFormat("EEE H:mm", locale).format(Date(e.begin)), color = ink.text.copy(alpha = 0.75f), fontSize = 12.sp, maxLines = 1)
        }
    }
}

@Composable
private fun MonthGrid(today: Calendar, locale: Locale, modifier: Modifier) {
    val ink = LocalInk.current
    val first = (today.clone() as Calendar).apply { set(Calendar.DAY_OF_MONTH, 1) }
    val firstDay = first.firstDayOfWeek
    val offset = (first.get(Calendar.DAY_OF_WEEK) - firstDay + 7) % 7
    val days = first.getActualMaximum(Calendar.DAY_OF_MONTH)
    val rows = (offset + days + 6) / 7
    val short = java.text.DateFormatSymbols.getInstance(locale).shortWeekdays
    val names = (0 until 7).map { short[(firstDay - 1 + it) % 7 + 1].take(2).uppercase(locale) }
    BoxWithConstraints(modifier) {
    // Days fit the card: full size on 4×4, smaller on 2×2 and 4×2.
    val cell = minOf(26.dp, maxHeight / (rows + 1) - 1.dp, maxWidth / 7 - 1.dp).coerceAtLeast(14.dp)
    val k = cell.value / 26f
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.SpaceEvenly) {
        Row(Modifier.fillMaxWidth()) {
            for (n in names) Text(n, color = ink.text.copy(alpha = 0.6f), fontSize = (11 * maxOf(k, 0.8f)).sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
        }
        for (r in 0 until rows) Row(Modifier.fillMaxWidth()) {
            for (c in 0 until 7) {
                val d = r * 7 + c - offset + 1
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    if (d in 1..days) {
                        val isToday = d == today.get(Calendar.DAY_OF_MONTH)
                        Box(
                            Modifier.size(cell).clip(CircleShape).then(if (isToday) Modifier.background(ink.text) else Modifier),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                "$d", fontSize = (13 * maxOf(k, 0.75f)).sp, fontWeight = if (isToday) FontWeight.Bold else FontWeight.Normal,
                                color = if (isToday) (if (ink.text == Color.White) Color(0xFF1B1F24) else Color.White) else ink.text,
                            )
                        }
                    }
                }
            }
        }
    }
    }
}
