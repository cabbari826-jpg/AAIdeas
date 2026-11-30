package com.aaideas.launcher

import androidx.compose.animation.togetherWith
import android.Manifest
import android.app.role.RoleManager
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.AlarmClock
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.lifecycleScope
import com.aaideas.launcher.data.AppEntry
import com.aaideas.launcher.data.AppRepository
import com.aaideas.launcher.data.HomeLayout
import com.aaideas.launcher.data.Prefs
import com.aaideas.launcher.data.Wallpaper
import com.aaideas.launcher.data.WallpaperKind
import com.aaideas.launcher.data.Weather
import com.aaideas.launcher.data.WeatherNow
import com.aaideas.launcher.ui.clockLook
import com.aaideas.launcher.ui.AppMenuOverlay
import com.aaideas.launcher.ui.Backdrop
import com.aaideas.launcher.ui.HomeMenuOverlay
import com.aaideas.launcher.ui.MediaSourcesOverlay
import com.aaideas.launcher.ui.WidgetLongPress
import com.aaideas.launcher.data.HomeGrid
import androidx.compose.runtime.SideEffect
import com.aaideas.launcher.ui.BenchProgress
import com.aaideas.launcher.ui.BenchResultOverlay
import com.aaideas.launcher.ui.DynamicIsland
import com.aaideas.launcher.ui.GlassActions
import com.aaideas.launcher.ui.GlassWidget
import com.aaideas.launcher.data.Bench
import com.aaideas.launcher.data.Live
import kotlin.math.roundToInt
import com.aaideas.launcher.ui.GlassStyle
import com.aaideas.launcher.data.StatusIcons
import com.aaideas.launcher.data.InkMode
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.background
import com.aaideas.launcher.ui.HOME_PAGE
import com.aaideas.launcher.ui.WidgetMenuOverlay
import com.aaideas.launcher.ui.WidgetPickerOverlay
import com.aaideas.launcher.data.WidgetChoice
import com.aaideas.launcher.data.WidgetRepository
import android.appwidget.AppWidgetManager
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.animation.core.Animatable
import androidx.compose.ui.graphics.drawscope.clipPath
import com.aaideas.launcher.ui.LiquidLens
import com.aaideas.launcher.ui.HomeScreen
import com.aaideas.launcher.ui.HomeUi
import com.aaideas.launcher.ui.Ink
import com.aaideas.launcher.ui.LocalBackdrop
import com.aaideas.launcher.ui.LocalGlass
import com.aaideas.launcher.ui.LocalInk
import com.aaideas.launcher.ui.SearchOverlay
import com.aaideas.launcher.ui.SettingsOverlay
import com.aaideas.launcher.ui.SettingsUi
import com.aaideas.launcher.update.UpdateBanner
import com.aaideas.launcher.update.UpdateSettingsRow
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private sealed interface Overlay {
    data object None : Overlay
    data object Search : Overlay
    data object Settings : Overlay
    data class Menu(val app: AppEntry, val anchor: Rect, val shortcuts: List<ShortcutInfo>) : Overlay
    data object WidgetPicker : Overlay
    data class WidgetMenu(val id: Int) : Overlay
    data class HomeMenu(val page: Int) : Overlay
    data object MediaSources : Overlay
    data object Clock : Overlay
    /** Long-press on the clock: only the clock's own settings. */
    data object ClockEdit : Overlay
    data object Doubles : Overlay
    /** Long-press on the clock: the widget-style menu (size, move, style). */
    data object ClockMenu : Overlay
    data object BluetoothNote : Overlay
}

/** Choices of one of the launcher's own widgets, for its long-press menu; null when it has none. */
internal fun widgetOptions(id: Int, size: com.aaideas.launcher.data.WidgetSize): (@Composable () -> Unit)? {
    val opts = com.aaideas.launcher.data.WidgetOptions
    return when (com.aaideas.launcher.data.GlassKind.of(id)) {
        com.aaideas.launcher.data.GlassKind.CALENDAR -> ({
            val ctx = androidx.compose.ui.platform.LocalContext.current
            opts.version
            val form = if (size == com.aaideas.launcher.data.WidgetSize.LARGE) com.aaideas.launcher.ui.Form.LARGE else com.aaideas.launcher.ui.Form.WIDE
            com.aaideas.launcher.ui.ChoiceRow(
                androidx.compose.ui.res.stringResource(R.string.wo_view),
                listOf(com.aaideas.launcher.ui.CalendarView.TODAY to androidx.compose.ui.res.stringResource(R.string.wo_today), com.aaideas.launcher.ui.CalendarView.MONTH to androidx.compose.ui.res.stringResource(R.string.wo_month)),
                com.aaideas.launcher.ui.calendarView(opts.get(ctx, id), form), { opts.set(ctx, id, it.name) },
            )
        })
        com.aaideas.launcher.data.GlassKind.PLAYER -> ({
            val ctx = androidx.compose.ui.platform.LocalContext.current
            opts.version
            val now = com.aaideas.launcher.ui.PlayerProgress.entries.firstOrNull { it.name == opts.get(ctx, id) } ?: com.aaideas.launcher.ui.PlayerProgress.FILL
            com.aaideas.launcher.ui.ChoiceRow(
                androidx.compose.ui.res.stringResource(R.string.wo_progress),
                listOf(com.aaideas.launcher.ui.PlayerProgress.FILL to androidx.compose.ui.res.stringResource(R.string.wo_fill), com.aaideas.launcher.ui.PlayerProgress.EDGE to androidx.compose.ui.res.stringResource(R.string.wo_edge)),
                now, { opts.set(ctx, id, it.name) },
            )
        })
        com.aaideas.launcher.data.GlassKind.PHOTO -> ({
            val ctx = androidx.compose.ui.platform.LocalContext.current
            opts.version
            val store = com.aaideas.launcher.data.GlassStore
            val ask = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok ->
                if (ok || store.canReadGallery(ctx)) opts.set(ctx, id, store.GALLERY)
            }
            val gallery = opts.get(ctx, id) == store.GALLERY
            com.aaideas.launcher.ui.ChoiceRow(
                androidx.compose.ui.res.stringResource(R.string.wo_photos),
                listOf(false to androidx.compose.ui.res.stringResource(R.string.wo_picked), true to androidx.compose.ui.res.stringResource(R.string.wo_gallery)),
                gallery, { g ->
                    if (!g) opts.set(ctx, id, "picked")
                    else if (store.canReadGallery(ctx)) opts.set(ctx, id, store.GALLERY)
                    else ask.launch(store.galleryPermission)
                },
            )
        })
        else -> null
    }
}

/** The tile that grows out of a tapped icon while its app starts. */
private class LaunchTile(val from: Rect, val color: Color, val field: ImageBitmap?, val glyph: ImageBitmap?)

@Composable
private fun LaunchOverlay(t: LaunchTile, p: Float) {
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        val l = t.from.left * (1 - p); val top = t.from.top * (1 - p)
        val r = t.from.right + (size.width - t.from.right) * p
        val b = t.from.bottom + (size.height - t.from.bottom) * p
        val w = r - l; val h = b - top
        val corner = (t.from.width * 0.30f) * (1 - p) + 28.dp.toPx() * p
        val path = androidx.compose.ui.graphics.Path().apply {
            addRoundRect(androidx.compose.ui.geometry.RoundRect(l, top, r, b, androidx.compose.ui.geometry.CornerRadius(corner)))
        }
        clipPath(path) {
            drawRect(t.color)
            t.field?.let {
                drawImage(it, srcSize = androidx.compose.ui.unit.IntSize(it.width, it.height),
                    dstOffset = androidx.compose.ui.unit.IntOffset(l.toInt(), top.toInt()),
                    dstSize = androidx.compose.ui.unit.IntSize(w.toInt().coerceAtLeast(1), h.toInt().coerceAtLeast(1)),
                    filterQuality = androidx.compose.ui.graphics.FilterQuality.Low)
            }
            t.glyph?.let {
                val s = t.from.width * (1 + p * 0.6f)
                drawImage(it, srcSize = androidx.compose.ui.unit.IntSize(it.width, it.height),
                    dstOffset = androidx.compose.ui.unit.IntOffset((l + w / 2 - s / 2).toInt(), (top + h / 2 - s / 2).toInt()),
                    dstSize = androidx.compose.ui.unit.IntSize(s.toInt(), s.toInt()), alpha = (1f - p * 1.4f).coerceIn(0f, 1f))
            }
        }
    }
}

private const val REQ_BIND_WIDGET = 11
private const val REQ_CONFIGURE_WIDGET = 12

class MainActivity : ComponentActivity() {
    private lateinit var prefs: Prefs
    private lateinit var repo: AppRepository
    private lateinit var widgets: WidgetRepository
    /** Widget id waiting for the system "allow" dialog or the widget's own setup screen. */
    private var pendingWidget = -1
    /** "Home" pressed while the launcher is already showing. */
    private val homePressed = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        repo = AppRepository(applicationContext, lifecycleScope)
        repo.iconSizePx = (60 * 1.2f * resources.displayMetrics.density).toInt()
        repo.iconPack = prefs.iconPack
        repo.start()
        widgets = WidgetRepository(this)
        setContent { com.aaideas.launcher.ui.WithUiFont { LauncherRoot() } }
    }

    override fun onStart() {
        super.onStart()
        widgets.startListening()
    }

    override fun onStop() {
        widgets.stopListening()
        super.onStop()
    }

    /** Adding a widget: pick → (system allows binding) → (widget's own setup) → placed. */
    private fun pickWidget(c: WidgetChoice) {
        c.glass?.let { widgets.addGlass(it); return }
        val info = c.info ?: return
        val (id, bound) = widgets.allocate(info)
        pendingWidget = id
        if (bound) { configureOrAdd(id); return }
        val ask = Intent(AppWidgetManager.ACTION_APPWIDGET_BIND)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, info.provider)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER_PROFILE, info.profile)
        runCatching { @Suppress("DEPRECATION") startActivityForResult(ask, REQ_BIND_WIDGET) }
            .onFailure { widgets.discard(id); pendingWidget = -1 }
    }

    private fun configureOrAdd(id: Int) {
        val info = widgets.info(id) ?: run { widgets.discard(id); pendingWidget = -1; return }
        if (widgets.needsConfigure(info) && widgets.startConfigure(this, id, REQ_CONFIGURE_WIDGET)) return
        widgets.add(id); pendingWidget = -1
    }

    @Deprecated("Widget binding and setup still report back here")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        val id = pendingWidget.takeIf { it != -1 } ?: data?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, -1) ?: -1
        if (id == -1) return
        when (requestCode) {
            REQ_BIND_WIDGET -> if (resultCode == RESULT_OK) configureOrAdd(id) else { widgets.discard(id); pendingWidget = -1 }
            REQ_CONFIGURE_WIDGET -> { if (resultCode == RESULT_OK) widgets.add(id) else widgets.discard(id); pendingWidget = -1 }
        }
    }

    override fun onResume() {
        super.onResume()
        Live.launcherVisible = true
        // Callbacks from music apps can be lost while home is in the background: read them again.
        Live.resync(this)
        // Back from Android settings: the over-apps island may now have its permission.
        if (prefs.islandEverywhere) {
            if (com.aaideas.launcher.data.IslandOverlay.allowed(this) && !Live.hasAccess(this)) safeStart(Live.accessIntent())
            prefs.pingIsland()
        }
    }

    override fun onPause() {
        Live.launcherVisible = false
        super.onPause()
    }

    override fun onDestroy() {
        repo.stop()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.hasCategory(Intent.CATEGORY_HOME)) homePressed.tryEmit(Unit)
    }

    private fun isDefaultHome(): Boolean {
        val ri = packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)
        return ri?.activityInfo?.packageName == packageName
    }

    private fun requestDefaultHome() {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val rm = getSystemService(RoleManager::class.java)
            if (rm.isRoleAvailable(RoleManager.ROLE_HOME)) rm.createRequestRoleIntent(RoleManager.ROLE_HOME) else Intent(Settings.ACTION_HOME_SETTINGS)
        } else Intent(Settings.ACTION_HOME_SETTINGS)
        runCatching { startActivityForResult(intent, 1) }
            .onFailure { runCatching { startActivity(Intent(Settings.ACTION_SETTINGS)) } }
    }

    private fun safeStart(intent: Intent) {
        runCatching { startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    @Composable
    private fun LauncherRoot() {
        val context = LocalContext.current
        val density = LocalDensity.current
        val scope = rememberCoroutineScope()
        var window by remember { mutableStateOf(IntSize.Zero) }
        var wallpaper by remember { mutableStateOf<ImageBitmap?>(null) }
        var blurred by remember { mutableStateOf<ImageBitmap?>(null) }
        var frosted by remember { mutableStateOf<ImageBitmap?>(null) }
        var previews by remember { mutableStateOf<Map<WallpaperKind, ImageBitmap>>(emptyMap()) }
        var photoVersion by remember { mutableIntStateOf(0) }
        var overlay by remember { mutableStateOf<Overlay>(Overlay.None) }
        var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
        var weather by remember { mutableStateOf<WeatherNow?>(null) }
        var weatherNote by remember { mutableStateOf<String?>(null) }
        var askedLocation by remember { mutableStateOf(false) }
        var hasLocation by remember { mutableStateOf(hasLocationPermission()) }
        var isDefault by remember { mutableStateOf(isDefaultHome()) }

        // Wallpaper and its blurred copy: made off the main thread whenever the
        // wallpaper, the blur setting or the screen size changes.
        LaunchedEffect(window, prefs.wallpaper, photoVersion) {
            if (window.width == 0) return@LaunchedEffect
            wallpaper = withContext(Dispatchers.Default) {
                com.aaideas.launcher.ui.LiquidLens.stretch = if (prefs.wallpaper == WallpaperKind.PHOTO) Wallpaper.photoStretch(context) else 1f
                Wallpaper.render(context, prefs.wallpaper, window.width, window.height).asImageBitmap()
            }
        }
        LaunchedEffect(wallpaper, prefs.blur) {
            val w = wallpaper ?: return@LaunchedEffect
            blurred = withContext(Dispatchers.Default) {
                Wallpaper.blurred(w.asAndroidBitmap(), prefs.blur, density.density).asImageBitmap()
            }
        }
        // Behind full pages: a much stronger blur, so the home screen doesn't read through.
        LaunchedEffect(wallpaper) {
            val w = wallpaper ?: return@LaunchedEffect
            frosted = withContext(Dispatchers.Default) { Wallpaper.blurred(w.asAndroidBitmap(), 70, density.density).asImageBitmap() }
        }
        // A half-size, lightly softened copy for the liquid lens edge (any photo stays smooth there).
        // Volumetric wallpaper (premium): the subject cut out of the wallpaper, drawn over the clock.
        var depth by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
        val depthOn = prefs.depthWall && (prefs.premiumTest.let { com.aaideas.launcher.data.Premium.unlocked(context) })
        LaunchedEffect(wallpaper, depthOn) {
            depth = null
            val w = wallpaper ?: return@LaunchedEffect
            if (depthOn) depth = com.aaideas.launcher.data.DepthWall.foreground(context, w.asAndroidBitmap())
        }
        var midWall by remember { mutableStateOf<ImageBitmap?>(null) }
        LaunchedEffect(wallpaper) {
            val w = wallpaper ?: return@LaunchedEffect
            midWall = withContext(Dispatchers.Default) { Wallpaper.softened(w.asAndroidBitmap()).asImageBitmap() }
        }
        LaunchedEffect(photoVersion) {
            previews = withContext(Dispatchers.Default) {
                buildMap {
                    for (k in listOf(WallpaperKind.SEA, WallpaperKind.SAND, WallpaperKind.NIGHT)) put(k, Wallpaper.render(context, k, 124, 220).asImageBitmap())
                    if (Wallpaper.hasPhoto(context)) put(WallpaperKind.PHOTO, Wallpaper.render(context, WallpaperKind.PHOTO, 124, 220).asImageBitmap())
                }
            }
        }
        // Clock: tick at the start of every minute.
        LaunchedEffect(Unit) {
            while (true) {
                now = System.currentTimeMillis()
                delay(60_000 - now % 60_000 + 50)
            }
        }
        // Weather: on every return to the home screen, at most every 30 minutes.
        var weatherAt by remember { mutableLongStateOf(0L) }
        LifecycleResumeEffect(hasLocation) {
            isDefault = isDefaultHome()
            now = System.currentTimeMillis()
            if (hasLocation && System.currentTimeMillis() - weatherAt > 30 * 60_000) {
                weatherAt = System.currentTimeMillis()
                scope.launch { refreshWeather(context) { w, note -> if (w != null) weather = w; weatherNote = note; if (w == null) weatherAt = 0L } }
            }
            onPauseOrDispose { }
        }
        val locationAsk = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            hasLocation = ok
            askedLocation = true
            if (ok) scope.launch { weatherNote = getString(R.string.loading); refreshWeather(context) { w, note -> if (w != null) weather = w; weatherNote = note } }
        }
        val photoPick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
            if (uri != null && window.width > 0) scope.launch {
                val ok = withContext(Dispatchers.IO) { Wallpaper.savePhoto(context, uri, window.width, window.height) }
                if (ok) { prefs.changeWallpaper(WallpaperKind.PHOTO); photoVersion++ }
            }
        }

        // The launcher's own widgets: their photo picker and the permissions they may ask for.
        var widgetPhotoFor by remember { mutableIntStateOf(0) }
        var widgetPhotoVersion by remember { mutableIntStateOf(0) }
        // Several photos at once: the widget changes them and puts this day's memories first.
        val widgetPhotoPick = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(50)) { uris: List<Uri> ->
            val id = widgetPhotoFor
            if (uris.isNotEmpty() && id != 0) scope.launch {
                if (withContext(Dispatchers.IO) { com.aaideas.launcher.data.GlassStore.savePhotos(context, id, uris) }) widgetPhotoVersion++
            }
        }
        var permVersion by remember { mutableIntStateOf(0) }
        val askPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { permVersion++ }
        var notificationAccess by remember { mutableStateOf(Live.hasAccess(context)) }
        LifecycleResumeEffect(Unit) { notificationAccess = Live.hasAccess(context); onPauseOrDispose { } }
        val glassActions = remember(widgetPhotoVersion, permVersion, repo.icons, prefs.colors) {
            GlassActions(
                pickPhoto = { id -> widgetPhotoFor = id; widgetPhotoPick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                askBluetooth = { if (Build.VERSION.SDK_INT >= 31) overlay = Overlay.BluetoothNote },
                askCalendar = { askPermission.launch(Manifest.permission.READ_CALENDAR) },
                openAccess = { safeStart(Live.accessIntent()) },
                openCalendar = { safeStart(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALENDAR)) },
                photoVersion = widgetPhotoVersion,
                openOutput = { pkg -> com.aaideas.launcher.data.MediaOutput.open(context, pkg) },
                pickSource = { overlay = Overlay.MediaSources },
                openApp = { pkg -> packageManager.getLaunchIntentForPackage(pkg)?.let { safeStart(it) } },
                resume = { pkg -> if (!Live.switchTo(context, pkg)) packageManager.getLaunchIntentForPackage(pkg)?.let { safeStart(it) } },
            )
        }

        // Home pages: widgets among the icons. Recomputed when apps or widgets change.
        val layoutForPages = remember(repo.apps, repo.dockPackages, repo.favouritePackages, prefs.hidden) {
            HomeLayout.arrange(repo.apps, repo.dockPackages, repo.favouritePackages, prefs.hidden)
        }
        val placedNow = widgets.placed.toList()
        val homePages = remember(layoutForPages, placedNow, prefs.clockDesign, prefs.clockScale, prefs.clockRow, prefs.appSpots) { HomeGrid.pack(layoutForPages.favourites + layoutForPages.rest, placedNow, prefs.clockLook().rows, prefs.clockRow, prefs.appSpots) }
        SideEffect {
            WidgetLongPress.handler = { id -> overlay = Overlay.WidgetMenu(id) }
            com.aaideas.launcher.ui.WidgetDrag.onStart = { overlay = Overlay.None }
        }
        val pager = rememberPagerState(initialPage = HOME_PAGE) { homePages.size }
        LaunchedEffect(Unit) {
            homePressed.collect {
                if (overlay != Overlay.None) overlay = Overlay.None else pager.animateScrollToPage(HOME_PAGE)
            }
        }
        BackHandler(enabled = true) {
            if (overlay != Overlay.None) overlay = Overlay.None
            else scope.launch { pager.animateScrollToPage(HOME_PAGE) }
        }
        // Back while typing a note only ends the typing.
        BackHandler(enabled = com.aaideas.launcher.ui.NoteFocus.active) { com.aaideas.launcher.ui.NoteFocus.clear() }
        LaunchedEffect(overlay, pager.currentPage) { com.aaideas.launcher.ui.NoteFocus.clear() }

        val layout = remember(repo.apps, repo.dockPackages, repo.favouritePackages, prefs.hidden) {
            HomeLayout.arrange(repo.apps, repo.dockPackages, repo.favouritePackages, prefs.hidden)
        }
        // Text colour: dark on a light wallpaper, white on a dark one (or as the owner fixed it).
        val wallIsLight = remember(wallpaper) { wallpaper?.let { isLight(it, top = false) } ?: true }
        val darkText = when (prefs.inkMode) { InkMode.DARK -> true; InkMode.LIGHT -> false; InkMode.AUTO -> wallIsLight }
        val ink = if (darkText) Ink(Color(0xFF1B1F24), Color(0x59FFFFFF)) else Ink(Color.White, Color(0x73000000))
        // Status bar: shown or hidden, transparent, icons white / black / matched to the wallpaper top.
        val wallTopIsLight = remember(wallpaper) { wallpaper?.let { isLight(it, top = true) } ?: darkText }
        // Android's status bar takes every tap over the camera, so the island there could never be
        // touched (owner, 29.11: «вообще не реагирует»). While the island shows something on the home
        // screen it takes the status bar's place, with the time and battery drawn beside it.
        var islandShown by remember { mutableStateOf(false) }
        val islandHasBar = islandShown && prefs.island && !prefs.statusHidden
        LaunchedEffect(prefs.statusIcons, prefs.statusHidden, prefs.statusShade, wallTopIsLight, islandHasBar) {
            val w = this@MainActivity.window
            val c = WindowCompat.getInsetsController(w, w.decorView)
            c.isAppearanceLightStatusBars = when (prefs.statusIcons) {
                StatusIcons.DARK -> true
                StatusIcons.LIGHT -> false
                StatusIcons.AUTO -> wallTopIsLight
            }
            @Suppress("DEPRECATION")
            w.statusBarColor = android.graphics.Color.TRANSPARENT
            if (Build.VERSION.SDK_INT >= 29) w.isStatusBarContrastEnforced = false
            c.systemBarsBehavior = androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            if (prefs.statusHidden || islandHasBar) c.hide(androidx.core.view.WindowInsetsCompat.Type.statusBars())
            else c.show(androidx.core.view.WindowInsetsCompat.Type.statusBars())
        }
        val iconSize = (60 * prefs.iconScale / 100f).dp

        // Screen refresh rate: the highest the screen offers (90/120 Hz), unless the owner turned it off.
        val maxHz = remember { Bench.maxHz(this@MainActivity).roundToInt() }
        fun applyHz() {
            if (prefs.highHz) Bench.preferHz(this@MainActivity, maxHz.toFloat())
            else this@MainActivity.window.let { w -> w.attributes = w.attributes.apply { preferredDisplayModeId = 0 } }
        }
        LaunchedEffect(prefs.highHz) { applyHz() }

        // Smoothness check (Settings → Smoothness): the pages turn by themselves in each glass mode.
        var bench by remember { mutableStateOf<Triple<Int, Int, Bench.Phase>?>(null) }
        var benchResults by remember { mutableStateOf<List<Bench.Result>?>(null) }
        var benchCharging by remember { mutableStateOf(false) }
        fun runBench() {
            overlay = Overlay.None
            scope.launch {
                val phases = buildList {
                    if (LiquidLens.supported) add(Bench.Phase(Bench.Mode.LIQUID, maxHz))
                    add(Bench.Phase(Bench.Mode.PLAIN, maxHz))
                    add(Bench.Phase(Bench.Mode.OFF, maxHz))
                    if (maxHz > 60) {
                        if (LiquidLens.supported) add(Bench.Phase(Bench.Mode.LIQUID, 60))
                        add(Bench.Phase(Bench.Mode.PLAIN, 60))
                    }
                }
                benchCharging = Bench.charging(this@MainActivity)
                val meter = Bench.FrameMeter(this@MainActivity.window)
                val current = Bench.Current(this@MainActivity)
                val out = ArrayList<Bench.Result>()
                val route = listOf(1, 0, 2, 0).filter { it < pager.pageCount }
                for ((i, p) in phases.withIndex()) {
                    bench = Triple(i + 1, phases.size, p)
                    Bench.preferHz(this@MainActivity, p.hz.toFloat())
                    Bench.voteHigh(this@MainActivity, p.hz > 60)
                    pager.scrollToPage(HOME_PAGE)
                    delay(1000)
                    // Warm-up lap, not measured: the first time a look is drawn Android prepares its
                    // GPU programs, which made whichever mode ran first look far slower than it is.
                    for (page in route) { pager.animateScrollToPage(page, animationSpec = androidx.compose.animation.core.tween(420)); delay(80) }
                    pager.scrollToPage(HOME_PAGE)
                    delay(500)
                    current.reset()
                    meter.start(Bench.currentHz(this@MainActivity))
                    val sampler = launch { while (true) { current.sample(); delay(250) } }
                    val end = System.currentTimeMillis() + 8000
                    var k = 0
                    // Page after page with no pause, so fps counts only moving frames (pauses drew nothing and lowered it).
                    while (System.currentTimeMillis() < end) {
                        pager.animateScrollToPage(route[k % route.size], animationSpec = androidx.compose.animation.core.tween(420))
                        k++
                    }
                    sampler.cancel()
                    val m = meter.stop()
                    out += Bench.Result(p, m[0].toInt(), m[1], m[2], m[3], m[4], current.average(), m[5], m[6], m[7], m[8].roundToInt())
                }
                meter.close()
                Bench.voteHigh(this@MainActivity, null)
                applyHz()
                pager.scrollToPage(HOME_PAGE)
                bench = null
                benchResults = out
            }
        }
        val benchMode = bench?.third?.mode

        // Opening an app: our own tile in the app's colour grows from the icon to the whole
        // screen, then the app fades in on top of it. Done by the launcher itself, because phone
        // makers (realme, Xiaomi…) often ignore the animation a launcher asks the system for.
        var launching by remember { mutableStateOf<LaunchTile?>(null) }
        val grow = remember { Animatable(0f) }
        LifecycleResumeEffect(Unit) {
            launching = null
            onPauseOrDispose { }
        }
        fun open(app: AppEntry, r: Rect) {
            overlay = Overlay.None
            val bounds = android.graphics.Rect(r.left.toInt(), r.top.toInt(), r.right.toInt(), r.bottom.toInt())
            val fade = android.app.ActivityOptions.makeCustomAnimation(this@MainActivity, android.R.anim.fade_in, android.R.anim.fade_out).toBundle()
            if (bounds.width() <= 0 || launching != null) { repo.launch(app, bounds, fade); return }
            val icon = repo.icons[app.key]
            launching = LaunchTile(r, Color(prefs.colors[app.key] ?: icon?.let { if (com.aaideas.launcher.ui.manyHues(it)) 0xFF3A3F47.toInt() else it.color } ?: 0xFF64748B.toInt()), null, icon?.glyph?.takeIf { icon.whiteGlyph })
            scope.launch {
                grow.snapTo(0f)
                grow.animateTo(1f, androidx.compose.animation.core.tween(260, easing = androidx.compose.animation.core.FastOutSlowInEasing))
                // The tile now covers the screen: the app scales up from the whole screen, so it seems
                // to appear inside the tile. (A plain custom animation is often replaced by the system's
                // sideways app-to-app slide, above all while Şüşə is not the default home app.)
                val dv = this@MainActivity.window.decorView
                val full = android.app.ActivityOptions.makeScaleUpAnimation(dv, 0, 0, dv.width, dv.height).toBundle()
                repo.launch(app, bounds, full)
                // If the app did not open (or once it has), clear the tile.
                delay(1500)
                launching = null
            }
        }

        Box(
            Modifier.fillMaxSize().onSizeChanged { window = it }.pointerInput(Unit) {
                // A tap anywhere outside the note being typed ends the typing (the tap still works).
                awaitEachGesture {
                    val d = awaitFirstDown(requireUnconsumed = false, pass = androidx.compose.ui.input.pointer.PointerEventPass.Initial)
                    val n = com.aaideas.launcher.ui.NoteFocus
                    if (n.active && !n.bounds.contains(d.position)) n.clear()
                }
            },
        ) {
            wallpaper?.let { Image(it, null, contentScale = ContentScale.FillBounds, modifier = Modifier.fillMaxSize()) }
            if (prefs.statusShade && !prefs.statusHidden) {
                val darkIcons = when (prefs.statusIcons) { StatusIcons.DARK -> true; StatusIcons.LIGHT -> false; StatusIcons.AUTO -> wallTopIsLight }
                val shade = if (darkIcons) Color.White else Color.Black
                Box(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars)
                    .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(shade.copy(alpha = 0.35f), shade.copy(alpha = 0.12f)))))
            }
            CompositionLocalProvider(
                LocalBackdrop provides if (benchMode == Bench.Mode.OFF) Backdrop(null, window, frosted = frosted) else Backdrop(blurred, window, wallpaper, midWall, frosted),
                LocalGlass provides GlassStyle(
                    prefs.whiteness / 100f, prefs.tintStrength / 100f,
                    liquid = LiquidLens.supported && (if (benchMode != null) benchMode == Bench.Mode.LIQUID else prefs.liquid),
                ),
                LocalInk provides ink,
                com.aaideas.launcher.ui.LocalDepth provides depth,
                com.aaideas.launcher.ui.LocalAppPalette provides { pkg: String ->
                    repo.apps.firstOrNull { it.packageName == pkg }?.let { a -> com.aaideas.launcher.ui.Palette.of(repo.icons[a.key], prefs.colors[a.key]) }
                },
                com.aaideas.launcher.ui.LocalClockLook provides prefs.clockLook(),
            ) {
                LaunchedEffect(prefs.iconPack) { repo.iconPack = prefs.iconPack }
                LaunchedEffect(overlay) { if (overlay == Overlay.Clock || overlay == Overlay.ClockEdit) pager.scrollToPage(HOME_PAGE) }
                // A menu closed while an item was only held (not carried): put it back down.
                LaunchedEffect(overlay) {
                    val d = com.aaideas.launcher.ui.WidgetDrag
                    if (overlay == Overlay.None && d.id != null && d.offset == androidx.compose.ui.geometry.Offset.Zero) d.cancel()
                }
                val blurHome = overlay != Overlay.None && overlay != Overlay.Clock && overlay != Overlay.ClockEdit && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                HomeScreen(
                    HomeUi(
                        layout = layout,
                        icons = repo.icons,
                        colors = prefs.colors,
                        iconSize = iconSize,
                        labels = prefs.labels,
                        now = now,
                        weather = weather,
                        weatherNeedsPermission = !hasLocation,
                        showMakeDefault = !isDefault && !prefs.homePrompted,
                        onOpen = ::open,
                        onMenu = { app, r -> overlay = Overlay.Menu(app, r, repo.shortcuts(app)) },
                        onSearch = { overlay = Overlay.Search },
                        onSettings = { overlay = Overlay.Settings },
                        onClock = { safeStart(Intent(AlarmClock.ACTION_SHOW_ALARMS)) },
                        onClockLongPress = { overlay = Overlay.ClockMenu },
                        onClockDrop = { row -> prefs.changeClockRow(row) },
                        searchBar = prefs.searchBar,
                        onAppDrop = { app, page, col, row -> prefs.changeAppSpots(HomeGrid.move(homePages, app.key, page, col, row)) },
                        onWidgetDrop = { id, page, col, row -> widgets.drop(id, page.coerceAtLeast(0), col, row) },
                        onCalendar = { safeStart(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALENDAR)) },
                        weatherNote = weatherNote,
                        onWeather = {
                            when {
                                hasLocation -> scope.launch {
                                    weatherNote = getString(R.string.updating)
                                    refreshWeather(context) { w, note -> if (w != null) weather = w; weatherNote = note }
                                }
                                // Refused for good earlier: the system no longer shows its dialog, open app settings.
                                askedLocation && !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION) ->
                                    safeStart(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                                else -> locationAsk.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
                            }
                        },
                        onMakeDefault = { prefs.changeHomePrompted(); requestDefaultHome() },
                        onDismissMakeDefault = { prefs.changeHomePrompted() },
                        onSwipeDown = { expandNotifications() },
                        onSwipeUp = { overlay = Overlay.Search },
                        pages = homePages,
                        onEmptyLongPress = { p -> overlay = Overlay.HomeMenu(p) },
                        widget = { id, mod ->
                            if (id < 0) GlassWidget(id, glassActions, onLongPress = { overlay = Overlay.WidgetMenu(id) }, modifier = mod)
                            else {
                                val view = remember(id) { widgets.view(id) { overlay = Overlay.WidgetMenu(id) } }
                                if (view != null) {
                                    BoxWithConstraints(mod) {
                                        val wDp = maxWidth.value; val hDp = maxHeight.value
                                        LaunchedEffect(wDp, hDp) { widgets.report(id, wDp, hDp) }
                                        AndroidView(factory = { (view.parent as? android.view.ViewGroup)?.removeView(view); view }, modifier = Modifier.fillMaxSize())
                                    }
                                }
                            }
                        },
                    ),
                    pager = pager,
                    modifier = if (blurHome) Modifier.graphicsLayer { renderEffect = BlurEffect(36f, 36f, TileMode.Clamp) } else Modifier,
                )
                if (islandHasBar && overlay == Overlay.None) com.aaideas.launcher.ui.IslandStatus(
                    now, darkText = when (prefs.statusIcons) { StatusIcons.DARK -> true; StatusIcons.LIGHT -> false; StatusIcons.AUTO -> wallTopIsLight },
                )
                if (prefs.island && overlay == Overlay.None && bench == null) DynamicIsland(
                    onOpen = { pi -> runCatching { pi?.send() } },
                    onOpenApp = { pkg -> packageManager.getLaunchIntentForPackage(pkg)?.let { safeStart(it) } },
                    onShown = { islandShown = it },
                ) else SideEffect { islandShown = false }
                // Menus and windows open with a soft fade and a slight grow, and close the same way
                // (owner, 29.11); Settings → Плавность can turn it off.
                androidx.compose.animation.AnimatedContent(
                    targetState = overlay,
                    transitionSpec = {
                        (if (!prefs.animations) androidx.compose.animation.EnterTransition.None togetherWith androidx.compose.animation.ExitTransition.None
                        else (androidx.compose.animation.fadeIn(androidx.compose.animation.core.tween(220)) +
                            androidx.compose.animation.scaleIn(androidx.compose.animation.core.tween(260, easing = androidx.compose.animation.core.FastOutSlowInEasing), initialScale = 0.94f)) togetherWith
                            (androidx.compose.animation.fadeOut(androidx.compose.animation.core.tween(160)) +
                                androidx.compose.animation.scaleOut(androidx.compose.animation.core.tween(160), targetScale = 0.97f)))
                            // No size animation: it grew the page out of the top-left corner (owner, 29.11).
                            .using(null)
                    },
                    modifier = Modifier.fillMaxSize(),
                    contentKey = { it::class },
                    label = "overlay",
                ) { o ->
                    when (o) {
                    Overlay.None -> Unit
                    Overlay.Search -> SearchOverlay(
                        apps = layout.dock + layout.favourites + layout.rest,
                        icons = repo.icons, colors = prefs.colors, iconSize = iconSize,
                        onOpen = ::open,
                        onMenu = { app, r -> overlay = Overlay.Menu(app, r, repo.shortcuts(app)) },
                        onWebSearch = { q ->
                            overlay = Overlay.None
                            safeStart(Intent(Intent.ACTION_WEB_SEARCH).putExtra(android.app.SearchManager.QUERY, q))
                        },
                        onDismiss = { overlay = Overlay.None },
                    )
                    Overlay.Settings -> SettingsOverlay(
                        SettingsUi(
                            prefs = prefs,
                            previews = previews,
                            hiddenApps = repo.apps.filter { it.key in prefs.hidden },
                            isDefault = isDefault,
                            onPickPhoto = { photoPick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            onMakeDefault = { requestDefaultHome() },
                            onBack = { overlay = Overlay.None },
                            extra = { UpdateSettingsRow() },
                            notificationAccess = notificationAccess,
                            onAccess = { safeStart(Live.accessIntent()) },
                            onBench = { runBench() },
                            premium = (prefs.premiumTest.let { com.aaideas.launcher.data.Premium.unlocked(context) }),
                            onIslandEverywhere = { on ->
                                prefs.changeIslandEverywhere(on)
                                if (on) when {
                                    !com.aaideas.launcher.data.IslandOverlay.allowed(context) -> safeStart(com.aaideas.launcher.data.IslandOverlay.askIntent(context))
                                    !Live.hasAccess(context) -> safeStart(Live.accessIntent())
                                }
                            },
                            maxHz = maxHz,
                            onClock = { overlay = Overlay.Clock },
                            onDoubles = { overlay = Overlay.Doubles },
                        ),
                    )
                    Overlay.Doubles -> {
                        val version = Live.shownVersion
                        val apps = remember(version, repo.apps, repo.icons) {
                            val fixed = Live.fixedApps(context)
                            Live.shownApps(context).filter { it.pkg != packageName && it.pkg != "android" && it.pkg != "com.android.systemui" }.map { s ->
                                val e = repo.apps.firstOrNull { it.packageName == s.pkg }
                                val label = e?.label ?: runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(s.pkg, 0)).toString() }.getOrDefault(s.pkg)
                                com.aaideas.launcher.ui.DoubleApp(s.pkg, label, e?.let { repo.icons[it.key] }, e?.let { prefs.colors[it.key] }, s.pkg in fixed)
                            }
                        }
                        com.aaideas.launcher.ui.DoublesOverlay(
                            apps, notificationAccess,
                            onOpen = { pkg ->
                                Live.markFixed(context, pkg)
                                safeStart(Live.notificationSettings(Live.Shown(pkg, null)))
                            },
                            onAccess = { safeStart(Live.accessIntent()) },
                            onBack = { overlay = Overlay.Settings },
                        )
                    }
                    Overlay.WidgetPicker -> {
                        var choices by remember { mutableStateOf<List<WidgetChoice>?>(null) }
                        LaunchedEffect(Unit) { choices = widgets.glassChoices() + withContext(Dispatchers.Default) { widgets.choices() } }
                        WidgetPickerOverlay(choices, onPick = { overlay = Overlay.None; pickWidget(it) }, onBack = { overlay = Overlay.None })
                    }
                    is Overlay.WidgetMenu -> {
                        val i = widgets.cardOf(o.id)
                        if (i < 0) { overlay = Overlay.None } else {
                            val shown = HomeGrid.pageOf(homePages, o.id).coerceAtLeast(0)
                            WidgetMenuOverlay(
                                size = widgets.placed[i].size,
                                onSize = { widgets.resize(o.id, it) },
                                sizes = widgets.allowedSizes(o.id, widgets.placed[i].size),
                                canEarlier = i > 0, canLater = i < widgets.placed.lastIndex, canPrevPage = shown > 0,
                                onEarlier = { widgets.move(o.id, -1); overlay = Overlay.None },
                                onLater = { widgets.move(o.id, 1); overlay = Overlay.None },
                                onPrevPage = { widgets.toPage(o.id, shown - 1); overlay = Overlay.None; scope.launch { pager.animateScrollToPage(shown - 1) } },
                                onNextPage = { widgets.toPage(o.id, shown + 1); overlay = Overlay.None; scope.launch { pager.animateScrollToPage(shown + 1) } },
                                onRemove = { widgets.remove(o.id); overlay = Overlay.None },
                                onDismiss = { overlay = Overlay.None },
                                onStack = if (i in 0 until widgets.placed.lastIndex) ({ widgets.stackWithNext(o.id); overlay = Overlay.None }) else null,
                                onUnstack = if (widgets.placed[i].members.size > 1) ({ widgets.unstack(o.id); overlay = Overlay.None }) else null,
                                options = widgetOptions(o.id, widgets.placed[i].size),
                            )
                        }
                    }
                    Overlay.BluetoothNote -> com.aaideas.launcher.ui.PermissionNote(
                        androidx.compose.ui.res.stringResource(R.string.bt_note_title), androidx.compose.ui.res.stringResource(R.string.bt_note_text),
                        onAllow = { overlay = Overlay.None; if (Build.VERSION.SDK_INT >= 31) askPermission.launch(Manifest.permission.BLUETOOTH_CONNECT) },
                        onDismiss = { overlay = Overlay.None },
                    )
                    Overlay.ClockMenu -> {
                        val rows = prefs.clockLook().rows
                        val at = prefs.clockRow.coerceIn(0, HomeGrid.ROWS - rows.coerceAtMost(HomeGrid.ROWS))
                        com.aaideas.launcher.ui.ClockMenuOverlay(
                            scale = prefs.clockScale,
                            onScale = prefs::changeClockScale,
                            canEarlier = at > 0, canLater = at + rows < HomeGrid.ROWS,
                            onEarlier = { prefs.changeClockRow(at - 1); overlay = Overlay.None },
                            onLater = { prefs.changeClockRow(at + 1); overlay = Overlay.None },
                            onStyle = { overlay = Overlay.ClockEdit },
                            onDismiss = { overlay = Overlay.None },
                        )
                    }
                    Overlay.MediaSources -> {
                        val pkgs = remember { com.aaideas.launcher.data.MediaSources.list(context, Live.recentSources(context)) }
                        val apps = pkgs.mapNotNull { p -> repo.apps.firstOrNull { it.packageName == p } }
                        MediaSourcesOverlay(
                            apps, repo.icons, prefs.colors, Live.media?.pkg,
                            onPick = { app ->
                                overlay = Overlay.None
                                if (!Live.switchTo(context, app.packageName)) repo.launch(app, android.graphics.Rect(), null)
                            },
                            onDismiss = { overlay = Overlay.None },
                        )
                    }
                    Overlay.Clock, Overlay.ClockEdit -> com.aaideas.launcher.ui.StyleOverlay(
                        com.aaideas.launcher.ui.StyleUi(
                            prefs = prefs,
                            previews = previews,
                            premium = (prefs.premiumTest.let { com.aaideas.launcher.data.Premium.unlocked(context) }),
                            onPickPhoto = { photoPick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            onBack = { overlay = Overlay.None },
                            iconPacks = remember { com.aaideas.launcher.data.IconPacks.installed(context) },
                            clockOnly = o == Overlay.ClockEdit,
                        ),
                    )
                    is Overlay.HomeMenu -> HomeMenuOverlay(
                        onAddWidget = { widgets.targetPage = o.page; overlay = Overlay.WidgetPicker },
                        onSettings = { overlay = Overlay.Settings },
                        onStyle = { overlay = Overlay.Clock },
                        onDismiss = { overlay = Overlay.None },
                    )
                    is Overlay.Menu -> AppMenuOverlay(
                        app = o.app, anchor = o.anchor, icon = repo.icons[o.app.key], customColor = prefs.colors[o.app.key],
                        iconSize = iconSize, shortcuts = o.shortcuts,
                        onShortcut = { overlay = Overlay.None; repo.startShortcut(it) },
                        onColor = { prefs.setColor(o.app.key, it); overlay = Overlay.None },
                        onDetails = { overlay = Overlay.None; repo.openDetails(o.app) },
                        onHide = { prefs.hide(o.app.key); overlay = Overlay.None },
                        onUninstall = { overlay = Overlay.None; repo.uninstall(o.app) },
                        onDismiss = { overlay = Overlay.None },
                    )
                }
                }
                bench?.let { (step, total, phase) ->
                    Box(Modifier.fillMaxSize().clickable(MutableInteractionSource(), null) { })
                    BenchProgress(step, total, phase)
                }
                benchResults?.let { r ->
                    BenchResultOverlay(
                        r, benchCharging,
                        onShare = {
                            val text = Bench.report(r, "${Build.MANUFACTURER} ${Build.MODEL}", benchCharging)
                            safeStart(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))
                        },
                        onClose = { benchResults = null },
                    )
                }
                UpdateBanner()
                launching?.let { LaunchOverlay(it, grow.value) }
            }
        }
    }

    /** Whether the wallpaper is light: its top strip (under the status bar) or the whole of it. */
    private fun isLight(img: ImageBitmap, top: Boolean): Boolean {
        val b = img.asAndroidBitmap()
        val h = if (top) (b.height * 0.04f).toInt().coerceAtLeast(1) else b.height
        val step = if (top) 2 else 16
        var sum = 0.0; var n = 0
        for (y in 0 until h step step) for (x in 0 until b.width step 8) {
            val c = b.getPixel(x, y)
            sum += 0.2126 * ((c shr 16) and 0xFF) + 0.7152 * ((c shr 8) and 0xFF) + 0.0722 * (c and 0xFF); n++
        }
        return n > 0 && sum / n > 150
    }

    private suspend fun refreshWeather(context: android.content.Context, done: (WeatherNow?, String?) -> Unit) {
        when (val r = Weather.load(context)) {
            is Weather.Result.Ok -> done(r.now, null)
            is Weather.Result.Fail -> done(null, r.why)
        }
    }

    /**
     * Pulls down the notification shade, as every launcher does on a swipe down.
     * StatusBarManager.expandNotificationsPanel is not in the public SDK, but launchers are
     * allowed to call it (EXPAND_STATUS_BAR is a normal permission).
     */
    @android.annotation.SuppressLint("WrongConstant")
    private fun expandNotifications() {
        runCatching {
            val sbm = getSystemService("statusbar")
            Class.forName("android.app.StatusBarManager").getMethod("expandNotificationsPanel").invoke(sbm)
        }
    }

    private fun hasLocationPermission() =
        checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
}

