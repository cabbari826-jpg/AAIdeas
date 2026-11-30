package com.aaideas.launcher.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** Text colour on the home screen: matched to the wallpaper, or fixed. */
enum class InkMode { AUTO, DARK, LIGHT }

/** Colour of the clock, battery and other status-bar icons on the home screen. */
enum class StatusIcons { AUTO, LIGHT, DARK }

/** Wallpaper the launcher draws itself (it needs the pixels to blur them for glass). */
enum class WallpaperKind { SEA, SAND, NIGHT, PHOTO }

/**
 * All user settings, as Compose state backed by SharedPreferences.
 * Defaults are the owner's sketch from 2026-11-26: "Море", soft square icons,
 * clear glass, app-colour tint 90 %, dark text.
 */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("launcher", Context.MODE_PRIVATE)

    var blur by mutableStateOf(sp.getInt("blur", 11)); private set
    var whiteness by mutableStateOf(sp.getInt("whiteness", 11)); private set
    var tintStrength by mutableStateOf(sp.getInt("tint", 90)); private set
    var iconScale by mutableStateOf(sp.getInt("iconScale", 100)); private set
    var labels by mutableStateOf(sp.getBoolean("labels", true)); private set
    var darkInk by mutableStateOf(sp.getBoolean("darkInk", true)); private set
    var wallpaper by mutableStateOf(runCatching { WallpaperKind.valueOf(sp.getString("wallpaper", null)!!) }.getOrDefault(WallpaperKind.SEA)); private set
    var hidden by mutableStateOf(sp.getStringSet("hidden", emptySet())!!.toSet()); private set
    /** App key -> ARGB colour the owner picked for its glass ("Цвет стекла"). */
    var colors by mutableStateOf(readColors()); private set
    /** "Жидкое стекло": edges bend the wallpaper like a glass lens (Android 13+). */
    var liquid by mutableStateOf(sp.getBoolean("liquid", false)); private set
    var island by mutableStateOf(sp.getBoolean("island", true)); private set
    var highHz by mutableStateOf(sp.getBoolean("highHz", true)); private set
    var inkMode by mutableStateOf(runCatching { InkMode.valueOf(sp.getString("inkMode", null)!!) }.getOrDefault(InkMode.AUTO)); private set
    var statusIcons by mutableStateOf(runCatching { StatusIcons.valueOf(sp.getString("statusIcons", null)!!) }.getOrDefault(StatusIcons.AUTO)); private set
    /** A soft shade behind the status bar; off = fully transparent, the wallpaper shows through. */
    var statusShade by mutableStateOf(sp.getBoolean("statusShade", false)); private set
    var statusHidden by mutableStateOf(sp.getBoolean("statusHidden", false)); private set
    var homePrompted by mutableStateOf(sp.getBoolean("homePrompted", false)); private set

    fun changeBlur(v: Int) { blur = v; sp.edit().putInt("blur", v).apply() }
    fun changeWhiteness(v: Int) { whiteness = v; sp.edit().putInt("whiteness", v).apply() }
    fun changeTintStrength(v: Int) { tintStrength = v; sp.edit().putInt("tint", v).apply() }
    fun changeIconScale(v: Int) { iconScale = v; sp.edit().putInt("iconScale", v).apply() }
    fun changeLabels(v: Boolean) { labels = v; sp.edit().putBoolean("labels", v).apply() }
    /** The search bar above the dock (search still opens with a swipe up). */
    var searchBar by mutableStateOf(sp.getBoolean("searchBar", true)); private set
    fun changeSearchBar(v: Boolean) { searchBar = v; sp.edit().putBoolean("searchBar", v).apply() }
    fun changeDarkInk(v: Boolean) { darkInk = v; sp.edit().putBoolean("darkInk", v).apply() }
    fun changeWallpaper(v: WallpaperKind) { wallpaper = v; sp.edit().putString("wallpaper", v.name).apply() }
    fun changeLiquid(v: Boolean) { liquid = v; sp.edit().putBoolean("liquid", v).apply() }
    fun changeIsland(v: Boolean) { island = v; sp.edit().putBoolean("island", v).apply() }
    var islandEverywhere by mutableStateOf(sp.getBoolean("islandEverywhere", false)); private set
    fun changeIslandEverywhere(v: Boolean) { islandEverywhere = v; sp.edit().putBoolean("islandEverywhere", v).apply() }
    /** Nudges the over-apps island to check its permissions again (after the owner returns from settings). */
    fun pingIsland() = sp.edit().putLong("islandPing", System.currentTimeMillis()).apply()
    /** Test builds: premium unlocked by hand (no billing yet). */
    var premiumTest by mutableStateOf(sp.getBoolean("premium", false)); private set
    fun changePremiumTest(v: Boolean) { premiumTest = v; sp.edit().putBoolean("premium", v).apply() }
    var depthWall by mutableStateOf(sp.getBoolean("depthWall", false)); private set
    fun changeDepthWall(v: Boolean) { depthWall = v; sp.edit().putBoolean("depthWall", v).apply() }
    /** Menus and windows open with a short fade and zoom; off = instant, as before. */
    var clockDesign by mutableStateOf(runCatching { com.aaideas.launcher.ui.ClockDesign.valueOf(sp.getString("clockDesign", null)!!) }.getOrDefault(com.aaideas.launcher.ui.ClockDesign.CLASSIC)); private set
    var clockTone by mutableStateOf(runCatching { com.aaideas.launcher.ui.ClockTone.valueOf(sp.getString("clockTone", null)!!) }.getOrDefault(com.aaideas.launcher.ui.ClockTone.AUTO)); private set
    /** Null = the design's own font / weight. */
    var clockFont by mutableStateOf(runCatching { com.aaideas.launcher.ui.ClockFont.valueOf(sp.getString("clockFace", null)!!) }.getOrNull()); private set
    var clockWeight by mutableStateOf(sp.getInt("clockWght", 0).takeIf { it > 0 }); private set
    var clockScale by mutableStateOf(sp.getInt("clockScale", 100)); private set
    var clockGlass by mutableStateOf(sp.getBoolean("clockGlass", false)); private set
    var clockHue by mutableStateOf(sp.getInt("clockHue", 210)); private set
    var clockIntensity by mutableStateOf(sp.getInt("clockIntensity", 60)); private set
    var clockAnalog by mutableStateOf(runCatching { com.aaideas.launcher.ui.AnalogFace.valueOf(sp.getString("clockAnalog", null)!!) }.getOrDefault(com.aaideas.launcher.ui.AnalogFace.MARKS)); private set
    /** An analog face: the design becomes ANALOG with this face. */
    fun changeClockAnalog(v: com.aaideas.launcher.ui.AnalogFace) {
        clockAnalog = v; sp.edit().putString("clockAnalog", v.name).apply()
        changeClockDesign(com.aaideas.launcher.ui.ClockDesign.ANALOG)
    }
    var clockShadow by mutableStateOf(sp.getInt("clockShadow", 45)); private set
    /** The grid row the clock starts at on the first home page (moved like a widget). */
    var clockRow by mutableStateOf(sp.getInt("clockRow", 0)); private set
    fun changeClockRow(v: Int) { clockRow = v.coerceAtLeast(0); sp.edit().putInt("clockRow", clockRow).apply() }
    /** Icons placed by hand on the home pages: app key → page and cell. */
    var appSpots by mutableStateOf(readSpots()); private set
    private fun readSpots(): Map<String, HomeGrid.Spot> = sp.getString("appSpots", "").orEmpty().split('\n').mapNotNull { line ->
        val parts = line.split('\t'); if (parts.size != 3) return@mapNotNull null
        val page = parts[1].toIntOrNull() ?: return@mapNotNull null; val cell = parts[2].toIntOrNull() ?: return@mapNotNull null
        parts[0] to HomeGrid.Spot(page, cell)
    }.toMap()
    fun changeAppSpots(v: Map<String, HomeGrid.Spot>) {
        appSpots = v
        sp.edit().putString("appSpots", v.entries.joinToString("\n") { "${it.key}\t${it.value.page}\t${it.value.cell}" }).apply()
    }
    var clockClear by mutableStateOf(sp.getInt("clockClear", 100)); private set
    fun changeClockClear(v: Int) { clockClear = v; sp.edit().putInt("clockClear", v).apply() }
    fun changeClockShadow(v: Int) { clockShadow = v; sp.edit().putInt("clockShadow", v).apply() }
    /** A new design starts with the font and weight it was made with. */
    fun changeClockDesign(v: com.aaideas.launcher.ui.ClockDesign) {
        if (v == clockDesign) return
        clockDesign = v; clockFont = null; clockWeight = null
        sp.edit().putString("clockDesign", v.name).remove("clockFace").remove("clockWght").apply()
    }
    fun changeClockTone(v: com.aaideas.launcher.ui.ClockTone) { clockTone = v; sp.edit().putString("clockTone", v.name).apply() }
    fun changeClockFont(v: com.aaideas.launcher.ui.ClockFont) { clockFont = v; sp.edit().putString("clockFace", v.name).apply() }
    fun changeClockWeight(v: Int) { clockWeight = v; sp.edit().putInt("clockWght", v).apply() }
    fun changeClockScale(v: Int) { clockScale = v; sp.edit().putInt("clockScale", v).apply() }
    fun changeClockGlass(v: Boolean) { clockGlass = v; sp.edit().putBoolean("clockGlass", v).apply() }
    fun changeClockHue(v: Int) { clockHue = v; sp.edit().putInt("clockHue", v).apply() }
    fun changeClockIntensity(v: Int) { clockIntensity = v; sp.edit().putInt("clockIntensity", v).apply() }
    var animations by mutableStateOf(sp.getBoolean("animations", true)); private set
    fun changeAnimations(v: Boolean) { animations = v; sp.edit().putBoolean("animations", v).apply() }
    /** Package of the chosen third-party icon pack; null = Şüşə's own glass icons. */
    var iconPack by mutableStateOf(sp.getString("iconPack", null)); private set
    fun changeIconPack(v: String?) { iconPack = v; sp.edit().putString("iconPack", v).apply() }
    fun changeHighHz(v: Boolean) { highHz = v; sp.edit().putBoolean("highHz", v).apply() }
    fun changeInkMode(v: InkMode) { inkMode = v; sp.edit().putString("inkMode", v.name).apply() }
    fun changeStatusIcons(v: StatusIcons) { statusIcons = v; sp.edit().putString("statusIcons", v.name).apply() }
    fun changeStatusShade(v: Boolean) { statusShade = v; sp.edit().putBoolean("statusShade", v).apply() }
    fun changeStatusHidden(v: Boolean) { statusHidden = v; sp.edit().putBoolean("statusHidden", v).apply() }
    fun changeHomePrompted() { homePrompted = true; sp.edit().putBoolean("homePrompted", true).apply() }

    fun hide(key: String) { hidden = hidden + key; sp.edit().putStringSet("hidden", hidden).apply() }
    fun unhide(key: String) { hidden = hidden - key; sp.edit().putStringSet("hidden", hidden).apply() }

    fun setColor(key: String, argb: Int?) {
        colors = if (argb == null) colors - key else colors + (key to argb)
        sp.edit().putStringSet("colors", colors.map { "${it.value}|${it.key}" }.toSet()).apply()
    }

    private fun readColors(): Map<String, Int> =
        sp.getStringSet("colors", emptySet())!!.mapNotNull { s ->
            val i = s.indexOf('|')
            if (i < 0) null else s.substring(i + 1) to (s.substring(0, i).toIntOrNull() ?: return@mapNotNull null)
        }.toMap()
}
