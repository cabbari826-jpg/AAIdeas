package com.aaideas.launcher.ui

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

class SettingsUi(
    val prefs: Prefs,
    val previews: Map<WallpaperKind, ImageBitmap>,
    val hiddenApps: List<AppEntry>,
    val isDefault: Boolean,
    val onPickPhoto: () -> Unit,
    val onMakeDefault: () -> Unit,
    val onBack: () -> Unit,
    val extra: @Composable () -> Unit,
    val notificationAccess: Boolean = false,
    val onAccess: () -> Unit = {},
    val onBench: () -> Unit = {},
    /** Over-apps island switched: the activity asks for what is missing. */
    val onIslandEverywhere: (Boolean) -> Unit = {},
    val premium: Boolean = false,
    val maxHz: Int = 60,
    val onClock: () -> Unit = {},
)

@Composable
fun SettingsOverlay(ui: SettingsUi) {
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
            Text(stringResource(R.string.settings), color = ink.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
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

        Card(stringResource(R.string.sec_look)) {
            SwitchRow(stringResource(R.string.labels), p.labels, p::changeLabels)
            Sep()
            ChoiceRow(stringResource(R.string.text_color), listOf(InkMode.AUTO to stringResource(R.string.auto), InkMode.DARK to stringResource(R.string.dark), InkMode.LIGHT to stringResource(R.string.white)), p.inkMode, p::changeInkMode)
        }

        Card(stringResource(R.string.sec_status)) {
            SwitchRow(stringResource(R.string.status_hide), p.statusHidden, p::changeStatusHidden, note = stringResource(R.string.status_hide_note))
            Sep()
            SwitchRow(stringResource(R.string.status_shade), p.statusShade, p::changeStatusShade, note = stringResource(R.string.status_shade_note), enabled = !p.statusHidden)
            Sep()
            ChoiceRow(stringResource(R.string.status_icons), listOf(StatusIcons.AUTO to stringResource(R.string.auto), StatusIcons.LIGHT to stringResource(R.string.white_pl), StatusIcons.DARK to stringResource(R.string.black_pl)), p.statusIcons, p::changeStatusIcons, enabled = !p.statusHidden)
        }

        if (ui.hiddenApps.isNotEmpty()) {
            Card(stringResource(R.string.sec_hidden)) {
                ui.hiddenApps.forEachIndexed { i, app ->
                    if (i > 0) Sep()
                    Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(app.label, color = ink.text, fontSize = 16.sp, modifier = Modifier.weight(1f))
                        GlassButton(stringResource(R.string.unhide), { p.unhide(app.key) })
                    }
                }
            }
        }

        Card(stringResource(R.string.sec_clock)) {
            MenuRow(Glyphs.Timer, stringResource(R.string.clock_edit), ink.text, ui.onClock)
        }

        Card(stringResource(R.string.sec_island)) {
            SwitchRow(stringResource(R.string.island_on), p.island, p::changeIsland, note = stringResource(R.string.island_note))
            Sep()
            SwitchRow(
                stringResource(R.string.island_everywhere), p.islandEverywhere && ui.premium, ui.onIslandEverywhere,
                note = stringResource(if (ui.premium) R.string.island_everywhere_note else R.string.premium_only), enabled = ui.premium,
            )
            Sep()
            MenuRow(Glyphs.Info, stringResource(R.string.access_row), ink.text, ui.onAccess,
                trailing = stringResource(if (ui.notificationAccess) R.string.on else R.string.off))
        }

        Card(stringResource(R.string.sec_smooth)) {
            SwitchRow(
                stringResource(R.string.high_hz, ui.maxHz), p.highHz && ui.maxHz > 60, p::changeHighHz,
                note = stringResource(R.string.high_hz_note), enabled = ui.maxHz > 60,
            )
            Sep()
            MenuRow(Glyphs.Gauge, stringResource(R.string.bench_run), ink.text, ui.onBench)
        }

        if (com.aaideas.launcher.BuildConfig.TEST_BUILD) Card(stringResource(R.string.sec_test)) {
            SwitchRow(stringResource(R.string.premium_test), p.premiumTest, p::changePremiumTest, note = stringResource(R.string.premium_test_note))
        }

        Card(stringResource(R.string.sec_launcher)) {
            if (!ui.isDefault) {
                MenuRow(Glyphs.Home, stringResource(R.string.make_default), ink.text, ui.onMakeDefault)
                Sep()
            }
            ui.extra()
        }

        Card(stringResource(R.string.sec_about)) {
            Text(stringResource(R.string.about_fonts), color = ink.text.copy(alpha = 0.75f), fontSize = 13.sp, modifier = Modifier.padding(horizontal = 18.dp, vertical = 8.dp))
        }
    }
}

@Composable
private fun Card(title: String, content: @Composable () -> Unit) {
    val ink = LocalInk.current
    Column(Modifier.fillMaxWidth().glass(RoundedCornerShape(30.dp), extraWhite = 0.23f).padding(vertical = 8.dp)) {
        Text(title, color = ink.text.copy(alpha = 0.7f), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.6.sp, modifier = Modifier.padding(start = 18.dp, top = 8.dp, bottom = 4.dp))
        content()
    }
}

@Composable
internal fun LabeledSlider(title: String, value: Int, range: IntRange, shown: String, onChange: (Int) -> Unit, steps: Int = 0) {
    val ink = LocalInk.current
    Column(Modifier.padding(horizontal = 18.dp, vertical = 4.dp)) {
        Row(Modifier.fillMaxWidth()) {
            Text(title, color = ink.text, fontSize = 15.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
            Text(shown, color = ink.text.copy(alpha = 0.7f), fontSize = 15.sp)
        }
        Slider(
            value = value.toFloat(),
            onValueChange = { onChange(it.roundToInt()) },
            valueRange = range.first.toFloat()..range.last.toFloat(),
            steps = steps,
            colors = SliderDefaults.colors(thumbColor = Color.White, activeTrackColor = ink.text, inactiveTrackColor = ink.text.copy(alpha = 0.18f)),
        )
    }
}

/** A setting with two or three choices as equal glass buttons; the chosen one is whiter. */
@Composable
internal fun <T> ChoiceRow(title: String, options: List<Pair<T, String>>, value: T, onChange: (T) -> Unit, enabled: Boolean = true) {
    val ink = LocalInk.current
    Column(Modifier.padding(horizontal = 18.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, color = ink.text.copy(alpha = if (enabled) 1f else 0.45f), fontSize = 16.sp, fontWeight = FontWeight.Medium)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((v, name) in options) GlassButton(name, { if (enabled) onChange(v) }, Modifier.weight(1f), strong = value == v)
        }
    }
}

@Composable
private fun SwitchRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit, note: String? = null, enabled: Boolean = true) {
    val ink = LocalInk.current
    val a = if (enabled) 1f else 0.45f
    Row(
        Modifier.fillMaxWidth().clickable(enabled = enabled) { onChange(!checked) }.padding(horizontal = 18.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, color = ink.text.copy(alpha = a), fontSize = 16.sp, fontWeight = FontWeight.Medium)
            if (note != null) Text(note, color = ink.text.copy(alpha = 0.65f * a), fontSize = 13.sp)
        }
        Switch(checked, onChange, enabled = enabled, colors = SwitchDefaults.colors(checkedTrackColor = ink.text, checkedThumbColor = Color.White))
    }
}
