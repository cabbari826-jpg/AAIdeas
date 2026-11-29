package com.aaideas.launcher.data

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.LauncherActivityInfo
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.UserHandle
import android.os.UserManager
import android.provider.MediaStore
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.Collator
import java.util.Locale

/** One launchable activity. [key] is stable across restarts (component + user serial). */
data class AppEntry(
    val key: String,
    val label: String,
    val component: ComponentName,
    val user: UserHandle?,
) {
    val packageName: String get() = component.packageName
}

/** What the home screen shows: dock, the four apps on page one, and the rest in pages. */
data class HomeLayout(
    val dock: List<AppEntry>,
    val favourites: List<AppEntry>,
    val rest: List<AppEntry>,
) {
    fun pages(perPage: Int): List<List<AppEntry>> = rest.chunked(perPage)

    companion object {
        /**
         * Pure arrangement so it can be tested: dock = phone, messages, browser, camera;
         * page one = gallery, mail, maps, music; everything else alphabetically.
         * Hidden apps are left out everywhere.
         */
        fun arrange(
            all: List<AppEntry>,
            dockPackages: List<String?>,
            favouritePackages: List<String?>,
            hidden: Set<String>,
        ): HomeLayout {
            val visible = all.filter { it.key !in hidden }
            val used = HashSet<String>()
            fun pick(pkgs: List<String?>) = pkgs.mapNotNull { p ->
                visible.firstOrNull { it.packageName == p && it.key !in used }?.also { used += it.key }
            }
            val dock = pick(dockPackages)
            val fav = pick(favouritePackages)
            val collator = Collator.getInstance(Locale.getDefault()).apply { strength = Collator.PRIMARY }
            val rest = visible.filter { it.key !in used }.sortedWith { a, b -> collator.compare(a.label, b.label) }
            return HomeLayout(dock, fav, rest)
        }
    }
}

/** Loads installed apps through LauncherApps and keeps the list fresh on installs/removals. */
class AppRepository(private val context: Context, private val scope: CoroutineScope) {
    private val launcherApps = context.getSystemService(LauncherApps::class.java)
    private val userManager = context.getSystemService(UserManager::class.java)
    private val pm = context.packageManager

    var apps by mutableStateOf<List<AppEntry>>(emptyList()); private set
    var dockPackages by mutableStateOf<List<String?>>(emptyList()); private set
    var favouritePackages by mutableStateOf<List<String?>>(emptyList()); private set

    /** Processed glass icons, filled in the background as they are made. */
    val icons = mutableStateMapOf<String, GlassIcon>()
    private val infos = HashMap<String, LauncherActivityInfo>()
    private val stamps = HashMap<String, String>()
    private val cache = IconCache(context)
    private var iconJob: Job? = null
    var iconSizePx = 168

    /** The chosen third-party icon pack (package), or null for Şüşə's own glass icons. */
    var iconPack: String? = null
        set(v) {
            if (v == field) return
            field = v
            pack = null
            icons.clear()
            synchronized(stamps) { stamps.clear() }
            if (apps.isNotEmpty()) reload(null)
        }
    private var pack: IconPacks.Pack? = null

    private val callback = object : LauncherApps.Callback() {
        override fun onPackageRemoved(packageName: String, user: UserHandle) = reload(packageName)
        override fun onPackageAdded(packageName: String, user: UserHandle) = reload(packageName)
        override fun onPackageChanged(packageName: String, user: UserHandle) = reload(packageName)
        override fun onPackagesAvailable(packageNames: Array<out String>, user: UserHandle, replacing: Boolean) = reload(null)
        override fun onPackagesUnavailable(packageNames: Array<out String>, user: UserHandle, replacing: Boolean) = reload(null)
    }

    fun start() {
        launcherApps.registerCallback(callback)
        reload(null)
    }

    fun stop() = launcherApps.unregisterCallback(callback)

    private fun reload(changedPackage: String?) {
        if (changedPackage != null) {
            icons.keys.filter { it.startsWith("$changedPackage/") }.forEach { icons.remove(it) }
            synchronized(stamps) { stamps.keys.removeAll { it.startsWith("$changedPackage/") } }
        }
        scope.launch {
            // The list and the saved icons arrive together, so the screen never fills in piece by piece.
            val (list, saved) = withContext(Dispatchers.IO) { load().let { it to loadSaved(it) } }
            icons.putAll(saved)
            apps = list
            dockPackages = listOf(
                resolve(Intent(Intent.ACTION_DIAL)),
                resolve(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MESSAGING))
                    ?: resolve(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:"))),
                resolve(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER))
                    ?: resolve(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))),
                resolve(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)),
            )
            favouritePackages = listOf(
                resolve(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_GALLERY)),
                resolve(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_EMAIL)),
                resolve(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MAPS)),
                resolve(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC)),
            )
            makeIcons()
        }
    }

    private fun load(): List<AppEntry> {
        val out = ArrayList<AppEntry>()
        synchronized(infos) { infos.clear() }
        for (user in userManager.userProfiles) {
            val serial = userManager.getSerialNumberForUser(user)
            for (info in launcherApps.getActivityList(null, user)) {
                if (info.componentName.packageName == context.packageName) continue
                val key = "${info.componentName.flattenToShortString()}#$serial"
                synchronized(infos) { infos[key] = info }
                out += AppEntry(key, info.label?.toString()?.trim().orEmpty().ifEmpty { info.componentName.packageName }, info.componentName, user)
            }
        }
        return out
    }

    private fun loadSaved(list: List<AppEntry>): Map<String, GlassIcon> {
        val out = HashMap<String, GlassIcon>()
        val keep = ArrayList<Pair<String, String>>()
        for (a in list) {
            if (a.key in icons) continue
            val stamp = stampFor(a)
            keep += a.key to stamp
            cache.load(a.key, stamp)?.let { com.aaideas.launcher.ui.iconHues(it); out[a.key] = it }
        }
        if (keep.size == list.size) cache.prune(keep)
        return out
    }

    /** Changes when the app is updated or the icon processing changes. */
    private fun stampFor(a: AppEntry): String = synchronized(stamps) {
        stamps.getOrPut(a.key) {
            val t = runCatching { pm.getPackageInfo(a.packageName, 0).lastUpdateTime }.getOrNull()
                ?: synchronized(infos) { infos[a.key]?.firstInstallTime } ?: 0L
            "${IconProcessor.VERSION}-$iconSizePx-$t" + (iconPack?.let { "-" + it.replace('.', '_') } ?: "")
        }
    }

    /** Package of the default app for [intent], or null when there is none or only a chooser. */
    private fun resolve(intent: Intent): String? {
        val ri = runCatching { pm.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY) }.getOrNull()
            ?: return null
        val pkg = ri.activityInfo?.packageName ?: return null
        return pkg.takeIf { it != "android" && !ri.activityInfo.name.contains("Resolver") }
    }

    /** Icons are made on one low-priority thread, so the screen's own thread always gets the CPU first. */
    private val iconDispatcher = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
        Thread({ android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND); r.run() }, "glass-icons")
    }.asCoroutineDispatcher()

    private fun makeIcons() {
        iconJob?.cancel()
        val size = iconSizePx
        iconJob = scope.launch(iconDispatcher) {
            // What is on screen first: the dock and the favourites, then the apps in their order.
            val first = (dockPackages + favouritePackages).filterNotNull().toSet()
            val order = apps.withIndex().associate { (i, a) -> a.key to (if (a.packageName in first) -1 else i) }
            val todo = synchronized(infos) { infos.toMap() }.filterKeys { it !in icons }.entries.sortedBy { order[it.key] ?: Int.MAX_VALUE }
            val chosen = iconPack
            val p = chosen?.let { name -> pack?.takeIf { it.pkg == name } ?: IconPacks.load(context, name).also { pack = it } }
            // Made icons go to the screen in batches: one by one, each redrew every page and
            // the first start stuttered (owner, 29.11).
            val ready = HashMap<String, GlassIcon>()
            var sent = android.os.SystemClock.uptimeMillis()
            suspend fun flush() {
                if (ready.isEmpty()) return
                val batch = HashMap(ready); ready.clear()
                withContext(Dispatchers.Main) { icons.putAll(batch) }
                sent = android.os.SystemClock.uptimeMillis()
            }
            for ((key, info) in todo) {
                // The pack's own picture when it has one for this app; otherwise our glass icon.
                val icon = p?.let { runCatching { it.icon(info.componentName, size) }.getOrNull() }
                    ?: runCatching { info.getIcon(context.resources.displayMetrics.densityDpi) }.getOrNull()
                        ?.let { d -> runCatching { IconProcessor.process(d, size) }.getOrNull() }
                    ?: continue
                apps.firstOrNull { it.key == key }?.let { cache.save(key, stampFor(it), icon) }
                com.aaideas.launcher.ui.iconHues(icon) // here, not on the screen's thread
                ready[key] = icon
                // The first screenful soon, then every half second.
                val wait = if (icons.size + ready.size <= 28) 120 else 500
                if (android.os.SystemClock.uptimeMillis() - sent >= wait) flush()
            }
            flush()
        }
    }

    fun launch(app: AppEntry, bounds: Rect?, options: android.os.Bundle? = null) {
        runCatching { launcherApps.startMainActivity(app.component, app.user, bounds, options) }
            .onFailure { runCatching { launcherApps.startMainActivity(app.component, app.user, bounds, null) } }
    }

    fun openDetails(app: AppEntry) {
        runCatching { launcherApps.startAppDetailsActivity(app.component, app.user, null, null) }
    }

    fun uninstall(app: AppEntry) {
        val intent = Intent(Intent.ACTION_DELETE, Uri.parse("package:${app.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }
    }

    /** App shortcuts (e.g. "New message"); only a default launcher may read them. */
    fun shortcuts(app: AppEntry): List<ShortcutInfo> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return emptyList()
        if (!runCatching { launcherApps.hasShortcutHostPermission() }.getOrDefault(false)) return emptyList()
        val q = LauncherApps.ShortcutQuery()
            .setPackage(app.packageName)
            .setQueryFlags(LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC or LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST)
        return runCatching { launcherApps.getShortcuts(q, app.user ?: android.os.Process.myUserHandle()) }
            .getOrNull().orEmpty()
            .sortedBy { it.rank }
            .take(2)
    }

    fun startShortcut(s: ShortcutInfo) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return
        runCatching { launcherApps.startShortcut(s, null, null) }
    }
}
