@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.aaideas.launcher.ui

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.spring
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.layout.statusBarsIgnoringVisibility
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Live
import kotlinx.coroutines.delay
import java.util.Locale

/** What the island shows; the first that applies wins (a call over a timer over music…). */
sealed interface IslandContent {
    data class Call(val r: Live.Running) : IslandContent
    data class Timer(val r: Live.Running) : IslandContent
    data class Music(val m: Live.Media) : IslandContent
    data class Notice(val n: Live.Note) : IslandContent
    data class Charging(val level: Int) : IslandContent
    /** Two at once (owner, 29.11): a call or timer beside the music, in one pill. */
    data class Duo(val r: Live.Running, val call: Boolean, val m: Live.Media) : IslandContent
}

/** For screenshot tests: what to show instead of the live state. */
/** For screenshot tests: what to show instead of the live state, and a pretend camera cutout (left, top, right, bottom in dp). */
class IslandDemo(val content: IslandContent?, val expanded: Boolean?, val art: ImageBitmap? = null, val cutoutDp: List<Float>? = null)

private val IslandInk = Color.White
/** Extra tap area under the closed pill. */
private val TouchBelow = 30.dp
private val IslandBlack = Color(0xFF050506)

/**
 * The island around the front camera on the home screen: a black pill that wakes up for a call,
 * a timer, music, a new notification (for a few seconds) or when the charger goes in, and opens
 * into a big card on tap. It lives in the launcher only, so it needs no "draw over apps" right.
 */
@Composable
fun DynamicIsland(
    onOpen: (android.app.PendingIntent?) -> Unit,
    onOpenApp: (String) -> Unit,
    demo: IslandDemo? = null,
    /** Drawn in its own small window over other apps (premium): the window sits at the camera. */
    floating: Boolean = false,
    /** Whether the island shows something now (the home screen then hands it the status bar's place). */
    onShown: (Boolean) -> Unit = {},
    /** Floating only: the window must be big (open, or closing) or may wrap the pill again. */
    onBigWindow: (Boolean) -> Unit = {},
    /** Floating only: the camera cutout in screen pixels (the small window can't see it itself). */
    screenCutout: android.graphics.Rect? = null,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val density = LocalDensity.current

    // Where the camera hole is (centre and size); a centred spot near the top when there is none.
    val cut = remember(view) {
        if (floating) screenCutout
        else if (Build.VERSION.SDK_INT >= 28) view.rootWindowInsets?.displayCutout?.boundingRects?.firstOrNull() else null
    }
    // Any cutout shape: a hole (centre or side), a waterdrop or a wide notch. The pill covers it
    // fully, centred on it, and opens downwards; with no cutout it sits at the top centre.
    val fake = demo?.cutoutDp
    val cutL = fake?.get(0)?.dp ?: cut?.let { with(density) { it.left.toDp() } }
    val cutT = fake?.get(1)?.dp ?: cut?.let { with(density) { it.top.toDp() } }
    val cutR = fake?.get(2)?.dp ?: cut?.let { with(density) { it.right.toDp() } }
    val cutB = fake?.get(3)?.dp ?: cut?.let { with(density) { it.bottom.toDp() } }
    val hasCut = cutL != null && cutT != null && cutR != null && cutB != null
    val centerX: Dp? = if (hasCut) (cutL!! + cutR!!) / 2 else null
    // The hole: a box about as wide as tall is the hole itself (centred in it); a taller box runs
    // from the screen's top edge down to the hole, which is then its bottom square. The pill keeps
    // the same margin all round the hole and never touches the screen's edge (owner, 29.11:
    // «прилипает к верхнему краю»).
    val holeD: Dp
    val holeY: Dp
    if (hasCut) {
        val w = cutR!! - cutL!!; val h = cutB!! - cutT!!
        holeD = minOf(w, h).coerceIn(16.dp, 28.dp)
        holeY = if (h > w * 1.3f) cutB - w / 2 else (cutT + cutB) / 2
    } else { holeD = 22.dp; holeY = 24.dp }
    val pillTop: Dp = maxOf(holeY - holeD / 2 - HolePad, 8.dp)
    val pillH: Dp = maxOf(holeY + holeD / 2 + HolePad - pillTop, holeD + HolePad * 2)
    val camH: Dp = pillH - 8.dp
    val camW: Dp = if (hasCut) (cutR!! - cutL!!) else 0.dp
    val screenW = with(density) { view.width.toDp() }.takeIf { it > 0.dp } ?: 412.dp
    val camAt = when { centerX == null -> 0; centerX < screenW / 3 -> -1; centerX > screenW * 2 / 3 -> 1; else -> 0 }

    // Charging: shown for a few seconds after the charger goes in.
    var chargingShownUntil by remember { mutableLongStateOf(0L) }
    var level by remember { mutableIntStateOf(0) }
    DisposableEffect(demo) {
        if (demo != null) return@DisposableEffect onDispose { }
        val r = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                if (i.action == Intent.ACTION_POWER_CONNECTED) chargingShownUntil = System.currentTimeMillis() + 4000
                if (i.action == Intent.ACTION_POWER_DISCONNECTED) chargingShownUntil = 0
                if (i.action == Intent.ACTION_BATTERY_CHANGED) level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 / maxOf(1, i.getIntExtra(BatteryManager.EXTRA_SCALE, 100))
            }
        }
        context.registerReceiver(r, IntentFilter().apply {
            addAction(Intent.ACTION_POWER_CONNECTED); addAction(Intent.ACTION_POWER_DISCONNECTED); addAction(Intent.ACTION_BATTERY_CHANGED)
        })
        onDispose { runCatching { context.unregisterReceiver(r) } }
    }
    // A new notification is shown for 5 seconds.
    var noticeKey by remember { mutableStateOf<String?>(null) }
    val latest = Live.latest
    LaunchedEffect(latest?.key, latest?.at) {
        if (latest == null || System.currentTimeMillis() - latest.at > 10_000) { noticeKey = null; return@LaunchedEffect }
        noticeKey = latest.key; delay(5000); noticeKey = null
    }
    var tick by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        var n = 0
        while (true) {
            delay(1000); tick = System.currentTimeMillis()
            // Every few seconds, with music shown: is it still what plays? (A missed update left
            // the island on a song that had stopped, owner 29.11.)
            if (demo == null && Live.media != null && n++ % 3 == 2) Live.check(context)
        }
    }

    var expanded by remember { mutableStateOf(false) }
    val live: IslandContent? = demo?.content ?: when {
        // Over other apps the launcher's own island takes over on the home screen.
        floating && Live.launcherVisible -> null
        (Live.call ?: Live.timer) != null && Live.media != null && (Live.media!!.playing || expanded) ->
            IslandContent.Duo(Live.call ?: Live.timer!!, Live.call != null, Live.media!!)
        Live.call != null -> IslandContent.Call(Live.call!!)
        Live.timer != null -> IslandContent.Timer(Live.timer!!)
        // While it is open the player stays, even when the track pauses or buffers after a seek
        // (owner, 29.11: «островок скрывается сразу, когда передвигаю медиа по таймлайну»).
        Live.media != null && (Live.media!!.playing || expanded || demo?.expanded == true) -> IslandContent.Music(Live.media!!)
        noticeKey != null && latest != null -> IslandContent.Notice(latest)
        tick < chargingShownUntil -> IslandContent.Charging(level)
        else -> null
    }
    // A gap of a moment (the next track loading, a seek) keeps the island as it is instead of
    // closing it and growing it again (owner, 29.11: «при смене песни… с очень маленького размера»).
    var held by remember { mutableStateOf<IslandContent?>(null) }
    LaunchedEffect(live) { if (live != null) held = live else { if (held is IslandContent.Music) delay(2500); held = null } }
    val kept = held
    val content: IslandContent? = live ?: when {
        kept is IslandContent.Music -> Live.media?.let { IslandContent.Music(it) } ?: kept
        else -> kept
    }
    val shown = content != null
    LaunchedEffect(shown) { onShown(shown) }
    val open = demo?.expanded ?: expanded
    if (content == null && expanded) expanded = false
    if (floating) {
        // A tap outside the island window closes it; so does leaving it alone for a while.
        LaunchedEffect(Live.outsideTaps) { expanded = false }
        LaunchedEffect(expanded, IslandPoke.at) { if (expanded) { delay(8000); expanded = false } }
        // The window keeps one size while the island opens or closes: resizing a window on every
        // frame of the animation made it stutter (owner, 29.11: «скрипучая»). It grows before
        // opening and wraps the pill again once closing has finished.
        var big by remember { mutableStateOf(false) }
        LaunchedEffect(expanded) {
            if (expanded) { big = true; onBigWindow(true) } else if (big) { delay(600); big = false; onBigWindow(false) }
        }
        Box(
            // Around the open card the window is still ours: a tap there closes it, as a tap outside does.
            (if (big) Modifier.fillMaxSize().clickable(MutableInteractionSource(), null) { expanded = false } else Modifier).padding(top = pillTop),
            contentAlignment = Alignment.TopCenter,
        ) {
            AnimatedVisibility(visible = content != null, enter = IslandEnter, exit = IslandExit) {
                val width = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp.dp - 24.dp
                val shape = RoundedCornerShape(if (open) 34.dp else (camH + 8.dp) / 2)
                Box(Modifier.clickable(MutableInteractionSource(), null) { expanded = !expanded }.padding(bottom = if (open) 0.dp else TouchBelow)) {
                Morph(open, width, (camH + 8.dp) / 2) { o ->
                    if (content != null) {
                        if (o) Expanded(content, tick, null, onOpen, onOpenApp, close = { expanded = false })
                        else Compact(content, tick, camH, null, camW)
                    }
                }
                }
            }
        }
        return
    }

    if (open && demo?.expanded == null) Box(Modifier.fillMaxSize().clickable(MutableInteractionSource(), null) { expanded = false })

    Box(Modifier.fillMaxWidth().padding(top = pillTop)) {
        val align = if (centerX == null) Modifier.align(Alignment.TopCenter) else Modifier
        AnimatedVisibility(
            visible = content != null,
            enter = IslandEnter,
            exit = IslandExit,
            modifier = align.then(if (centerX != null) Modifier.fillMaxWidth() else Modifier),
        ) {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                val shape = RoundedCornerShape(if (open) 34.dp else (camH + 8.dp) / 2)
                // The status bar sits over the camera on many phones and takes taps there, so the
                // closed pill also answers taps just below it (owner, 29.11: «нажимаю — не реагирует»).
                Box(
                    Modifier
                        .then(
                            if (centerX == null || open) Modifier
                            else when (camAt) {
                                // Side hole: the pill starts (or ends) at the hole, the hole inside its end.
                                -1 -> Modifier.offset(x = centerX - 10.dp - camGap(camH, camW) / 2 - screenW / 2 + compactWidth(camH, camW) / 2)
                                1 -> Modifier.offset(x = centerX + 10.dp + camGap(camH, camW) / 2 - screenW / 2 - compactWidth(camH, camW) / 2)
                                else -> Modifier.offset(x = centerX - screenW / 2)
                            },
                        )
                        .clickable(MutableInteractionSource(), null) { if (demo?.expanded == null) expanded = !expanded }
                        .padding(bottom = if (open) 0.dp else TouchBelow),
                ) {
                Morph(open, screenW - 24.dp, (camH + 8.dp) / 2) { o ->
                    if (content != null) {
                        if (o) Expanded(content, tick, demo?.art, onOpen, onOpenApp, close = { expanded = false })
                        else Compact(content, tick, camH, demo?.art, camW, camAt)
                    }
                }
                }
            }
        }
    }
}

/**
 * The island's motion, quick and springy like the system's own (owner, 29.11: it grew «очень
 * медленно… смешно»): about 250–300 ms, a slight overshoot, out of and back into the camera.
 */
private val IslandSpring = spring<androidx.compose.ui.unit.IntSize>(dampingRatio = 0.82f, stiffness = 1400f)
private val IslandEnter = fadeIn(androidx.compose.animation.core.tween(120)) +
    scaleIn(spring(dampingRatio = 0.7f, stiffness = 1400f), initialScale = 0.3f, transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 0f))
private val IslandExit = fadeOut(androidx.compose.animation.core.tween(140)) +
    scaleOut(spring(stiffness = 1800f), targetScale = 0.3f, transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 0f))

/**
 * One black shape that morphs between the pill and the open card (owner, 29.11: closing looked
 * like the island «заново вырисовывается»): its size springs from one to the other around the
 * centre, the corners round off with it, and the contents cross-fade inside.
 */
@Composable
private fun Morph(open: Boolean, openWidth: Dp, pillCorner: Dp, body: @Composable (Boolean) -> Unit) {
    val corner by androidx.compose.animation.core.animateDpAsState(if (open) 34.dp else pillCorner, spring(dampingRatio = 0.82f, stiffness = 1400f), label = "corner")
    val shape = RoundedCornerShape(corner)
    androidx.compose.animation.AnimatedContent(
        targetState = open,
        transitionSpec = {
            (fadeIn(androidx.compose.animation.core.tween(160, delayMillis = 70)) togetherWith fadeOut(androidx.compose.animation.core.tween(80)))
                .using(androidx.compose.animation.SizeTransform(clip = true) { _, _ -> IslandSpring })
        },
        contentAlignment = Alignment.TopCenter,
        modifier = Modifier.clip(shape).background(IslandBlack)
            .border(1.dp, Brush.linearGradient(listOf(Color.White.copy(alpha = 0.28f), Color.White.copy(alpha = 0.06f), Color.White.copy(alpha = 0.16f))), shape),
        label = "island",
    ) { o -> Box(if (o) Modifier.width(openWidth) else Modifier) { body(o) } }
}

/** The last touch inside the open island: it stays open while it is being used. */
private object IslandPoke { var at by mutableLongStateOf(0L) }

private fun clock(ms: Long): String {
    val s = (ms / 1000).coerceAtLeast(0)
    return if (s >= 3600) "%d:%02d:%02d".format(Locale.US, s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(Locale.US, s / 60, s % 60)
}

private fun runningText(r: Live.Running, now: Long): String = when {
    // Apps that draw their own stopwatch (no system chronometer): the time they write, as they update it.
    r.base <= 0 -> Regex("\\d{1,2}:\\d{2}(:\\d{2})?([.,]\\d{1,2})?").find(r.title + " " + r.text)?.value ?: "●"
    r.down -> clock(r.base - now)
    else -> clock(now - r.base)
}

/**
 * The small pill: something on the left, the camera in the middle, something on the right. The
 * left and right things sit in squares as tall as the pill less [Inset] on each side, so the
 * cover is the same distance from the pill's top, bottom and end (studio rule: symmetry).
 */
@Composable
private fun Compact(c: IslandContent, now: Long, camH: Dp, demoArt: ImageBitmap?, camW: Dp = 0.dp, camAt: Int = 0) {
    val side = camH + 8.dp
    val slot = side - Inset * 2
    Row(
        Modifier.height(side).padding(horizontal = Inset),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val gap = camGap(camH, camW)
        // A hole near the left or right edge sits at that end of the pill; otherwise in the middle.
        if (camAt < 0) Spacer(Modifier.width(gap))
        Box(Modifier.width(SideW), contentAlignment = Alignment.CenterStart) {
            Box(Modifier.size(slot), contentAlignment = Alignment.Center) {
                when (c) {
                    is IslandContent.Call -> Dot(Color(0xFF34C759), Glyphs.Phone)
                    is IslandContent.Timer -> Dot(Color(0xFFFF9F0A), Glyphs.Timer)
                    is IslandContent.Music -> Art(demoArt ?: remember(c.m.art) { c.m.art?.asImageBitmap() }, slot)
                    is IslandContent.Duo -> Art(demoArt ?: remember(c.m.art) { c.m.art?.asImageBitmap() }, slot)
                    is IslandContent.Notice -> NoticeIcon(c.n, slot)
                    is IslandContent.Charging -> GlyphIcon(Glyphs.Bolt, Color(0xFF34C759), 18.dp)
                }
            }
        }
        Spacer(Modifier.width(if (camAt == 0) gap else 12.dp)) // the camera (a wide waterdrop needs more room)
        Box(Modifier.width(SideW), contentAlignment = Alignment.CenterEnd) {
            when (c) {
                is IslandContent.Call -> Text(runningText(c.r, now), color = Color(0xFF34C759), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(end = 4.dp))
                is IslandContent.Timer -> Text(runningText(c.r, now), color = Color(0xFFFF9F0A), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(end = 4.dp))
                is IslandContent.Music -> Box(Modifier.size(slot), contentAlignment = Alignment.Center) { Bars(c.m.playing || demoArt != null, c.m.pkg) }
                is IslandContent.Duo -> Text(runningText(c.r, now), color = if (c.call) Color(0xFF34C759) else Color(0xFFFF9F0A), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false, modifier = Modifier.padding(end = 4.dp))
                is IslandContent.Notice -> Box(Modifier.size(slot), contentAlignment = Alignment.Center) { Box(Modifier.size(8.dp).clip(CircleShape).background(Color(0xFF0A84FF))) }
                is IslandContent.Charging -> Text("${c.level}%", color = Color(0xFF34C759), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(end = 4.dp))
            }
        }
        if (camAt > 0) Spacer(Modifier.width(gap))
    }
}

/** Margin between the pill's edge and what is inside it, the same on every side. */
private val Inset = 6.dp
/** Margin between the camera hole and the pill around it. */
private val HolePad = 7.dp
private val SideW = 52.dp

/** Width of the closed pill: two sides, the camera gap (side holes: 12 dp between the sides), the inset at each end. */
private fun compactWidth(camH: Dp, camW: Dp): Dp = SideW * 2 + Inset * 2 + 12.dp + camGap(camH, camW)

private fun camGap(camH: Dp, camW: Dp): Dp = maxOf(camH + 18.dp, camW + 12.dp)

@Composable
private fun Dot(color: Color, glyph: androidx.compose.ui.graphics.vector.ImageVector) {
    Box(Modifier.size(24.dp).clip(CircleShape).background(color), contentAlignment = Alignment.Center) { GlyphIcon(glyph, Color.White, 14.dp) }
}

@Composable
private fun Art(img: ImageBitmap?, size: Dp) {
    Box(Modifier.size(size).clip(CircleShape).background(Color.White.copy(alpha = 0.15f)), contentAlignment = Alignment.Center) {
        // A new cover fades in over the old one; the island itself keeps its size.
        androidx.compose.animation.Crossfade(img, label = "art") { a ->
            if (a != null) Image(a, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            else Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { GlyphIcon(Glyphs.Music, IslandInk, size * 0.6f) }
        }
    }
}

@Composable
private fun NoticeIcon(n: Live.Note, size: Dp) {
    val context = LocalContext.current
    val img = remember(n.key) {
        runCatching { context.packageManager.getApplicationIcon(n.pkg).toBitmap(96, 96).asImageBitmap() }.getOrNull()
    }
    if (img != null) Image(img, null, modifier = Modifier.size(size).clip(RoundedCornerShape(30)))
    else Box(Modifier.size(size).clip(CircleShape).background(Color(0xFF0A84FF)))
}

/** Four little bars that move while music plays. */
@Composable
private fun Bars(playing: Boolean, pkg: String = "") {
    // The playing app's colours, one per bar (studio rule: the same palette everywhere); lavender when unknown.
    val colors = LocalAppPalette.current(pkg)?.duo?.colors?.map { androidx.compose.ui.graphics.lerp(it, Color.White, 0.25f) } ?: listOf(Color(0xFF8E8CF8))
    var t by remember { mutableLongStateOf(0L) }
    LaunchedEffect(playing) { while (playing) { delay(120); t++ } }
    Canvas(Modifier.size(width = 22.dp, height = 16.dp)) {
        val w = size.width / 7
        for (i in 0 until 4) {
            val phase = ((t + i * 3) % 8) / 8f
            val h = if (playing) size.height * (0.3f + 0.7f * kotlin.math.abs(kotlin.math.sin(phase * Math.PI.toFloat() + i))) else size.height * 0.3f
            val x = w * (i * 2) + w / 2
            drawLine(colors[i % colors.size], Offset(x, size.height / 2 - h / 2), Offset(x, size.height / 2 + h / 2), strokeWidth = w, cap = StrokeCap.Round)
        }
    }
}

/** The open island: a big card with the details and buttons. */
@Composable
private fun Expanded(
    c: IslandContent, now: Long, demoArt: ImageBitmap?,
    onOpen: (android.app.PendingIntent?) -> Unit, onOpenApp: (String) -> Unit, close: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 20.dp)) {
        when (c) {
            is IslandContent.Music -> MusicBlock(c.m, demoArt, onOpenApp, close)
            is IslandContent.Duo -> {
                val color = if (c.call) Color(0xFF34C759) else Color(0xFFFF9F0A)
                val glyph = if (c.call) Glyphs.Phone else Glyphs.Timer
                val name = c.r.title.ifEmpty { stringResource(if (c.call) R.string.island_call else R.string.island_timer) }
                BigRow(color, glyph, name, runningText(c.r, now)) { close(); onOpen(c.r.open) }
                Spacer(Modifier.height(14.dp))
                Box(Modifier.fillMaxWidth().height(1.dp).background(Color.White.copy(alpha = 0.12f)))
                Spacer(Modifier.height(14.dp))
                MusicBlock(c.m, demoArt, onOpenApp, close)
            }
            is IslandContent.Call -> BigRow(Color(0xFF34C759), Glyphs.Phone, c.r.title.ifEmpty { stringResource(R.string.island_call) }, runningText(c.r, now)) { close(); onOpen(c.r.open) }
            is IslandContent.Timer -> BigRow(Color(0xFFFF9F0A), Glyphs.Timer, c.r.title.ifEmpty { stringResource(R.string.island_timer) }, runningText(c.r, now)) { close(); onOpen(c.r.open) }
            is IslandContent.Notice -> Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.clickable(MutableInteractionSource(), null) { close(); Live.dismissLatest(); onOpen(c.n.open) },
            ) {
                NoticeIcon(c.n, 44.dp)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(c.n.title, color = IslandInk, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (c.n.text.isNotEmpty()) Text(c.n.text, color = IslandInk.copy(alpha = 0.75f), fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            is IslandContent.Charging -> Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(54.dp), contentAlignment = Alignment.Center) {
                    Canvas(Modifier.fillMaxSize()) {
                        val w = 4.dp.toPx()
                        drawArc(Color.White.copy(alpha = 0.2f), 0f, 360f, false, Offset(w / 2, w / 2), androidx.compose.ui.geometry.Size(size.width - w, size.height - w), style = Stroke(w))
                        drawArc(Color(0xFF34C759), -90f, 3.6f * c.level, false, Offset(w / 2, w / 2), androidx.compose.ui.geometry.Size(size.width - w, size.height - w), style = Stroke(w, cap = StrokeCap.Round))
                    }
                    GlyphIcon(Glyphs.Bolt, Color(0xFF34C759), 22.dp)
                }
                Spacer(Modifier.width(16.dp))
                Column {
                    Text(stringResource(R.string.island_charging), color = IslandInk, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    Text("${c.level}%", color = Color(0xFF34C759), fontSize = 28.sp, fontWeight = FontWeight.Light)
                }
            }
        }
    }
}

/** The music part of the open island: cover, title, the bar and the buttons. */
@Composable
private fun MusicBlock(m: Live.Media, demoArt: ImageBitmap?, onOpenApp: (String) -> Unit, close: () -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable(MutableInteractionSource(), null) { close(); onOpenApp(m.pkg) }) {
            Art(demoArt ?: remember(m.art) { m.art?.asImageBitmap() }, 60.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(m.title, color = IslandInk, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (m.artist.isNotEmpty()) Text(m.artist, color = IslandInk.copy(alpha = 0.7f), fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Bars(m.playing, m.pkg)
        }
        Spacer(Modifier.height(14.dp))
        SeekBar(m)
        Spacer(Modifier.height(10.dp))
        val t = m.controller?.transportControls
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
            IslandButton(Glyphs.Prev, 44) { IslandPoke.at = android.os.SystemClock.elapsedRealtime(); t?.skipToPrevious() }
            IslandButton(if (m.playing) Glyphs.Pause else Glyphs.Play, 54) { IslandPoke.at = android.os.SystemClock.elapsedRealtime(); if (m.playing) t?.pause() else t?.play() }
            IslandButton(Glyphs.Next, 44) { IslandPoke.at = android.os.SystemClock.elapsedRealtime(); t?.skipToNext() }
        }
    }
}

/**
 * How far the track has gone, with the times at both ends; tap or drag along it to jump.
 * Hidden when the app doesn't say how long the track is.
 */
@Composable
private fun SeekBar(m: Live.Media) {
    fun poke() { IslandPoke.at = android.os.SystemClock.elapsedRealtime() }
    if (m.duration <= 0) return
    var now by remember { mutableLongStateOf(android.os.SystemClock.elapsedRealtime()) }
    LaunchedEffect(m.playing, m) { while (m.playing) { now = android.os.SystemClock.elapsedRealtime(); delay(500) } }
    var dragging by remember { mutableStateOf<Float?>(null) }
    val p = dragging ?: (m.positionAt(now).toFloat() / m.duration).coerceIn(0f, 1f)
    val seek = { f: Float -> m.controller?.transportControls?.seekTo((f.coerceIn(0f, 1f) * m.duration).toLong()) }
    val colors = LocalAppPalette.current(m.pkg)?.duo?.colors?.map { androidx.compose.ui.graphics.lerp(it, Color.White, 0.3f) }
    Column {
        Canvas(
            Modifier.fillMaxWidth().height(28.dp)
                .pointerInput(m.duration) {
                    detectTapGestures { o -> poke(); seek(o.x / size.width) }
                }
                .pointerInput(m.duration) {
                    detectHorizontalDragGestures(
                        onDragStart = { o -> poke(); dragging = (o.x / size.width).coerceIn(0f, 1f) },
                        onDragEnd = { poke(); dragging?.let { seek(it) }; dragging = null },
                        onDragCancel = { dragging = null },
                    ) { change, _ -> change.consume(); dragging = (change.position.x / size.width).coerceIn(0f, 1f) }
                },
        ) {
            val y = size.height / 2
            val h = (if (dragging != null) 8.dp else 6.dp).toPx()
            drawLine(Color.White.copy(alpha = 0.2f), Offset(h / 2, y), Offset(size.width - h / 2, y), strokeWidth = h, cap = StrokeCap.Round)
            val end = h / 2 + (size.width - h) * p
            val brush = if (colors != null && colors.size > 1) Brush.horizontalGradient(colors) else androidx.compose.ui.graphics.SolidColor(colors?.firstOrNull() ?: IslandInk)
            drawLine(brush, Offset(h / 2, y), Offset(end, y), strokeWidth = h, cap = StrokeCap.Round)
            drawCircle(IslandInk, radius = h * 1.1f, center = Offset(end, y))
        }
        Row(Modifier.fillMaxWidth()) {
            Text(clock((p * m.duration).toLong()), color = IslandInk.copy(alpha = 0.7f), fontSize = 12.sp, modifier = Modifier.weight(1f))
            Text("-" + clock(((1 - p) * m.duration).toLong()), color = IslandInk.copy(alpha = 0.7f), fontSize = 12.sp)
        }
    }
}

@Composable
private fun BigRow(color: Color, glyph: androidx.compose.ui.graphics.vector.ImageVector, title: String, time: String, onClick: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable(MutableInteractionSource(), null, onClick = onClick)) {
        Box(Modifier.size(48.dp).clip(CircleShape).background(color), contentAlignment = Alignment.Center) { GlyphIcon(glyph, Color.White, 24.dp) }
        Spacer(Modifier.width(14.dp))
        Text(title, color = IslandInk, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Text(time, color = color, fontSize = 30.sp, fontWeight = FontWeight.Light)
    }
}

@Composable
private fun IslandButton(glyph: androidx.compose.ui.graphics.vector.ImageVector, sizeDp: Int, onClick: () -> Unit) {
    Box(
        Modifier.size(sizeDp.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.14f)).clickable(MutableInteractionSource(), null, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { GlyphIcon(glyph, IslandInk, (sizeDp * 0.45f).dp) }
}

/**
 * The time and the battery beside the island, while the island takes the status bar's place on
 * the home screen (Android's own status bar would swallow every tap on the island).
 */
@Composable
fun IslandStatus(now: Long, darkText: Boolean) {
    val context = LocalContext.current
    val color = if (darkText) Color(0xFF1B1F24) else Color.White
    var battery by remember { mutableStateOf(com.aaideas.launcher.data.Batteries.phone(context, "")) }
    LaunchedEffect(now / 60_000) { battery = com.aaideas.launcher.data.Batteries.phone(context, "") }
    val time = remember(now / 60_000) { java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(now)) }
    Row(
        Modifier.fillMaxWidth()
            .windowInsetsTopHeight(androidx.compose.foundation.layout.WindowInsets.statusBarsIgnoringVisibility)
            .padding(horizontal = 26.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(time, color = color, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.weight(1f))
        if (battery.charging) GlyphIcon(Glyphs.Bolt, color, 14.dp)
        Text("${battery.level}%", color = color, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
    }
}
