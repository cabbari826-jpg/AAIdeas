package com.aaideas.launcher.data

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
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
    )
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
    private val callback = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = refreshMedia()
        override fun onMetadataChanged(metadata: MediaMetadata?) = refreshMedia()
        override fun onSessionDestroyed() { pick(sessions?.let { runCatching { it.getActiveSessions(component) }.getOrNull() }) }
    }
    private var component: ComponentName? = null
    private val sessionsChanged = MediaSessionManager.OnActiveSessionsChangedListener { pick(it) }

    internal fun startMedia(context: Context) {
        component = ComponentName(context, LiveListener::class.java)
        sessions = context.getSystemService(MediaSessionManager::class.java)
        runCatching {
            sessions?.addOnActiveSessionsChangedListener(sessionsChanged, component, main)
            pick(sessions?.getActiveSessions(component))
        }
    }

    internal fun stopMedia() {
        runCatching { sessions?.removeOnActiveSessionsChangedListener(sessionsChanged) }
        current?.unregisterCallback(callback); current = null; media = null
    }

    /** The playing session wins; otherwise the most recent one. */
    private fun pick(list: List<MediaController>?) {
        val next = list?.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: list?.firstOrNull()
        if (next?.sessionToken != current?.sessionToken) {
            current?.unregisterCallback(callback)
            current = next
            next?.registerCallback(callback, main)
        }
        refreshMedia()
    }

    private fun refreshMedia() {
        val c = current ?: run { media = null; return }
        val m = c.metadata
        val title = m?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        if (title.isEmpty()) { media = null; return }
        media = Media(
            title = title,
            artist = m?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: m?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST).orEmpty(),
            art = m?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: m?.getBitmap(MediaMetadata.METADATA_KEY_ART),
            playing = c.playbackState?.state == PlaybackState.STATE_PLAYING,
            pkg = c.packageName,
            controller = c,
        )
    }

    // --- notifications -----------------------------------------------------------------
    internal fun posted(sbn: StatusBarNotification, ownPackage: String) {
        val n = sbn.notification
        val x = n.extras
        val title = x.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = x.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val chrono = x.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER)
        val down = android.os.Build.VERSION.SDK_INT >= 24 && x.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN)
        when {
            n.category == Notification.CATEGORY_CALL && sbn.isOngoing ->
                call = Running(title, text, n.`when`, false, sbn.packageName, n.contentIntent)
            (n.category == Notification.CATEGORY_STOPWATCH || n.category == Notification.CATEGORY_ALARM || (chrono && sbn.isOngoing)) &&
                n.category != Notification.CATEGORY_CALL && n.category != Notification.CATEGORY_TRANSPORT ->
                timer = Running(title, text, n.`when`, down, sbn.packageName, n.contentIntent)
            n.category == Notification.CATEGORY_TRANSPORT || sbn.isOngoing -> Unit
            sbn.packageName == ownPackage || n.flags and Notification.FLAG_GROUP_SUMMARY != 0 || title.isEmpty() -> Unit
            else -> latest = Note(sbn.key, sbn.packageName, title, text, n.smallIcon, sbn.postTime, n.contentIntent)
        }
    }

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
    private val prefsListener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key -> if (key == "islandEverywhere" || key == "islandPing") syncOverlay() }

    /** The over-apps island (premium) runs inside this service, which Android keeps alive anyway. */
    private fun syncOverlay() {
        val want = getSharedPreferences("launcher", MODE_PRIVATE).getBoolean("islandEverywhere", false) &&
            Premium.unlocked(this) && IslandOverlay.allowed(this)
        if (want && overlay == null) overlay = IslandOverlay(this).also { it.show() }
        if (!want) { overlay?.hide(); overlay = null }
    }

    override fun onListenerConnected() {
        Live.connected = true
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
