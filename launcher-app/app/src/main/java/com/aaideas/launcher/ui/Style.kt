package com.aaideas.launcher.ui

import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.luminance
import androidx.compose.foundation.background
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
    /** Opened by a long press on the clock: only the clock (owner, 29.11), not the whole «Оформление». */
    val clockOnly: Boolean = false,
)

/**
 * «Оформление»: everything about how the home screen looks, in one place (the owner found it
 * scattered): a preview of the clock on the wallpaper, the clock, wallpaper, icons and glass.
 * Settings keep the rest (status bar, island, smoothness, launcher).
 */
@Composable
fun StyleOverlay(ui: StyleUi) = FrostedPage { StylePage(ui) }

@Composable
private fun StylePage(ui: StyleUi) {
    val ink = LocalInk.current
    val p = ui.prefs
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
            Text(stringResource(if (ui.clockOnly) R.string.clock_title else R.string.style), color = ink.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
        }

        ClockPager(ui)

        if (!ui.clockOnly) Card(stringResource(R.string.sec_wallpaper)) {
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

        Card(stringResource(R.string.sec_clock)) {
            val analog = p.clockDesign == ClockDesign.ANALOG
            if (!analog) FontRow(p)
            if (!analog && p.clockLook().face.variable) LabeledSlider(stringResource(R.string.clock_weight), p.clockLook().wght, p.clockLook().face.min..p.clockLook().face.max, "${p.clockLook().wght}", { p.changeClockWeight((it + 50) / 100 * 100) })
            LabeledSlider(stringResource(R.string.clock_size), p.clockScale, 80..130, "${p.clockScale}%", { p.changeClockScale((it + 2) / 5 * 5) })
            LabeledSlider(stringResource(R.string.clock_shadow), p.clockShadow, 0..100, if (p.clockShadow == 0) stringResource(R.string.off) else "${p.clockShadow}%", { p.changeClockShadow((it + 2) / 5 * 5) })
            if (!analog) Sep()
            val glassy = p.clockDesign == ClockDesign.TALL || p.clockDesign == ClockDesign.BOLD
            if (!analog && !glassy) ChoiceRow(stringResource(R.string.clock_material), listOf(false to stringResource(R.string.clock_plain), true to stringResource(R.string.clock_glass)), p.clockGlass, p::changeClockGlass)
            // Glass ↔ solid: how clear the glass digits are.
            if (!analog && p.clockLook().isGlass) LabeledSlider(
                stringResource(R.string.clock_clear), p.clockClear, 0..100,
                when (p.clockClear) { 0 -> stringResource(R.string.clock_solid); 100 -> stringResource(R.string.clock_clear_full); else -> "${p.clockClear}%" },
                { p.changeClockClear((it + 2) / 5 * 5) },
            )
            if (!analog) Sep()
            if (!analog) ToneRow(p)
            if (!analog && p.clockTone == ClockTone.OWN) LabeledSlider(stringResource(R.string.clock_intensity), p.clockIntensity, 0..100, "${p.clockIntensity}%", p::changeClockIntensity)
        }

        if (!ui.clockOnly) Card(stringResource(R.string.sec_depth)) {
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

        if (!ui.clockOnly) Card(stringResource(R.string.sec_icons)) {
            IconPackRow(ui)
            Sep()
            SwitchRow(stringResource(R.string.labels), p.labels, p::changeLabels)
            SwitchRow(stringResource(R.string.search_bar), p.searchBar, p::changeSearchBar)
            Sep()
            ChoiceRow(stringResource(R.string.text_color), listOf(InkMode.AUTO to stringResource(R.string.auto), InkMode.DARK to stringResource(R.string.dark), InkMode.LIGHT to stringResource(R.string.white)), p.inkMode, p::changeInkMode)
        }

        if (!ui.clockOnly) Card(stringResource(R.string.sec_glass)) {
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

/**
 * The clock designs as a pager over the wallpaper, like a phone's home-screen editor: swipe to
 * try the next design, it is kept where you stop. Each page shows the home screen's top as it will be.
 */
@Composable
private fun ClockPager(ui: StyleUi) {
    val p = ui.prefs
    val ink = LocalInk.current
    val backdrop = LocalBackdrop.current
    val img = backdrop.sharp ?: backdrop.blurred
    // Every style in one row to swipe through: the four digital designs, then the sixteen analog faces.
    val styles: List<(ClockLook) -> ClockLook> = ClockDesign.entries.filter { it != ClockDesign.ANALOG }.map { d -> { l: ClockLook -> l.copy(design = d, font = if (d == l.design) l.font else null, weight = if (d == l.design) l.weight else null) } } +
        AnalogFace.entries.map { f -> { l: ClockLook -> l.copy(design = ClockDesign.ANALOG, analog = f) } }
    val look = p.clockLook()
    fun indexOf(l: ClockLook) = if (l.design == ClockDesign.ANALOG) ClockDesign.entries.size - 1 + l.analog.ordinal else ClockDesign.entries.indexOf(l.design)
    val pager = androidx.compose.foundation.pager.rememberPagerState(initialPage = indexOf(look)) { styles.size }
    androidx.compose.runtime.LaunchedEffect(pager.settledPage) {
        val chosen = styles[pager.settledPage](p.clockLook())
        if (chosen.design == ClockDesign.ANALOG) p.changeClockAnalog(chosen.analog) else p.changeClockDesign(chosen.design)
    }
    val showing = styles[pager.currentPage](look)
    val boxH by androidx.compose.animation.core.animateDpAsState((showing.rows * 80 + 32).dp, label = "preview")
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        androidx.compose.foundation.pager.HorizontalPager(pager, pageSpacing = 12.dp, modifier = Modifier.fillMaxWidth()) { i ->
            val shown = styles[i](look)
            val shape = RoundedCornerShape(30.dp)
            Box(
                Modifier.fillMaxWidth().height(boxH).clip(shape).border(1.dp, Color.White.copy(alpha = 0.5f), shape),
                contentAlignment = Alignment.Center,
            ) {
                if (img != null) Image(img, null, contentScale = ContentScale.Crop, alignment = Alignment.TopCenter, modifier = Modifier.fillMaxSize())
                HomeClock(ui.now, Modifier.fillMaxWidth().height((shown.rows * 80).dp), shown)
            }
        }
        Text(if (showing.design == ClockDesign.ANALOG) stringResource(showing.analog.title) else showing.design.title(), color = ink.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        Text(
            (if (showing.design == ClockDesign.ANALOG) stringResource(R.string.design_analog) else stringResource(R.string.design_digital)) + " · ${pager.currentPage + 1} / ${styles.size}",
            color = ink.text.copy(alpha = 0.65f), fontSize = 13.sp,
        )
    }
}

/** All clock fonts in a row that scrolls sideways: the time in each, its name under it; the chosen one outlined. */
@Composable
private fun FontRow(p: Prefs) {
    val ink = LocalInk.current
    val look = p.clockLook()
    val state = androidx.compose.foundation.lazy.rememberLazyListState(initialFirstVisibleItemIndex = (ClockFont.entries.indexOf(look.face) - 1).coerceAtLeast(0))
    Column(Modifier.padding(vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(stringResource(R.string.clock_font), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(horizontal = 18.dp))
        androidx.compose.foundation.lazy.LazyRow(
            state = state,
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(ClockFont.entries.size) { i ->
                val f = ClockFont.entries[i]
                val chosen = f == look.face
                val shape = RoundedCornerShape(20.dp)
                Column(
                    Modifier.size(width = 96.dp, height = 84.dp).glass(shape, extraWhite = if (chosen) 0.4f else 0.08f)
                        .border(if (chosen) 2.dp else 0.dp, if (chosen) ink.text else Color.Transparent, shape)
                        .clickable(MutableInteractionSource(), null) { p.changeClockFont(f) },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                ) {
                    val w = f.clamp(look.weight ?: look.design.weight)
                    val fam = androidx.compose.runtime.remember(f, w) { f.family(w) }
                    Box(Modifier.padding(horizontal = 8.dp)) { Fit { Text("12:30", color = ink.text, maxLines = 1, softWrap = false, style = androidx.compose.ui.text.TextStyle(fontSize = 24.sp, fontFamily = fam, fontWeight = FontWeight(w))) } }
                    Text(f.label, color = ink.text.copy(alpha = 0.75f), fontSize = 10.sp, maxLines = 1, fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal)
                }
            }
        }
    }
}

/**
 * The clock's colour as round swatches in one row: as the text, from the wallpaper (its two
 * colours), white, black, then the owner's colours (each a blend of two neighbouring hues).
 */
@Composable
private fun ToneRow(p: Prefs) {
    val ink = LocalInk.current
    val backdrop = LocalBackdrop.current
    val lightInk = ink.text.luminance() > 0.5f
    val wall = androidx.compose.runtime.remember(backdrop.blurred, lightInk) { wallColors(backdrop.blurred, lightInk) }
    data class Sw(val tone: ClockTone, val hue: Int, val a: Color, val b: Color)
    val hues = listOf(0, 25, 45, 140, 170, 200, 225, 260, 290, 330)
    val swatches = listOf(
        Sw(ClockTone.AUTO, -1, ink.text, ink.text.copy(alpha = 0.6f)),
        Sw(ClockTone.WALL, -1, wall.first, wall.second),
        Sw(ClockTone.WHITE, -1, Color.White, Color.White),
        Sw(ClockTone.BLACK, -1, Color(0xFF15181C), Color(0xFF15181C)),
    ) + hues.map { h -> ownColors(h, 70).let { (a, b) -> Sw(ClockTone.OWN, h, a, b) } }
    val label = when (p.clockTone) {
        ClockTone.AUTO -> stringResource(R.string.auto)
        ClockTone.WALL -> stringResource(R.string.tone_wall)
        ClockTone.WHITE -> stringResource(R.string.white_pl)
        ClockTone.BLACK -> stringResource(R.string.black_pl)
        ClockTone.OWN -> stringResource(R.string.clock_own)
    }
    Column(Modifier.padding(vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp)) {
            Text(stringResource(R.string.clock_color), color = ink.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
            Text(label, color = ink.text.copy(alpha = 0.7f), fontSize = 14.sp)
        }
        androidx.compose.foundation.lazy.LazyRow(
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(swatches.size) { i ->
                val sw = swatches[i]
                val chosen = sw.tone == p.clockTone && (sw.tone != ClockTone.OWN || sw.hue == p.clockHue)
                Box(
                    Modifier.size(44.dp).clip(CircleShape)
                        .background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(sw.a, sw.b)))
                        .border(if (chosen) 3.dp else 1.dp, if (chosen) ink.text else Color.White.copy(alpha = 0.6f), CircleShape)
                        .clickable { p.changeClockTone(sw.tone); if (sw.tone == ClockTone.OWN) p.changeClockHue(sw.hue) },
                    contentAlignment = Alignment.Center,
                ) {
                    if (sw.tone == ClockTone.AUTO) Text("A", color = if (ink.text.luminance() > 0.5f) Color.Black else Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    if (sw.tone == ClockTone.WALL) GlyphIcon(Glyphs.Image, Color.White.copy(alpha = 0.9f), 18.dp)
                }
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
