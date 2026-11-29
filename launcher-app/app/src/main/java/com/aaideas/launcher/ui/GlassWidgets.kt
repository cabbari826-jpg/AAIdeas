package com.aaideas.launcher.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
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
    /** Screenshot tests: fixed content instead of live data. */
    val demo: Boolean = false,
)

/** One of the launcher's own widgets, filling its card. */
@Composable
fun GlassWidget(id: Int, actions: GlassActions, onLongPress: () -> Unit, modifier: Modifier = Modifier) {
    val kind = GlassKind.of(id) ?: return
    Box(modifier.longPress(onLongPress)) {
        when (kind) {
            GlassKind.BATTERY -> BatteryWidget(actions)
            GlassKind.PLAYER -> PlayerWidget(actions)
            GlassKind.PHOTO -> PhotoWidget(id, actions)
            GlassKind.NOTE -> NoteWidget(id, actions)
            GlassKind.SPEED -> SpeedWidget(actions)
            GlassKind.CALENDAR -> CalendarWidget(actions)
        }
    }
}

/**
 * Long press anywhere on the widget, even over its buttons or text: seen before the children
 * (Initial pass), and once it fires the rest of the touch is kept from them.
 */
fun Modifier.longPress(onLongPress: () -> Unit): Modifier = pointerInput(onLongPress) {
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
            PressGuard.at = System.currentTimeMillis()
            onLongPress()
            while (true) {
                val ev = awaitPointerEvent(PointerEventPass.Initial)
                ev.changes.forEach { it.consume() }
                if (ev.changes.none { it.pressed }) break
            }
        }
    }
}

@Composable
private fun Card(onClick: (() -> Unit)? = null, content: @Composable BoxScope.() -> Unit) {
    Box(
        Modifier.fillMaxSize().glass(WidgetShape)
            .then(if (onClick != null) Modifier.clickable(MutableInteractionSource(), null, onClick = onClick) else Modifier)
            .padding(horizontal = 20.dp, vertical = 18.dp),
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
            delay(30_000)
        }
    }
    Card {
        Column(Modifier.fillMaxSize()) {
            Title(stringResource(R.string.gw_battery), Glyphs.Bolt)
            Spacer(Modifier.weight(1f))
            // Equal columns, centred: one per device (and one to ask for headphones and watches).
            Row(Modifier.fillMaxWidth()) {
                for (it in items) Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    Ring(it.level / 100f, glyphFor(it.kind), "${it.level}%", it.name, it.charging)
                }
                if (!allowed) Box(
                    Modifier.weight(1f).clickable(MutableInteractionSource(), null, onClick = actions.askBluetooth),
                    contentAlignment = Alignment.Center,
                ) { Ring(0f, Glyphs.Bluetooth, "+", stringResource(R.string.gw_devices), false) }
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

@Composable
private fun PlayerWidget(actions: GlassActions) {
    val ink = LocalInk.current
    val m = if (actions.demo) null else Live.media
    val demo = actions.demo
    if (!demo && !Live.connected) {
        Card(onClick = actions.openAccess) {
            Column(Modifier.fillMaxSize()) {
                Title(stringResource(R.string.gw_player), Glyphs.Music)
                Spacer(Modifier.weight(1f))
                Text(stringResource(R.string.gw_player_access), color = ink.text, fontSize = 15.sp)
                Spacer(Modifier.weight(1f))
            }
        }
        return
    }
    Card {
        Column(Modifier.fillMaxSize()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(64.dp).clip(RoundedCornerShape(16.dp)).background(ink.text.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
                    val art = remember(m?.art) { m?.art?.asImageBitmap() }
                    if (art != null) Image(art, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                    else GlyphIcon(Glyphs.Music, ink.text, 28.dp)
                }
                Spacer(Modifier.size(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        if (demo) "Bayati Shiraz" else m?.title ?: stringResource(R.string.gw_nothing_playing),
                        color = ink.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    val sub = if (demo) "Alim Qasımov" else m?.artist.orEmpty()
                    if (sub.isNotEmpty()) Text(sub, color = ink.text.copy(alpha = 0.75f), fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Spacer(Modifier.weight(1f))
            val c = m?.controller?.transportControls
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                RoundButton(Glyphs.Prev, 46) { c?.skipToPrevious() }
                RoundButton(if (demo || m?.playing == true) Glyphs.Pause else Glyphs.Play, 56) { if (m?.playing == true) c?.pause() else c?.play() }
                RoundButton(Glyphs.Next, 46) { c?.skipToNext() }
            }
        }
    }
}

@Composable
fun RoundButton(glyph: androidx.compose.ui.graphics.vector.ImageVector, sizeDp: Int, onClick: () -> Unit) {
    Box(
        Modifier.size(sizeDp.dp).glass(CircleShape, extraWhite = 0.12f).clickable(MutableInteractionSource(), null, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { GlyphIcon(glyph, LocalInk.current.text, (sizeDp * 0.45f).dp) }
}

// --- Photo ------------------------------------------------------------------------------

@Composable
private fun PhotoWidget(id: Int, actions: GlassActions) {
    val context = LocalContext.current
    val ink = LocalInk.current
    var img by remember { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(id, actions.photoVersion) { img = withContext(Dispatchers.IO) { GlassStore.photo(context, id)?.asImageBitmap() } }
    val photo = img
    if (photo != null) {
        Box(Modifier.fillMaxSize().clip(WidgetShape).clickable(MutableInteractionSource(), null) { actions.pickPhoto(id) }) {
            Image(photo, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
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

@Composable
private fun NoteWidget(id: Int, actions: GlassActions) {
    val context = LocalContext.current
    val ink = LocalInk.current
    var text by remember { mutableStateOf(if (actions.demo) "Купить хлеб\nПозвонить маме в 18:00" else GlassStore.note(context, id)) }
    LaunchedEffect(text) { if (!actions.demo) { delay(400); GlassStore.saveNote(context, id, text) } }
    Card {
        Column(Modifier.fillMaxSize()) {
            Title(stringResource(R.string.gw_note), Glyphs.Pencil)
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().weight(1f)) {
                val style = TextStyle(color = ink.text, fontSize = 17.sp, lineHeight = 24.sp)
                if (text.isEmpty()) Text(stringResource(R.string.gw_note_hint), style = style.copy(color = ink.text.copy(alpha = 0.5f)))
                BasicTextField(text, { text = it }, textStyle = style, cursorBrush = SolidColor(ink.text), modifier = Modifier.fillMaxSize())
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
    LaunchedEffect(actions.demo) {
        if (actions.demo) { net = "Wi-Fi"; live = NetSpeed.Sample(2_400_000, 86_000); result = NetSpeed.Test(18, 94.6); return@LaunchedEffect }
        NetSpeed.sample()
        while (true) { delay(1000); live = NetSpeed.sample(); net = NetSpeed.network(context) }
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
                Title(stringResource(R.string.gw_speed), Glyphs.Gauge)
                Spacer(Modifier.weight(1f))
                Text(net ?: stringResource(R.string.gw_offline), color = ink.text.copy(alpha = 0.8f), fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            Spacer(Modifier.weight(1f))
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

// --- Calendar ---------------------------------------------------------------------------

@Composable
private fun CalendarWidget(actions: GlassActions) {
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
private fun MonthGrid(today: Calendar, locale: Locale, modifier: Modifier) {
    val ink = LocalInk.current
    val first = (today.clone() as Calendar).apply { set(Calendar.DAY_OF_MONTH, 1) }
    val firstDay = first.firstDayOfWeek
    val offset = (first.get(Calendar.DAY_OF_WEEK) - firstDay + 7) % 7
    val days = first.getActualMaximum(Calendar.DAY_OF_MONTH)
    val rows = (offset + days + 6) / 7
    val short = java.text.DateFormatSymbols.getInstance(locale).shortWeekdays
    val names = (0 until 7).map { short[(firstDay - 1 + it) % 7 + 1].take(2).uppercase(locale) }
    Column(modifier, verticalArrangement = Arrangement.SpaceEvenly) {
        Row(Modifier.fillMaxWidth()) {
            for (n in names) Text(n, color = ink.text.copy(alpha = 0.6f), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
        }
        for (r in 0 until rows) Row(Modifier.fillMaxWidth()) {
            for (c in 0 until 7) {
                val d = r * 7 + c - offset + 1
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    if (d in 1..days) {
                        val isToday = d == today.get(Calendar.DAY_OF_MONTH)
                        Box(
                            Modifier.size(26.dp).clip(CircleShape).then(if (isToday) Modifier.background(ink.text) else Modifier),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                "$d", fontSize = 13.sp, fontWeight = if (isToday) FontWeight.Bold else FontWeight.Normal,
                                color = if (isToday) (if (ink.text == Color.White) Color(0xFF1B1F24) else Color.White) else ink.text,
                            )
                        }
                    }
                }
            }
        }
    }
}
