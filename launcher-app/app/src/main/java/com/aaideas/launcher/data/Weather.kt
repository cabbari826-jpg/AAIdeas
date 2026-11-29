package com.aaideas.launcher.data

import android.annotation.SuppressLint
import com.aaideas.launcher.R
import android.content.Context
import android.location.Geocoder
import android.location.LocationManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlin.math.roundToInt

data class WeatherNow(val city: String, val temp: Int, val max: Int, val min: Int, val text: String)

/**
 * Weather card data from Open-Meteo (no key). Prototype only: Open-Meteo's free tier
 * is for non-commercial use, so the store version needs a paid plan or another source.
 */
object Weather {
    /** Weather, or a short reason in Russian why there is none. */
    sealed interface Result {
        data class Ok(val now: WeatherNow) : Result
        data class Fail(val why: String) : Result
    }

    @SuppressLint("MissingPermission")
    private suspend fun location(context: Context): android.location.Location? {
        val lm = context.getSystemService(LocationManager::class.java)
        val last = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER, LocationManager.GPS_PROVIDER)
            .mapNotNull { p -> runCatching { lm.getLastKnownLocation(p) }.getOrNull() }
            .maxByOrNull { it.time }
        if (last != null) return last
        // Nothing cached (e.g. right after the permission): ask for one fresh position.
        val provider = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER)
            .firstOrNull { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) } ?: return null
        return kotlinx.coroutines.withTimeoutOrNull(12_000) {
            kotlinx.coroutines.suspendCancellableCoroutine<android.location.Location?> { cont ->
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    val cancel = android.os.CancellationSignal()
                    cont.invokeOnCancellation { cancel.cancel() }
                    lm.getCurrentLocation(provider, cancel, context.mainExecutor) { cont.resume(it) { } }
                } else {
                    @Suppress("DEPRECATION")
                    lm.requestSingleUpdate(provider, { cont.resume(it) { } }, android.os.Looper.getMainLooper())
                }
            }
        }
    }

    suspend fun load(context: Context): Result {
        val lm = context.getSystemService(LocationManager::class.java)
        val enabled = runCatching { if (android.os.Build.VERSION.SDK_INT >= 28) lm.isLocationEnabled else true }.getOrDefault(true)
        if (!enabled) return Result.Fail(context.getString(R.string.weather_location_off))
        val loc = location(context) ?: return Result.Fail(context.getString(R.string.weather_no_location))
        return withContext(Dispatchers.IO) {
            runCatching {
                val lat = "%.2f".format(Locale.US, loc.latitude)
                val lon = "%.2f".format(Locale.US, loc.longitude)
                val url = URL("https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon" +
                    "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1")
                val conn = url.openConnection() as HttpURLConnection
                conn.connectTimeout = 10_000; conn.readTimeout = 10_000
                val body = try { conn.inputStream.bufferedReader().readText() } finally { conn.disconnect() }
                val root = Json.parseToJsonElement(body).jsonObject
                val cur = root["current"]!!.jsonObject
                val daily = root["daily"]!!.jsonObject
                val city = runCatching {
                    @Suppress("DEPRECATION")
                    Geocoder(context, Locale.getDefault()).getFromLocation(loc.latitude, loc.longitude, 1)?.firstOrNull()?.locality
                }.getOrNull() ?: ""
                Result.Ok(WeatherNow(
                    city = city,
                    temp = cur["temperature_2m"]!!.jsonPrimitive.double.roundToInt(),
                    max = daily["temperature_2m_max"]!!.jsonArray[0].jsonPrimitive.double.roundToInt(),
                    min = daily["temperature_2m_min"]!!.jsonArray[0].jsonPrimitive.double.roundToInt(),
                    text = describe(context, cur["weather_code"]!!.jsonPrimitive.int),
                )) as Result
            }.getOrElse { Result.Fail(context.getString(R.string.no_connection)) }
        }
    }

    /** WMO weather codes in the phone's language. */
    fun describe(context: Context, code: Int): String = when (code) {
        0 -> context.getString(R.string.w_clear)
        1, 2 -> context.getString(R.string.w_partly)
        3 -> context.getString(R.string.w_cloudy)
        45, 48 -> context.getString(R.string.w_fog)
        in 51..57 -> context.getString(R.string.w_drizzle)
        in 61..67, in 80..82 -> context.getString(R.string.w_rain)
        in 71..77, 85, 86 -> context.getString(R.string.w_snow)
        in 95..99 -> context.getString(R.string.w_storm)
        else -> "—"
    }
}

@Suppress("unused")
private fun JsonObject.str(k: String) = this[k]?.jsonPrimitive?.content
