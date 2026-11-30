package com.aaideas.launcher.data

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.content.Intent
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * What is happening on the phone right now, for the island and the player widget: music,
 * a call, a running timer and the newest notification. Filled by [LiveListener], which the
 * owner switches on once in Android's "Notification access" settings. Nothing leaves the phone.
 */
object Live {
    class Media(
        val title: String, val artist: String, val art: Bitmap?, val playing: Boolean,
        val pkg: String, val controller: MediaController?,
        /** Length in ms (0 when the app doesn't say), and the position at [updatedAt] (elapsedRealtime). */
        val duration: Long = 0, val position: Long = 0, val updatedAt: Long = 0, val speed: Float = 1f,
    ) {
        /** Where playback is now, moving on while it plays. */
        fun positionAt(now: Long): Long {
            val p = if (playing && updatedAt > 0) position + ((now - updatedAt) * speed).toLong() else position
            return if (duration > 0) p.coerceIn(0, duration) else p.coerceAtLeast(0)
        }
    }
    /** A call or timer: [base] is when the chronometer started (counts up) or ends (counts down). */
    class Running(val title: String, val text: String, val base: Long, val down: Boolean, val pkg: String, val open: android.app.PendingIntent?)
    class Note(val key: String, val pkg: String, val title: String, val text: String, val icon: Icon?, val at: Long, val open: android.app.PendingIntent?)

    var media by mutableStateOf<Media?>(null); private set
    var call by mutableStateOf<Running?>(null); private set
    var timer by mutableStateOf<Running?>(null); private set
    var latest by mutableStateOf<Note?>(null); private set
    /** The launcher's home screen is showing (then the over-apps island steps aside). */
    var launcherVisible by mutableStateOf(false)
    /** Bumped when the owner taps outside the over-apps island. */
    var outsideTaps by mutableStateOf(0)
    /** Whether the owner has given the launcher notification access. */
    var connected by mutableStateOf(false); internal set

    fun hasAccess(context: Context): Boolean =
        Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty()
            .contains(ComponentName(context, LiveListener::class.java).flattenToString())

    fun accessIntent() = android.content.Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")

    // --- media -------------------------------------------------------------------------
    private var sessions: MediaSessionManager? = null
    private var current: MediaController? = null
    private val main = Handler(Looper.getMainLooper())
    private var component: ComponentName? = null
    private var all: List<MediaController> = emptyList()
    /** Each session's callback, with the controller it was registered on (needed to take it off again). */
    private val watched = HashMap<MediaSession.Token, Pair<MediaController, MediaController.Callback>>()
    private val sessionsChanged = MediaSessionManager.OnActiveSessionsChangedListener { pick(it) }
    private var store: android.content.SharedPreferences? = null
    private var cacheDir: java.io.File? = null
    /** The source the owner chose in the player; wins while it has a session. */
    private var preferred: String? = null

    internal fun startMedia(context: Context) {
        component = ComponentName(context, LiveListener::class.java)
        store = context.getSharedPreferences("media", Context.MODE_PRIVATE)
        cacheDir = context.cacheDir
        sessions = context.getSystemService(MediaSessionManager::class.java)
        runCatching {
            sessions?.removeOnActiveSessionsChangedListener(sessionsChanged)
            sessions?.addOnActiveSessionsChangedListener(sessionsChanged, component, main)
            pick(sessions?.getActiveSessions(component))
        }
    }

    internal fun stopMedia() {
        runCatching { sessions?.removeOnActiveSessionsChangedListener(sessionsChanged) }
        watch(emptyList()); current = null; media = null; sessions = null
    }

    /** Every session is watched, so the player follows whichever app starts playing. */
    private fun watch(list: List<MediaController>) {
        val keep = list.map { it.sessionToken }.toSet()
        watched.keys.filter { it !in keep }.forEach { t -> watched.remove(t)?.let { (c, cb) -> runCatching { c.unregisterCallback(cb) } } }
        for (c in list) if (c.sessionToken !in watched) {
            val cb = object : MediaController.Callback() {
                override fun onPlaybackStateChanged(state: PlaybackState?) = choose()
                override fun onMetadataChanged(metadata: MediaMetadata?) = choose()
                override fun onSessionDestroyed() { pick(sessions?.let { runCatching { it.getActiveSessions(component) }.getOrNull() }) }
            }
            c.registerCallback(cb, main); watched[c.sessionToken] = c to cb
        }
        all = list
    }

    private fun pick(list: List<MediaController>?) { watch(list.orEmpty()); choose() }

    /**
     * Reads every session again and registers fresh callbacks. Android drops a callback when a
     * call to it fails (for example while the launcher sat frozen in the background), and from
     * then on the player would show a finished song forever. Called when home comes back.
     */
    fun resync(context: Context) {
        if (!hasAccess(context)) return
        if (sessions == null) {
            // Notification access is on, but the listener is not running (after an update, or
            // the system stopped it): ask Android to start it again, and read the sessions now.
            runCatching { NotificationListenerService.requestRebind(ComponentName(context, LiveListener::class.java)) }
            component = ComponentName(context, LiveListener::class.java)
            store = context.getSharedPreferences("media", Context.MODE_PRIVATE)
            cacheDir = context.cacheDir
            sessions = context.getSystemService(MediaSessionManager::class.java)
            runCatching { sessions?.addOnActiveSessionsChangedListener(sessionsChanged, component, main) }
        }
        runCatching {
            val list = sessions?.getActiveSessions(component)
            watched.values.forEach { (c, cb) -> runCatching { c.unregisterCallback(cb) } }
            watched.clear()
            pick(list)
        }
    }

    /**
     * A cheap check while the player is on screen: if what the app says now differs from what is
     * shown (a missed update), everything is read again.
     */
    fun check(context: Context) {
        val shown = media ?: return
        val c = current
        if (c == null) { if (shown.playing) resync(context); return }
        val st = runCatching { c.playbackState }.getOrNull()
        val title = runCatching { c.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE) }.getOrNull().orEmpty()
        val stale = if (title.isEmpty()) shown.controller != null // the app closed its session
            else shown.controller?.sessionToken != c.sessionToken || title != shown.title ||
                (st?.state == PlaybackState.STATE_PLAYING) != shown.playing || (st?.lastPositionUpdateTime ?: 0) != shown.updatedAt
        if (stale) resync(context)
    }


    /** Playing wins; then the owner's chosen source; then the most recent session. */
    private fun choose() {
        current = all.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
            ?: all.firstOrNull { it.packageName == preferred } ?: all.firstOrNull()
        refreshMedia()
    }

    /** Apps that played here before, newest first (for the source list). */
    fun recentSources(context: Context): List<String> =
        context.getSharedPreferences("media", Context.MODE_PRIVATE).getString("sources", "").orEmpty().split(',').filter { it.isNotEmpty() }

    /**
     * Switch the player to [pkg]: its session plays if it has one; otherwise the app gets a
     * "play" media key (most players resume). Returns false when the app has to be opened instead.
     */
    fun switchTo(context: Context, pkg: String): Boolean {
        preferred = pkg
        all.firstOrNull { it.packageName == pkg }?.let { c ->
            all.filter { it.packageName != pkg && it.playbackState?.state == PlaybackState.STATE_PLAYING }.forEach { it.transportControls.pause() }
            c.transportControls.play(); choose(); return true
        }
        val key = { action: Int -> Intent(Intent.ACTION_MEDIA_BUTTON).setPackage(pkg)
            .putExtra(Intent.EXTRA_KEY_EVENT, android.view.KeyEvent(action, android.view.KeyEvent.KEYCODE_MEDIA_PLAY)) }
        val receivers = context.packageManager.queryBroadcastReceivers(Intent(Intent.ACTION_MEDIA_BUTTON).setPackage(pkg), 0)
        if (receivers.isEmpty()) return false
        runCatching { context.sendBroadcast(key(android.view.KeyEvent.ACTION_DOWN)); context.sendBroadcast(key(android.view.KeyEvent.ACTION_UP)) }
        return true
    }

    private fun refreshMedia() {
        val c = current ?: run { media = last; return }
        val m = c.metadata
        val title = m?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        if (title.isEmpty()) { media = last; return }
        // Covers can be 1000+ px; the island and widget show them at most ~100 dp. A small copy
        // keeps every frame of the island's animation light.
        val art = (m?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: m?.getBitmap(MediaMetadata.METADATA_KEY_ART))?.let { b ->
            val side = 320
            if (b.width <= side && b.height <= side) b
            else { val k = side / maxOf(b.width, b.height).toFloat(); android.graphics.Bitmap.createScaledBitmap(b, (b.width * k).toInt().coerceAtLeast(1), (b.height * k).toInt().coerceAtLeast(1), true) }
        }
        val now = Media(
            title = title,
            artist = m?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: m?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST).orEmpty(),
            art = art,
            playing = c.playbackState?.state == PlaybackState.STATE_PLAYING,
            pkg = c.packageName,
            controller = c,
            duration = m?.getLong(MediaMetadata.METADATA_KEY_DURATION)?.coerceAtLeast(0) ?: 0,
            position = c.playbackState?.position?.coerceAtLeast(0) ?: 0,
            updatedAt = c.playbackState?.lastPositionUpdateTime ?: 0,
            speed = c.playbackState?.playbackSpeed?.takeIf { it > 0f } ?: 1f,
        )
        media = now
        remember(now)
    }

    /** What played last, kept for when no app has a session (after a restart too). */
    private var lastCache: Media? = null
    private val last: Media?
        get() = lastCache ?: store?.let { sp ->
            val t = sp.getString("title", null) ?: return@let null
            val art = cacheDir?.let { java.io.File(it, "last-art.png") }?.takeIf { it.exists() }?.let { android.graphics.BitmapFactory.decodeFile(it.path) }
            Media(t, sp.getString("artist", "").orEmpty(), art, false, sp.getString("pkg", "").orEmpty(), null).also { lastCache = it }
        }

    private fun remember(m: Media) {
        val sp = store ?: return
        val changed = sp.getString("title", null) != m.title || sp.getString("pkg", null) != m.pkg
        lastCache = Media(m.title, m.artist, m.art, false, m.pkg, null)
        if (!changed) return
        val sources = (listOf(m.pkg) + sp.getString("sources", "").orEmpty().split(',')).filter { it.isNotEmpty() }.distinct().take(8)
        sp.edit().putString("title", m.title).putString("artist", m.artist).putString("pkg", m.pkg).putString("sources", sources.joinToString(",")).apply()
        val art = m.art
        val dir = cacheDir
        if (art != null && dir != null) Thread {
            runCatching {
                val scaled = android.graphics.Bitmap.createScaledBitmap(art, 192, 192 * art.height / maxOf(1, art.width), true)
                java.io.File(dir, "last-art.png").outputStream().use { scaled.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
            }
        }.start()
    }

    // --- notifications -----------------------------------------------------------------
    /** An app whose notifications the island has shown, with the channel of the newest one. */
    class Shown(val pkg: String, val channel: String?)
    private var shownStore: android.content.SharedPreferences? = null
    /** Bumped when [shownApps] changes, so the settings list redraws. */
    var shownVersion by mutableStateOf(0); private set

    internal fun startShown(context: Context) { shownStore = context.getSharedPreferences("island_apps", Context.MODE_PRIVATE) }

    /**
     * Apps the island has shown, newest first. Android lets no app hide another app's pop-ups,
     * so Settings lists these and opens each one's notification settings to switch them off there.
     */
    fun shownApps(context: Context): List<Shown> =
        context.getSharedPreferences("island_apps", Context.MODE_PRIVATE).getString("apps", "").orEmpty()
            .split(',').filter { it.isNotEmpty() }.map { e -> e.split('|', limit = 2).let { Shown(it[0], it.getOrNull(1)?.takeIf { c -> c.isNotEmpty() }) } }

    /** Apps the owner already opened from that list. */
    fun fixedApps(context: Context): Set<String> =
        context.getSharedPreferences("island_apps", Context.MODE_PRIVATE).getString("fixed", "").orEmpty().split(',').filter { it.isNotEmpty() }.toSet()

    fun markFixed(context: Context, pkg: String) {
        val sp = context.getSharedPreferences("island_apps", Context.MODE_PRIVATE)
        sp.edit().putString("fixed", (fixedApps(context) + pkg).joinToString(",")).apply()
        shownVersion++
    }

    /** Android's notification page of the app, where its pop-ups (banners) are switched off for all its channels. */
    fun notificationSettings(s: Shown): Intent =
        if (android.os.Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, s.pkg)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", s.pkg, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    private fun rememberShown(sbn: StatusBarNotification) {
        val sp = shownStore ?: return
        val channel = (if (android.os.Build.VERSION.SDK_INT >= 26) sbn.notification.channelId else null).orEmpty().replace(",", "").replace("|", "")
        val old = sp.getString("apps", "").orEmpty()
        val entry = "${sbn.packageName}|$channel"
        if (old == entry || old.startsWith("$entry,")) return
        val list = (listOf(entry) + old.split(',').filter { it.isNotEmpty() && it.substringBefore('|') != sbn.packageName }).take(30)
        sp.edit().putString("apps", list.joinToString(",")).apply()
        shownVersion++
    }

    internal fun posted(sbn: StatusBarNotification, ownPackage: String) {
        val n = sbn.notification
        val x = n.extras
        val title = x.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = x.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val chrono = x.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER)
        val down = android.os.Build.VERSION.SDK_INT >= 24 && x.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN)
        when {
            n.category == Notification.CATEGORY_CALL && sbn.isOngoing -> {
                call = Running(title, text, n.`when`, false, sbn.packageName, n.contentIntent); rememberShown(sbn)
            }
            (n.category == Notification.CATEGORY_STOPWATCH || n.category == Notification.CATEGORY_ALARM || (chrono && sbn.isOngoing)) &&
                n.category != Notification.CATEGORY_CALL && n.category != Notification.CATEGORY_TRANSPORT ->
                { timer = Running(title, text, if (chrono) n.`when` else 0L, down, sbn.packageName, n.contentIntent); rememberShown(sbn) }
            // Clock apps that draw their own stopwatch or timer (Xiaomi, Samsung): no chronometer
            // flag, just an ongoing notification whose text they update.
            sbn.isOngoing && isClockApp(sbn.packageName) && n.category != Notification.CATEGORY_TRANSPORT ->
                { timer = Running(title, text, if (chrono) n.`when` else 0L, down, sbn.packageName, n.contentIntent); rememberShown(sbn) }
            n.category == Notification.CATEGORY_TRANSPORT || sbn.isOngoing -> Unit
            sbn.packageName == ownPackage || n.flags and Notification.FLAG_GROUP_SUMMARY != 0 || title.isEmpty() -> Unit
            else -> { latest = Note(sbn.key, sbn.packageName, title, text, n.smallIcon, sbn.postTime, n.contentIntent); rememberShown(sbn) }
        }
    }

    private fun isClockApp(pkg: String) = pkg.contains("deskclock") || pkg.contains("clockpackage") || pkg.endsWith(".clock") || pkg.contains(".clock.")

    internal fun removed(sbn: StatusBarNotification) {
        if (call?.let { it.pkg == sbn.packageName && sbn.notification.category == Notification.CATEGORY_CALL } == true) call = null
        if (timer?.let { it.pkg == sbn.packageName && sbn.isOngoing } == true) timer = null
        if (latest?.key == sbn.key) latest = null
    }

    internal fun cleared() { call = null; timer = null; latest = null }

    fun dismissLatest() { latest = null }
}

/** Android calls this once the owner allows notification access; it only reads, never posts. */
class LiveListener : NotificationListenerService() {
    private var overlay: IslandOverlay? = null
    private val prefsListener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key -> if (key == "islandEverywhere" || key == "islandPing" || key == "premium") syncOverlay() }

    /** The over-apps island (premium) runs inside this service, which Android keeps alive anyway. */
    private fun syncOverlay() {
        val want = getSharedPreferences("launcher", MODE_PRIVATE).getBoolean("islandEverywhere", false) &&
            Premium.unlocked(this) && IslandOverlay.allowed(this)
        if (want && overlay == null) overlay = IslandOverlay(this).also { it.show() }
        if (!want) { overlay?.hide(); overlay = null }
    }

    override fun onListenerConnected() {
        Live.connected = true
        Live.startShown(this)
        Live.startMedia(this)
        getSharedPreferences("launcher", MODE_PRIVATE).registerOnSharedPreferenceChangeListener(prefsListener)
        syncOverlay()
        runCatching { activeNotifications?.sortedBy { it.postTime }?.forEach { Live.posted(it, packageName) } }
    }

    override fun onListenerDisconnected() {
        getSharedPreferences("launcher", MODE_PRIVATE).unregisterOnSharedPreferenceChangeListener(prefsListener)
        overlay?.hide(); overlay = null
        Live.connected = false
        Live.stopMedia()
        Live.cleared()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) = Live.posted(sbn, packageName)
    override fun onNotificationRemoved(sbn: StatusBarNotification) = Live.removed(sbn)
}
