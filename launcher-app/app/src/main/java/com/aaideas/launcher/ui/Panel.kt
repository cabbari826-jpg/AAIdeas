package com.aaideas.launcher.ui

import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.Typeface
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.res.ResourcesCompat
import com.aaideas.launcher.R
import com.aaideas.launcher.data.Batteries
import com.aaideas.launcher.data.WidgetOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.util.Calendar
import java.util.TimeZone

/**
 * The clock panel: everything the status bar shows, gathered on one glass card. Left: a plain
 * dial with Arabic numerals and a ticking second hand. Right, above: a second clock for another
 * city. Right, below: phone and headphone charge, and Wi‑Fi, Bluetooth and mobile data, each
 * opening Android's own switch for it (apps may not flip them silently since Android 10).
 */
@Composable
internal fun PanelWidget(id: Int, actions: GlassActions) {
    val context = LocalContext.current
    val ink = LocalInk.current
    val demo = actions.demo
    val frozen = LocalFrozenTime.current
    var now by remember { mutableLongStateOf(frozen ?: System.currentTimeMillis()) }
    if (frozen == null) LaunchedEffect(Unit) {
        while (true) { now = System.currentTimeMillis(); delay(1000 - now % 1000) }
    }
    WidgetOptions.version
    val zoneId = (if (demo) null else WidgetOptions.get(context, id)) ?: "Europe/Istanbul"
    val zone = remember(zoneId) { TimeZone.getTimeZone(zoneId) }
    var state by remember { mutableStateOf(PanelState.DEMO) }
    val phoneName = stringResource(R.string.gw_phone)
    if (!demo) LaunchedEffect(Unit) {
        while (true) { state = withContext(Dispatchers.IO) { PanelState.read(context, phoneName) }; delay(5_000) }
    }
    val big = LocalForm.current == Form.LARGE
    val open = { intent: Intent -> runCatching { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }; Unit }
    // A light grey veil, as on the player: white figures stay readable over bright clouds.
    Card(tint = Color(0xFF2B2E33), tintScale = 0.3f) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            if (!big) {
                val dial = minOf(maxHeight, maxWidth * 0.48f)
                Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(dial).fillMaxHeight(), contentAlignment = Alignment.Center) {
                        PlainDial(now, TimeZone.getDefault(), dial, numerals = true, seconds = true)
                    }
                    Spacer(Modifier.width(14.dp))
                    Strip(vertical = true)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f).fillMaxHeight()) {
                        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.CenterStart) { SecondCity(now, zone, 52.dp, stacked = false) }
                        Strip(vertical = false)
                        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { Status(state, 32.dp, open) }
                    }
                }
            } else {
                // 4×4: the two clocks side by side above, everything else in one row below.
                val dial = minOf(maxWidth * 0.6f, maxHeight * 0.68f)
                Column(Modifier.fillMaxSize()) {
                    Row(Modifier.weight(1f).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.width(dial).fillMaxHeight(), contentAlignment = Alignment.Center) {
                            PlainDial(now, TimeZone.getDefault(), dial, numerals = true, seconds = true)
                        }
                        Spacer(Modifier.width(14.dp))
                        Strip(vertical = true)
                        Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.Center) { SecondCity(now, zone, 64.dp, stacked = true) }
                    }
                    Spacer(Modifier.height(12.dp))
                    Strip(vertical = false)
                    Spacer(Modifier.height(14.dp))
                    Status(state, 46.dp, open)
                }
            }
        }
    }
}

/** The see-through strip between the parts: brightest in the middle, fading out at its ends. */
@Composable
private fun Strip(vertical: Boolean) {
    val ink = LocalInk.current
    val fade = listOf(ink.text.copy(alpha = 0f), ink.text.copy(alpha = 0.32f), ink.text.copy(alpha = 0f))
    val m = if (vertical) Modifier.width(1.5.dp).fillMaxHeight(0.86f) else Modifier.height(1.5.dp).fillMaxWidth()
    Box(m.background(if (vertical) Brush.verticalGradient(fade) else Brush.horizontalGradient(fade)))
}

@Composable
private fun SecondCity(now: Long, zone: TimeZone, size: Dp, stacked: Boolean) {
    val ink = LocalInk.current
    val cal = Calendar.getInstance(zone).apply { timeInMillis = now }
    val diff = (zone.getOffset(now) - TimeZone.getDefault().getOffset(now)) / 60_000
    val diffText = when {
        diff == 0 -> "±0"
        diff % 60 == 0 -> (if (diff > 0) "+" else "−") + "${kotlin.math.abs(diff) / 60} h"
        else -> (if (diff > 0) "+" else "−") + "%d:%02d".format(kotlin.math.abs(diff) / 60, kotlin.math.abs(diff) % 60)
    }
    val text = @Composable { center: Boolean ->
        Column(horizontalAlignment = if (center) Alignment.CenterHorizontally else Alignment.Start) {
            Text(cityName(zone.id), color = ink.text.copy(alpha = 0.78f), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("%02d:%02d".format(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)), color = ink.text, fontSize = 24.sp, fontWeight = FontWeight.Medium, maxLines = 1, softWrap = false)
            Text(diffText, color = ink.text.copy(alpha = 0.6f), fontSize = 12.sp)
        }
    }
    if (stacked) Column(horizontalAlignment = Alignment.CenterHorizontally) {
        PlainDial(now, zone, size, numerals = false, seconds = false)
        Spacer(Modifier.height(10.dp))
        text(true)
    } else Row(verticalAlignment = Alignment.CenterVertically) {
        PlainDial(now, zone, size, numerals = false, seconds = false)
        Spacer(Modifier.width(12.dp))
        text(false)
    }
}

private fun cityName(id: String) = id.substringAfterLast('/').replace('_', ' ')

/** What the status bar would say, read every few seconds. */
private class PanelState(val phone: Int, val charging: Boolean, val buds: Int?, val wifi: Boolean, val bt: Boolean, val data: Boolean) {
    companion object {
        val DEMO = PanelState(82, false, 64, wifi = true, bt = true, data = false)
        fun read(c: Context, phoneName: String): PanelState {
            val phone = runCatching { Batteries.phone(c, phoneName) }.getOrNull()
            val buds = runCatching { Batteries.devices(c).firstOrNull { it.level >= 0 }?.level }.getOrNull()
            val wifi = runCatching { c.getSystemService(WifiManager::class.java).isWifiEnabled }.getOrDefault(false)
            val bt = runCatching { c.getSystemService(BluetoothManager::class.java).adapter?.isEnabled == true }.getOrDefault(false)
            val data = runCatching {
                val cm = c.getSystemService(ConnectivityManager::class.java)
                cm.getNetworkCapabilities(cm.activeNetwork)?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true
            }.getOrDefault(false)
            return PanelState(phone?.level ?: -1, phone?.charging == true, buds, wifi, bt, data)
        }
    }
}

@Composable
private fun Status(s: PanelState, chip: Dp, open: (Intent) -> Unit) {
    val panel = { action: String, fallback: String -> Intent(if (Build.VERSION.SDK_INT >= 29) action else fallback) }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Charge(Glyphs.Phone, s.phone, s.charging, chip) { open(Intent(Intent.ACTION_POWER_USAGE_SUMMARY)) }
        Charge(Glyphs.Headphones, s.buds ?: -1, false, chip) { open(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) }
        Toggle(Glyphs.Wifi, s.wifi, chip) { open(panel(Settings.Panel.ACTION_WIFI, Settings.ACTION_WIFI_SETTINGS)) }
        Toggle(Glyphs.Bluetooth, s.bt, chip) { open(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) }
        Toggle(Glyphs.Signal, s.data, chip) { open(panel(Settings.Panel.ACTION_INTERNET_CONNECTIVITY, Settings.ACTION_WIRELESS_SETTINGS)) }
    }
}

/** A small charge ring with the device inside and the percentage under it. */
@Composable
private fun Charge(glyph: androidx.compose.ui.graphics.vector.ImageVector, level: Int, charging: Boolean, size: Dp, onClick: () -> Unit) {
    val ink = LocalInk.current
    Column(Modifier.clickable(MutableInteractionSource(), null, onClick = onClick), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(size), contentAlignment = Alignment.Center) {
            Canvas(Modifier.fillMaxSize()) {
                val w = 2.5.dp.toPx()
                val tl = Offset(w / 2, w / 2); val sz = Size(this.size.width - w, this.size.height - w)
                drawArc(ink.text.copy(alpha = 0.2f), 0f, 360f, false, tl, sz, style = Stroke(w))
                val c = when { charging -> Color(0xFF34C759); level in 0..20 -> Color(0xFFFF453A); else -> ink.text }
                if (level > 0) drawArc(c, -90f, 3.6f * level, false, tl, sz, style = Stroke(w, cap = StrokeCap.Round))
            }
            GlyphIcon(glyph, ink.text, size * 0.46f)
        }
        Text(if (level >= 0) "$level%" else "—", color = ink.text, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 3.dp))
    }
}

/** On: a light filled circle with a dark sign; off: clear glass with a thin outline. */
@Composable
private fun Toggle(glyph: androidx.compose.ui.graphics.vector.ImageVector, on: Boolean, size: Dp, onClick: () -> Unit) {
    val ink = LocalInk.current
    val lightInk = ink.text.red + ink.text.green + ink.text.blue > 1.5f
    val fillOn = if (lightInk) Color.White.copy(alpha = 0.92f) else Color(0xFF1B1F24).copy(alpha = 0.85f)
    val signOn = if (lightInk) Color(0xFF1B1F24) else Color.White
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            Modifier.size(size).clip(CircleShape)
                .background(if (on) fillOn else ink.text.copy(alpha = 0.12f))
                .clickable(onClick = onClick),
            contentAlignment = Alignment.Center,
        ) { GlyphIcon(glyph, if (on) signOn else ink.text.copy(alpha = 0.85f), size * 0.5f) }
        // Same height as the percentages under the rings, so every circle sits on one line.
        Text(" ", fontSize = 11.sp, modifier = Modifier.padding(top = 3.dp))
    }
}

/**
 * A plain dial in the text colour: Arabic numerals (or just marks when small), hour and minute
 * hands, and a second hand that steps once a second in the wallpaper's own colour.
 */
@Composable
private fun PlainDial(now: Long, zone: TimeZone, size: Dp, numerals: Boolean, seconds: Boolean) {
    val context = LocalContext.current
    val ink = LocalInk.current
    val face = remember { runCatching { ResourcesCompat.getFont(context, R.font.clock_onest) }.getOrNull() ?: Typeface.DEFAULT_BOLD }
    val backdrop = LocalBackdrop.current
    val accent = remember(backdrop.blurred) { wallColors(backdrop.blurred, true).first }
    val second = lerpWarm(accent)
    Canvas(Modifier.size(size)) {
        val cal = Calendar.getInstance(zone).apply { timeInMillis = now }
        val h = cal.get(Calendar.HOUR) + cal.get(Calendar.MINUTE) / 60f
        val m = cal.get(Calendar.MINUTE) + cal.get(Calendar.SECOND) / 60f
        val s = cal.get(Calendar.SECOND).toFloat()
        val r = this.size.minDimension / 2f
        val c = center
        val shade = ink.shadow
        // Minute marks, hours a little longer.
        for (i in 0 until 60) {
            val hour = i % 5 == 0
            if (!hour && !numerals) continue
            val a = Math.toRadians(i * 6.0)
            val r1 = r * (if (hour) 0.86f else 0.9f); val r2 = r * 0.96f
            drawLine(ink.text.copy(alpha = if (hour) 0.9f else 0.4f),
                Offset(c.x + r1 * kotlin.math.sin(a).toFloat(), c.y - r1 * kotlin.math.cos(a).toFloat()),
                Offset(c.x + r2 * kotlin.math.sin(a).toFloat(), c.y - r2 * kotlin.math.cos(a).toFloat()),
                strokeWidth = r * (if (hour) 0.035f else 0.015f), cap = StrokeCap.Round)
        }
        if (numerals) {
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = face; textSize = r * 0.22f; color = ink.text.toArgb(); textAlign = Paint.Align.CENTER; setShadowLayer(r * 0.03f, 0f, r * 0.01f, shade.toArgb()) }
            val fm = paint.fontMetrics
            for (n in 1..12) {
                val a = Math.toRadians(n * 30.0)
                val rr = r * 0.68f
                drawContext.canvas.nativeCanvas.drawText("$n", c.x + rr * kotlin.math.sin(a).toFloat(), c.y - rr * kotlin.math.cos(a).toFloat() - (fm.ascent + fm.descent) / 2, paint)
            }
        }
        hand(h * 30f, r * 0.5f, r * 0.075f, ink.text, shade)
        hand(m * 6f, r * 0.76f, r * 0.05f, ink.text, shade)
        if (seconds) {
            rotate(s * 6f, c) {
                drawLine(second, Offset(c.x, c.y + r * 0.16f), Offset(c.x, c.y - r * 0.84f), strokeWidth = r * 0.02f, cap = StrokeCap.Round)
            }
            drawCircle(second, r * 0.05f, c)
        } else drawCircle(ink.text, r * 0.06f, c)
    }
}

private fun DrawScope.hand(deg: Float, len: Float, w: Float, color: Color, shade: Color) {
    rotate(deg, center) {
        drawLine(shade, Offset(center.x, center.y + w * 1.2f + w * 0.3f), Offset(center.x, center.y - len + w * 0.3f), strokeWidth = w * 1.3f, cap = StrokeCap.Round)
        drawLine(color, Offset(center.x, center.y + w * 1.2f), Offset(center.x, center.y - len), strokeWidth = w, cap = StrokeCap.Round)
    }
}

/** The wallpaper's colour, warmed and brightened enough to read as a second hand. */
private fun lerpWarm(c: Color): Color = androidx.compose.ui.graphics.lerp(Color(0xFFFF9F43), c, 0.25f)
