package com.aaideas.launcher.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.data.AppEntry
import com.aaideas.launcher.data.GlassIcon

/** Glass tile with the app's glyph; tinted with the app's colour (or the one picked in "Цвет стекла"). */
@Composable
fun GlassAppIcon(icon: GlassIcon?, label: String, size: Dp, customColor: Int?, modifier: Modifier = Modifier, pkg: String? = null) {
    // Icons in many colours (Chrome, Photos, Maps) average out to a muddy olive; they get graphite glass instead.
    val multi = remember(icon) { customColor == null && icon != null && icon.whiteGlyph && iconHues(icon) }
    // However clear the owner sets the glass, an icon keeps enough tint for its logo to read
    // on a busy wallpaper (owner, 29.11: logos lost on the photo).
    val style = LocalGlass.current
    val floor = if (style.tintStrength > 0f) (0.55f / style.tintStrength).coerceAtLeast(1f) else 1f
    val color = customColor ?: (if (multi) 0xFF3A3F47.toInt() else null) ?: icon?.color ?: 0xFF64748B.toInt()
    Box(
        modifier
            .size(size)
            // One colour per icon, lighter at the top and a touch deeper at the bottom, like light
            // through tinted glass. The icon's full colour picture (rainbow) looked busy (owner, 29.11).
            .glass(IconShape, tint = Color(color), tint2 = androidx.compose.ui.graphics.lerp(Color(color), Color.Black, 0.22f), tintScale = floor),
        contentAlignment = Alignment.Center,
    ) {
        if (pkg != null && pkg in CLOCK_APPS) {
            // The clock app shows the real time, like on Pixel and iPhone.
            LiveClockGlyph(Color(icon?.glyphColor ?: 0xFFFFFFFF.toInt()))
        } else if (icon != null && icon.keyed) {
            // The app's own logo, in its colours, on the same glass as every icon.
            Image(icon.glyph, contentDescription = label, modifier = Modifier.fillMaxSize().clip(IconShape))
        } else if (icon != null && !icon.whiteGlyph) {
            // An icon with no glyph to pull out (photo-like art): the original, in our shape.
            Image(icon.glyph, contentDescription = label, contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                modifier = Modifier.fillMaxSize().clip(IconShape))
            // The same light on it as on every glass tile: a soft sheen from the top and a fine rim.
            Box(Modifier.fillMaxSize().clip(IconShape).background(Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.22f), Color.Transparent, Color.Black.copy(alpha = 0.06f))))
                .border(1.dp, Brush.linearGradient(listOf(Color.White.copy(alpha = 0.55f), Color.White.copy(alpha = 0.08f), Color.White.copy(alpha = 0.25f))), IconShape))
        } else if (icon != null) {
            Image(icon.glyph, contentDescription = label, modifier = Modifier.fillMaxSize(),
                colorFilter = if (icon.glyphColor == 0xFFFFFFFF.toInt()) null else androidx.compose.ui.graphics.ColorFilter.tint(Color(icon.glyphColor)))
        } else {
            // Until the icon is processed (first second after start): the first letter.
            Text(label.take(1).uppercase(), color = Color.White, fontSize = (size.value * 0.4f).sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

/** Clock apps of the common phone makers: their icon shows the real time. */
val CLOCK_APPS = setOf(
    "com.google.android.deskclock", "com.android.deskclock", "com.sec.android.app.clockpackage",
    "com.oneplus.deskclock", "com.coloros.alarmclock", "com.oplus.alarmclock", "com.huawei.deskclock",
    "com.miui.clock", "com.transsion.deskclock", "com.motorola.timeweatherwidget",
)

/** An analog clock face in the glyph colour; the hands move every minute (the second hand would waste battery). */
@Composable
fun LiveClockGlyph(color: Color) {
    var now by remember { androidx.compose.runtime.mutableLongStateOf(System.currentTimeMillis()) }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        while (true) { now = System.currentTimeMillis(); kotlinx.coroutines.delay(60_000 - now % 60_000 + 50) }
    }
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = now }
        val m = cal.get(java.util.Calendar.MINUTE); val h = cal.get(java.util.Calendar.HOUR) + m / 60f
        val c = center; val r = size.minDimension * 0.30f
        val w = size.minDimension * 0.045f
        drawCircle(color, r, c, style = androidx.compose.ui.graphics.drawscope.Stroke(w))
        for (i in 0 until 12 step 3) {
            val a = Math.toRadians(i * 30.0 - 90)
            val p1 = androidx.compose.ui.geometry.Offset(c.x + (r * 0.78f) * kotlin.math.cos(a).toFloat(), c.y + (r * 0.78f) * kotlin.math.sin(a).toFloat())
            drawCircle(color.copy(alpha = 0.7f), w * 0.45f, p1)
        }
        fun hand(turns: Float, len: Float, width: Float) {
            val a = Math.toRadians(turns * 360.0 - 90)
            drawLine(color, c, androidx.compose.ui.geometry.Offset(c.x + len * kotlin.math.cos(a).toFloat(), c.y + len * kotlin.math.sin(a).toFloat()), width, androidx.compose.ui.graphics.StrokeCap.Round)
        }
        hand(h / 12f, r * 0.5f, w * 1.3f)
        hand(m / 60f, r * 0.75f, w)
        drawCircle(color, w * 0.9f, c)
    }
}

/** True when the icon's colour picture holds three or more clearly different hues. */
private val hueMemo = java.util.Collections.synchronizedMap(java.util.WeakHashMap<GlassIcon, Boolean>())

/** [manyHues], worked out once per icon; [com.aaideas.launcher.data.AppRepository] fills it in the background. */
fun iconHues(icon: GlassIcon): Boolean = hueMemo[icon] ?: manyHues(icon).also { hueMemo[icon] = it }

fun manyHues(icon: GlassIcon): Boolean {
    val cols = Palette.of(icon)?.colors ?: return false
    val hues = cols.mapNotNull { c ->
        val hsv = FloatArray(3); android.graphics.Color.colorToHSV(c.toArgb(), hsv)
        if (hsv[1] > 0.35f && hsv[2] > 0.3f) hsv[0] else null
    }
    var distinct = 0
    val seen = ArrayList<Float>()
    for (h in hues) if (seen.none { kotlin.math.abs(((it - h + 540f) % 360f) - 180f) < 40f }) { seen += h; distinct++ }
    return distinct >= 3
}

/** An app on the home screen: icon and (optionally) its name. Tap opens, long press opens the menu. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun AppCell(
    app: AppEntry,
    icon: GlassIcon?,
    customColor: Int?,
    iconSize: Dp,
    showLabel: Boolean,
    onOpen: (Rect) -> Unit,
    onMenu: (Rect) -> Unit,
    modifier: Modifier = Modifier,
    /** On the home grid: hold lifts the icon so it can be dragged; the menu opens if it stays still. */
    onLift: (() -> Unit)? = null,
) {
    val ink = LocalInk.current
    val holder = remember { arrayOfNulls<LayoutCoordinates>(1) }
    fun bounds(): Rect = holder[0]?.takeIf { it.isAttached }?.boundsInWindow() ?: Rect.Zero
    Column(
        if (onLift != null) modifier
            .longPress(dragId = APP_DRAG, onLift = onLift) { onMenu(bounds()) }
            .clickable(remember { MutableInteractionSource() }, null, onClickLabel = app.label) { onOpen(bounds()) }
        else modifier.combinedClickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = { onOpen(bounds()) },
            onLongClick = { onMenu(bounds()) },
            onClickLabel = app.label,
        ),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        GlassAppIcon(icon, app.label, iconSize, customColor, Modifier.onGloballyPositioned { holder[0] = it }, pkg = app.packageName)
        if (showLabel) {
            Text(
                app.label,
                style = labelStyle(ink),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp),
            )
        }
    }
}

fun labelStyle(ink: Ink) = TextStyle(
    color = ink.text,
    fontSize = 12.5.sp,
    fontWeight = FontWeight.Medium,
    shadow = Shadow(ink.shadow, blurRadius = 4f),
)

/** The icon lifted above the dimmed screen while its menu is open. */
@Composable
fun LiftedIcon(icon: GlassIcon?, label: String, size: Dp, customColor: Int?) {
    GlassAppIcon(icon, label, size, customColor, Modifier.graphicsLayer { scaleX = 1.12f; scaleY = 1.12f; shadowElevation = 24f; shape = IconShape; clip = false })
}
