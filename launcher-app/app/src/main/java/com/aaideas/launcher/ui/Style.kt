package com.aaideas.launcher.ui

import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.border
import com.aaideas.launcher.R
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.foundation.Image
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aaideas.launcher.data.AppEntry
import com.aaideas.launcher.data.Prefs
import com.aaideas.launcher.data.StatusIcons
import com.aaideas.launcher.data.InkMode
import com.aaideas.launcher.data.WallpaperKind
import kotlin.math.roundToInt
import androidx.compose.ui.unit.TextUnit

class StyleUi(
    val prefs: Prefs,
    val previews: Map<WallpaperKind, ImageBitmap>,
    val premium: Boolean,
    val onPickPhoto: () -> Unit,
    val onBack: () -> Unit,
    /** Installed third-party icon packs: package to name. */
    val iconPacks: List<Pair<String, String>> = emptyList(),
    val now: Long = System.currentTimeMillis(),
)

/**
 * «Оформление»: everything about how the home screen looks, in one place (the owner found it
 * scattered): a preview of the clock on the wallpaper, the clock, wallpaper, icons and glass.
 * Settings keep the rest (status bar, island, smoothness, launcher).
 */
@Composable
fun StyleOverlay(ui: StyleUi) {
    val ink = LocalInk.current
    val p = ui.prefs
    Veil(ui.onBack)
    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = SIDE).padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.fillMaxWidth().padding(top = 10.dp).height(48.dp), contentAlignment = Alignment.Center) {
            Box(
                Modifier.align(Alignment.CenterStart).size(46.dp).glass(CircleShape, extraWhite = 0.12f)
                    .clickable(MutableInteractionSource(), null, onClick = ui.onBack),
                contentAlignment = Alignment.Center,
            ) { GlyphIcon(Glyphs.Back, ink.text, 22.dp) }
            Text(stringResource(R.string.style), color = ink.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
        }

        ClockPreview(ui)

        Card(stringResource(R.string.sec_clock)) {
            DesignGrid(ui)
            Sep()
            ToneRow(p)
        }

        Card(stringResource(R.string.sec_wallpaper)) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                for ((kind, name) in listOf(WallpaperKind.SEA to stringResource(R.string.wp_sea), WallpaperKind.SAND to stringResource(R.string.wp_sand), WallpaperKind.NIGHT to stringResource(R.string.wp_night), WallpaperKind.PHOTO to stringResource(R.string.wp_photo))) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        val selected = p.wallpaper == kind
                        val shape = RoundedCornerShape(14.dp)
                        Box(
                            Modifier.size(width = 62.dp, height = 110.dp).clip(shape)
                                .border(if (selected) 3.dp else 1.dp, if (selected) ink.text else Color.White.copy(alpha = 0.6f), shape)
                                .clickable { if (kind == WallpaperKind.PHOTO) ui.onPickPhoto() else p.changeWallpaper(kind) },
                            contentAlignment = Alignment.Center,
                        ) {
                            val prev = ui.previews[kind]
                            if (prev != null) Image(prev, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                            else GlyphIcon(Glyphs.Image, ink.text, 26.dp)
                        }
                        Text(name, color = ink.text, fontSize = 13.sp, fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal)
                    }
                }
            }
        }

        Card(stringResource(R.string.sec_depth)) {
            val st = com.aaideas.launcher.data.DepthWall.status
            val note = when {
                !ui.premium -> stringResource(R.string.premium_only)
                !p.depthWall -> stringResource(R.string.depth_note)
                st == com.aaideas.launcher.data.DepthWall.Status.DOWNLOADING -> stringResource(R.string.depth_downloading)
                st == com.aaideas.launcher.data.DepthWall.Status.WORKING -> stringResource(R.string.depth_working)
                st == com.aaideas.launcher.data.DepthWall.Status.NO_SUBJECT -> stringResource(R.string.depth_none)
                st == com.aaideas.launcher.data.DepthWall.Status.FAILED -> stringResource(R.string.depth_failed)
                else -> stringResource(R.string.depth_note)
            }
            SwitchRow(stringResource(R.string.depth_on), p.depthWall && ui.premium, p::changeDepthWall, note = note, enabled = ui.premium)
        }

        Card(stringResource(R.string.sec_icons)) {
            IconPackRow(ui)
            Sep()
            SwitchRow(stringResource(R.string.labels), p.labels, p::changeLabels)
            Sep()
            ChoiceRow(stringResource(R.string.text_color), listOf(InkMode.AUTO to stringResource(R.string.auto), InkMode.DARK to stringResource(R.string.dark), InkMode.LIGHT to stringResource(R.string.white)), p.inkMode, p::changeInkMode)
        }

        Card(stringResource(R.string.sec_glass)) {
            LabeledSlider(stringResource(R.string.blur), p.blur, 0..24, "${p.blur}", p::changeBlur)
            LabeledSlider(stringResource(R.string.whiteness), p.whiteness, 0..45, "${p.whiteness}%", p::changeWhiteness)
            LabeledSlider(stringResource(R.string.tint), p.tintStrength, 0..90, "${p.tintStrength}%", p::changeTintStrength)
            LabeledSlider(stringResource(R.string.icon_size), p.iconScale, 80..120, "${p.iconScale}%", p::changeIconScale)
            SwitchRow(
                stringResource(R.string.liquid),
                p.liquid && LiquidLens.supported,
                p::changeLiquid,
                note = if (LiquidLens.supported) stringResource(R.string.liquid_note) else stringResource(R.string.liquid_needs),
                enabled = LiquidLens.supported,
            )
        }
    }
}

/** The wallpaper's top with the clock exactly as it will be on the home screen (same width, same rows). */
@Composable
private fun ClockPreview(ui: StyleUi) {
    val p = ui.prefs
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    val shape = RoundedCornerShape(30.dp)
    Box(
        Modifier.fillMaxWidth().height((p.clockDesign.rows * 80 + 24).dp).clip(shape)
            .border(1.dp, Color.White.copy(alpha = 0.5f), shape),
        contentAlignment = Alignment.Center,
    ) {
        if (img != null) Image(img, null, contentScale = ContentScale.Crop, alignment = Alignment.TopCenter, modifier = Modifier.fillMaxSize())
        HomeClock(ui.now, Modifier.fillMaxSize().padding(vertical = 12.dp), p.clockLook())
    }
}

/** The clock's colour, two by two (four words do not fit one row on a small phone). */
@Composable
private fun ToneRow(p: com.aaideas.launcher.data.Prefs) {
    val ink = LocalInk.current
    Column(Modifier.padding(horizontal = 18.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(stringResource(R.string.clock_color), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        val options = listOf(ClockTone.AUTO to stringResource(R.string.auto), ClockTone.WALL to stringResource(R.string.tone_wall), ClockTone.WHITE to stringResource(R.string.white_pl), ClockTone.BLACK to stringResource(R.string.black_pl))
        for (row in options.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((t, name) in row) GlassButton(name, { p.changeClockTone(t) }, Modifier.weight(1f), strong = p.clockTone == t)
        }
    }
}

/** Width of the clock on a typical phone's home screen (360 dp less the side margins). */
private val SIDE_W = 316.dp

/** The four clock designs as small live previews, two by two; the chosen one is outlined. */
@Composable
private fun DesignGrid(ui: StyleUi) {
    val ink = LocalInk.current
    val p = ui.prefs
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    Column(Modifier.padding(horizontal = 18.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.clock_look), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        for (row in ClockDesign.entries.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            for (d in row) Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val chosen = d == p.clockDesign
                val shape = RoundedCornerShape(20.dp)
                Box(
                    Modifier.fillMaxWidth().height(118.dp).clip(shape)
                        .border(if (chosen) 3.dp else 1.dp, if (chosen) ink.text else Color.White.copy(alpha = 0.5f), shape)
                        .clickable { p.changeClockDesign(d) },
                    contentAlignment = Alignment.Center,
                ) {
                    if (img != null) Image(img, null, contentScale = ContentScale.Crop, alignment = Alignment.TopCenter, modifier = Modifier.fillMaxSize())
                    // The home rows of this design, scaled to the tile and centred in it (same proportions as on the home screen).
                    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = 10.dp), contentAlignment = Alignment.Center) {
                        val k = maxWidth / (SIDE_W)
                        HomeClock(ui.now, Modifier.fillMaxWidth().height((d.rows * 80).dp * k).heightIn(max = maxHeight), ClockLook(d, p.clockTone))
                    }
                }
                Text(d.title(), color = ink.text, fontSize = 13.sp, fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
}

/** Şüşə's own glass icons or an installed icon pack (Nova / ADW format). */
@Composable
private fun IconPackRow(ui: StyleUi) {
    val ink = LocalInk.current
    val p = ui.prefs
    Column(Modifier.padding(horizontal = 18.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(stringResource(R.string.icon_pack), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        val options = listOf<Pair<String?, String>>(null to stringResource(R.string.icon_pack_own)) + ui.iconPacks
        for (row in options.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((pkg, name) in row) GlassButton(name, { p.changeIconPack(pkg) }, Modifier.weight(1f), strong = p.iconPack == pkg)
            if (row.size == 1) Box(Modifier.weight(1f))
        }
        if (ui.iconPacks.isEmpty()) Text(stringResource(R.string.icon_pack_none), color = ink.text.copy(alpha = 0.65f), fontSize = 13.sp)
    }
}
