package com.aaideas.launcher.data

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.TrafficStats
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.provider.CalendarContract
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.max

/** What the launcher's own widgets keep: the note text and the photo, per widget. */
object GlassStore {
    private fun sp(context: Context) = context.getSharedPreferences("glass-widgets", Context.MODE_PRIVATE)
    fun note(context: Context, id: Int): String = sp(context).getString("note$id", "").orEmpty()
    fun saveNote(context: Context, id: Int, text: String) = sp(context).edit().putString("note$id", text).apply()

    private fun photoFile(context: Context, id: Int) = File(context.filesDir, "widget-photo${-id}.jpg")
    fun photo(context: Context, id: Int): Bitmap? = photoFile(context, id).takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }

    /** Copies the picked photo, at most 1080 px on its long side. */
    fun savePhoto(context: Context, id: Int, uri: Uri): Boolean = runCatching {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)!!.use { BitmapFactory.decodeStream(it, null, opts) }
        var sample = 1
        while (max(opts.outWidth, opts.outHeight) / (sample * 2) >= 1080) sample *= 2
        val src = context.contentResolver.openInputStream(uri)!!.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        }!!
        photoFile(context, id).outputStream().use { src.compress(Bitmap.CompressFormat.JPEG, 88, it) }
        true
    }.getOrDefault(false)

    fun forget(context: Context, id: Int) {
        sp(context).edit().remove("note$id").apply()
        photoFile(context, id).delete()
    }
}

/** Battery of the phone and of the Bluetooth devices connected to it. */
object Batteries {
    enum class Kind { PHONE, HEADPHONES, WATCH, OTHER }
    data class Item(val name: String, val level: Int, val kind: Kind, val charging: Boolean = false)

    fun phone(context: Context, name: String): Item {
        val i = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = i?.let { it.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 / max(1, it.getIntExtra(BatteryManager.EXTRA_SCALE, 100)) } ?: 0
        val status = i?.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        return Item(name, level, Kind.PHONE, status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL)
    }

    fun canReadDevices(context: Context) = Build.VERSION.SDK_INT < 31 ||
        context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    /**
     * Connected devices that report their charge (most headphones and watches do).
     * Android has no public call for it, but every Bluetooth settings screen uses
     * BluetoothDevice.getBatteryLevel / isConnected, which apps may still reach.
     */
    @SuppressLint("MissingPermission")
    fun devices(context: Context): List<Item> = runCatching {
        if (!canReadDevices(context)) return emptyList()
        val adapter = context.getSystemService(BluetoothManager::class.java)?.adapter ?: return emptyList()
        if (!adapter.isEnabled) return emptyList()
        adapter.bondedDevices.orEmpty().mapNotNull { d ->
            val connected = runCatching { BluetoothDevice::class.java.getMethod("isConnected").invoke(d) as Boolean }.getOrDefault(false)
            if (!connected) return@mapNotNull null
            val level = runCatching { BluetoothDevice::class.java.getMethod("getBatteryLevel").invoke(d) as Int }.getOrDefault(-1)
            if (level < 0) return@mapNotNull null
            val kind = when (d.bluetoothClass?.majorDeviceClass) {
                BluetoothClass.Device.Major.AUDIO_VIDEO -> Kind.HEADPHONES
                BluetoothClass.Device.Major.WEARABLE -> Kind.WATCH
                else -> Kind.OTHER
            }
            Item(d.alias ?: d.name ?: "Bluetooth", level, kind)
        }.sortedBy { it.name }.take(3)
    }.getOrDefault(emptyList())
}

/** Internet: what the phone is moving right now, and a short speed check. */
object NetSpeed {
    data class Sample(val downBps: Long, val upBps: Long)
    private var lastAt = 0L; private var lastRx = 0L; private var lastTx = 0L

    /** Bytes per second since the previous call. */
    fun sample(): Sample {
        val now = System.nanoTime(); val rx = TrafficStats.getTotalRxBytes(); val tx = TrafficStats.getTotalTxBytes()
        val dt = (now - lastAt) / 1e9
        val s = if (lastAt == 0L || dt <= 0 || rx < 0) Sample(0, 0) else Sample(((rx - lastRx) / dt).toLong().coerceAtLeast(0), ((tx - lastTx) / dt).toLong().coerceAtLeast(0))
        lastAt = now; lastRx = rx; lastTx = tx
        return s
    }

    /** "Wi-Fi", "Mobile" or null when offline. */
    fun network(context: Context): String? {
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return null
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return null
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "LTE/5G"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            else -> "VPN"
        }
    }

    data class Test(val pingMs: Int, val mbps: Double)

    /**
     * Ping and download speed against Cloudflare's public speed test (no account, no key).
     * Downloads for at most [seconds] or 25 MB, whichever comes first. Blocking: call off the main thread.
     */
    fun test(seconds: Double = 6.0, progress: (Double) -> Unit = {}): Test? = runCatching {
        val t0 = System.nanoTime()
        (URL("https://speed.cloudflare.com/__down?bytes=0").openConnection() as HttpURLConnection).run {
            connectTimeout = 5000; readTimeout = 5000; inputStream.use { it.readBytes() }; disconnect()
        }
        val ping = ((System.nanoTime() - t0) / 1e6).toInt()
        val c = URL("https://speed.cloudflare.com/__down?bytes=25000000").openConnection() as HttpURLConnection
        c.connectTimeout = 5000; c.readTimeout = 8000
        val buf = ByteArray(64 * 1024); var total = 0L
        val start = System.nanoTime()
        c.inputStream.use { input ->
            while (true) {
                val n = input.read(buf); if (n < 0) break
                total += n
                val dt = (System.nanoTime() - start) / 1e9
                if (dt > 0.3) progress(total * 8 / dt / 1e6)
                if (dt > seconds) break
            }
        }
        c.disconnect()
        val dt = (System.nanoTime() - start) / 1e9
        Test(ping, total * 8 / dt / 1e6)
    }.getOrNull()
}

/** The next few events from the phone's calendars (needs READ_CALENDAR). */
object Events {
    data class Event(val title: String, val begin: Long, val allDay: Boolean, val color: Int)

    fun allowed(context: Context) = context.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED

    fun upcoming(context: Context, days: Int = 7, max: Int = 3): List<Event> = runCatching {
        if (!allowed(context)) return emptyList()
        val now = System.currentTimeMillis()
        val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
            ContentUris.appendId(it, now); ContentUris.appendId(it, now + days * 86_400_000L)
        }.build()
        val out = ArrayList<Event>()
        context.contentResolver.query(
            uri,
            arrayOf(CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.DISPLAY_COLOR),
            null, null, CalendarContract.Instances.BEGIN + " ASC",
        )?.use { c ->
            while (c.moveToNext() && out.size < max) out += Event(c.getString(0).orEmpty(), c.getLong(1), c.getInt(2) == 1, c.getInt(3))
        }
        out
    }.getOrDefault(emptyList())
}

/** Where the sound goes (speaker, headphones, a speaker over Bluetooth or Cast): Android's own picker. */
object MediaOutput {
    fun open(context: Context, pkg: String?) {
        val p = pkg ?: context.packageName
        if (Build.VERSION.SDK_INT >= 34 && runCatching { android.media.MediaRouter2.getInstance(context).showSystemOutputSwitcher() }.getOrDefault(false)) return
        // Android 11–13: the system media output dialog, then the Settings panel, then Bluetooth settings.
        val dialog = Intent("com.android.systemui.action.LAUNCH_MEDIA_OUTPUT_DIALOG").setPackage("com.android.systemui").putExtra("package_name", p)
        if (Build.VERSION.SDK_INT >= 30 && context.packageManager.queryBroadcastReceivers(dialog, 0).isNotEmpty()) { context.sendBroadcast(dialog); return }
        val panel = Intent("android.settings.panel.action.MEDIA_OUTPUT").putExtra("com.android.settings.panel.extra.PACKAGE_NAME", p)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (runCatching { context.startActivity(panel) }.isSuccess) return
        runCatching { context.startActivity(Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }
}

/** Apps the player can switch to: those that played before, music apps, YouTube and the browser. */
object MediaSources {
    fun list(context: Context, recent: List<String>): List<String> {
        val pm = context.packageManager
        val browse = runCatching {
            pm.queryIntentServices(Intent("android.media.browse.MediaBrowserService"), 0).map { it.serviceInfo.packageName }
        }.getOrDefault(emptyList())
        val known = listOf("com.spotify.music", "com.google.android.youtube", "com.google.android.apps.youtube.music", "app.revanced.android.youtube")
        val browser = pm.resolveActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")), PackageManager.MATCH_DEFAULT_ONLY)
            ?.activityInfo?.packageName?.takeIf { it != "android" }
        return (recent + known + browse + listOfNotNull(browser)).distinct()
            .filter { it != context.packageName && pm.getLaunchIntentForPackage(it) != null }
            .take(10)
    }
}
