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
import org.json.JSONArray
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

  data class CreatedAlert(val id: String, val trackingUrl: String?)

  /**
   * POST /api/alerts → the alert, or null when offline / failed. With [smsFromPhone]
   * the server does not text the tracking link; the phone does (see SosService).
   */
  fun createAlert(trigger: String, lat: Double?, lng: Double?, smsFromPhone: Boolean): CreatedAlert? {
    val body =
        JSONObject().put("userId", config.userId).put("trigger", trigger).put("smsFromPhone", smsFromPhone)
    if (lat != null && lng != null) {
      body.put("location", JSONObject().put("lat", lat).put("lng", lng))
    }
    val res = post("/api/alerts", body.toString().toRequestBody(jsonType)) ?: return null
    return try {
      val json = JSONObject(res)
      CreatedAlert(json.getJSONObject("alert").getString("id"), json.optString("trackingUrl").ifEmpty { null })
    } catch (e: Exception) {
      null
    }
  }

  /** POST /api/alerts/:id/sms-fallback — numbers the phone could not text. */
  fun smsFallback(alertId: String, phones: List<String>): Boolean {
    val body = JSONObject().put("phones", JSONArray(phones)).toString().toRequestBody(jsonType)
    return post("/api/alerts/$alertId/sms-fallback", body) != null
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

  /**
   * POST /api/alerts/:id/safe. [smsFromPhone]: the phone already said "I'm safe" from
   * her SIM, so the server texts only [failedPhones].
   */
  fun markSafe(alertId: String, pin: String, smsFromPhone: Boolean, failedPhones: List<String>): Boolean {
    val body =
        JSONObject()
            .put("pin", pin)
            .put("smsFromPhone", smsFromPhone)
            .put("smsFailedPhones", JSONArray(failedPhones))
            .toString()
            .toRequestBody(jsonType)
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
