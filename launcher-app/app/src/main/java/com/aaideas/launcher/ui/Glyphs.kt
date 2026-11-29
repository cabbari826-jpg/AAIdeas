package com.aaideas.launcher.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Line icons for the launcher's own UI (24-unit grid, 1.9 stroke), drawn in the text colour. */
object Glyphs {
    private fun line(vararg d: String): ImageVector = ImageVector.Builder(
        defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f,
    ).apply {
        for (p in d) addPath(
            pathData = PathParser().parsePathString(p).toNodes(),
            stroke = SolidColor(Color.White),
            strokeLineWidth = 1.9f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        )
    }.build()

    /** Filled shapes with softly rounded corners (media buttons). */
    private fun solid(vararg d: String): ImageVector = ImageVector.Builder(
        defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f,
    ).apply {
        for (p in d) addPath(
            pathData = PathParser().parsePathString(p).toNodes(),
            fill = SolidColor(Color.White),
            stroke = SolidColor(Color.White),
            strokeLineWidth = 1.6f,
            strokeLineJoin = StrokeJoin.Round,
        )
    }.build()

    /** Classic player buttons: play triangle, pause bars, double triangles to skip. */
    val MPlay = solid("M8 5.5v13l10-6.5z")
    val MPause = solid("M7 5.5h2.6v13H7z", "M14.4 5.5H17v13h-2.6z")
    val MForward = solid("M3 7v10l8-5z", "M12.5 7v10l8-5z")
    val MRewind = solid("M21 7v10l-8-5z", "M11.5 7v10l-8-5z")

    val Search = line("M11 4.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z", "M16 16l4.5 4.5")
    val Back = line("M15 6l-6 6 6 6")
    val Info = line("M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 11v6", "M12 7.5v.5")
    val Trash = line("M5 7h14", "M10 7V4h4v3", "M7 7l1 13h8l1-13")
    val Eye = line("M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z")
    val Settings = line(
        "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
        "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
    )
    val Palette = line("M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z", "M7.5 11h.01", "M10 7h.01", "M15 7.5h.01")
    val Image = line("M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z", "M3 17l5-5 4 4 3-3 6 6")
    val Check = line("M5 12l5 5 9-10")
    val Globe = line("M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M3 12h18", "M12 3c3 3.5 3 14.5 0 18", "M12 3c-3 3.5-3 14.5 0 18")
    val Home = line("M4 11l8-7 8 7v9h-5v-6h-6v6H4z")
    val Plus = line("M12 5v14", "M5 12h14")
    val Up = line("M12 19V5", "M6 11l6-6 6 6")
    val Down = line("M12 5v14", "M6 13l6 6 6-6")
    val Grow = line("M12 3v6", "M9 6l3-3 3 3", "M12 21v-6", "M9 18l3 3 3-3", "M5 12h14")
    val Shrink = line("M12 3v6", "M9 6l3 3 3-3", "M12 21v-6", "M9 18l3-3 3 3", "M5 12h14")
    val Widgets = line("M5 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M14 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M5 13h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z")
    val Play = line("M8 5.5v13l10.5-6.5z")
    val Pause = line("M8.5 5.5v13", "M15.5 5.5v13")
    val Next = line("M6 6l8 6-8 6z", "M18 6v12")
    val Prev = line("M18 6l-8 6 8 6z", "M6 6v12")
    val Phone = line("M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M11 18h2")
    val Headphones = line("M4 15v-3a8 8 0 0 1 16 0v3", "M4 15h3v5H5a1 1 0 0 1-1-1z", "M20 15h-3v5h2a1 1 0 0 0 1-1z")
    val Watch = line("M8 7h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z", "M9 7l1-4h4l1 4", "M9 17l1 4h4l1-4")
    val Bluetooth = line("M7 7l10 10-5 4V3l5 4L7 17")
    val Pencil = line("M4 20l1-4L16 5l3 3L8 19z", "M14 7l3 3")
    val Gauge = line("M4 17a8 8 0 1 1 16 0", "M12 17l4-6")
    val Calendar = line("M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z", "M4 10h16", "M8 3v4", "M16 3v4")
    val Music = line("M9 18V6l10-2v12", "M6 15.5a3 3 0 1 0 0 5a3 3 0 1 0 0-5z", "M16 13.5a3 3 0 1 0 0 5a3 3 0 1 0 0-5z")
    val Timer = line("M12 5a8 8 0 1 0 0 16a8 8 0 1 0 0-16z", "M12 9v4l2.5 2", "M10 2h4")
    val Bolt = line("M13 3L5 14h6l-1 7 8-11h-6z")
    val Stack = line("M6 8h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z", "M7 5h10", "M9 2.5h6")
    val Unstack = line("M6 10h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z", "M12 2v5", "M9.5 4.5L12 2l2.5 2.5")
    val Left = line("M19 12H5", "M11 6l-6 6 6 6")
    val Right = line("M5 12h14", "M13 6l6 6-6 6")
    val Speaker = line("M4 9h4l5-4v14l-5-4H4z", "M16.5 8.5a5 5 0 0 1 0 7", "M19 6a8.5 8.5 0 0 1 0 12")
    val Swap = line("M4 8h13", "M14 4l4 4-4 4", "M20 16H7", "M10 12l-4 4 4 4")
    val Bell = line("M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z", "M10 20.5a2 2 0 0 0 4 0")
    val Wifi = line("M2.5 9.5a14 14 0 0 1 19 0", "M5.5 13a9.5 9.5 0 0 1 13 0", "M8.5 16.5a5 5 0 0 1 7 0", "M12 20h.01")
    val Signal = line("M5 19v-3", "M9.5 19v-6", "M14 19v-9", "M18.5 19V6")
    val Refresh = line("M20 12a8 8 0 1 1-2.3-5.6", "M20 4v5h-5")
}

@Composable
fun GlyphIcon(v: ImageVector, color: Color, size: Dp, modifier: Modifier = Modifier) {
    Image(v, contentDescription = null, colorFilter = ColorFilter.tint(color), modifier = modifier.size(size))
}

/** Pill button in the same glass as everything else; [strong] = whiter, for the main action. */
@Composable
fun GlassButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, strong: Boolean = false) {
    if (LocalSolidPage.current) { PlainButton(text, onClick, modifier, primary = strong); return }
    val ink = LocalInk.current
    Box(
        modifier.height(46.dp)
            .glass(RoundedCornerShape(23.dp), extraWhite = if (strong) 0.32f else 0.1f)
            .clickable(MutableInteractionSource(), null, onClick = onClick)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, color = ink.text, fontSize = 15.sp, fontWeight = if (strong) FontWeight.SemiBold else FontWeight.Medium, maxLines = 1)
    }
}
