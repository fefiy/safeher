package org.safeher.app.sos

import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

/**
 * Calls the Track C alert endpoints (see web/lib/contract.ts). All methods block,
 * so call them from a background thread. Nothing here is ever logged.
 */
class SosApi(private val config: SosConfig) {

  private val client =
      OkHttpClient.Builder()
          .connectTimeout(10, TimeUnit.SECONDS)
          .readTimeout(30, TimeUnit.SECONDS)
          .writeTimeout(30, TimeUnit.SECONDS)
          .build()

  private val jsonType = "application/json; charset=utf-8".toMediaType()

  /** POST /api/alerts → alert id, or null when offline / failed. */
  fun createAlert(trigger: String, lat: Double?, lng: Double?): String? {
    val body = JSONObject().put("userId", config.userId).put("trigger", trigger)
    if (lat != null && lng != null) {
      body.put("location", JSONObject().put("lat", lat).put("lng", lng))
    }
    val res = post("/api/alerts", body.toString().toRequestBody(jsonType)) ?: return null
    return try {
      JSONObject(res).getJSONObject("alert").getString("id")
    } catch (e: Exception) {
      null
    }
  }

  /** POST /api/alerts/:id/location */
  fun sendLocation(alertId: String, lat: Double, lng: Double, recordedAt: Long): Boolean {
    val body =
        JSONObject()
            .put("location", JSONObject().put("lat", lat).put("lng", lng))
            .put("recordedAt", iso(recordedAt))
    return post("/api/alerts/$alertId/location", body.toString().toRequestBody(jsonType)) != null
  }

  /** POST /api/alerts/:id/audio (multipart `file` + `chunkNo`) */
  fun uploadAudio(alertId: String, file: File, chunkNo: Int): Boolean {
    val body =
        MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("chunkNo", chunkNo.toString())
            .addFormDataPart("file", file.name, file.asRequestBody("audio/wav".toMediaType()))
            .build()
    return post("/api/alerts/$alertId/audio", body) != null
  }

  /** POST /api/alerts/:id/safe */
  fun markSafe(alertId: String, pin: String): Boolean {
    val body = JSONObject().put("pin", pin).toString().toRequestBody(jsonType)
    return post("/api/alerts/$alertId/safe", body) != null
  }

  private fun post(path: String, body: RequestBody): String? {
    val base = config.apiBaseUrl ?: return null
    val builder = Request.Builder().url(base + path).post(body)
    config.authToken?.let { builder.header("Authorization", "Bearer $it") }
    return try {
      client.newCall(builder.build()).execute().use { res ->
        if (res.isSuccessful) res.body?.string() ?: "" else null
      }
    } catch (e: Exception) {
      null
    }
  }

  private fun iso(ms: Long): String =
      SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
          .apply { timeZone = TimeZone.getTimeZone("UTC") }
          .format(Date(ms))
}
