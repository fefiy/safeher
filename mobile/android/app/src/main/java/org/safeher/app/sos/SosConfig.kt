package org.safeher.app.sos

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.security.MessageDigest
import java.security.SecureRandom
import org.json.JSONArray
import org.json.JSONObject

data class SosContact(val name: String, val phone: String, val order: Int)

/**
 * Everything the SOS service needs to work with the app closed, kept in
 * EncryptedSharedPreferences (Android Keystore). The PIN is stored only as a
 * salted SHA-256 hash.
 */
class SosConfig(context: Context) {

  private val prefs: SharedPreferences = open(context.applicationContext)

  var userId: String?
    get() = prefs.getString(K_USER, null)
    set(v) = prefs.edit().putString(K_USER, v).apply()

  var apiBaseUrl: String?
    get() = prefs.getString(K_API, null)
    set(v) = prefs.edit().putString(K_API, v?.trimEnd('/')).apply()

  var authToken: String?
    get() = prefs.getString(K_TOKEN, null)
    set(v) = prefs.edit().putString(K_TOKEN, v).apply()

  /** When set, every SOS SMS and call goes only to this number (demo mode). */
  var testContactPhone: String?
    get() = prefs.getString(K_TEST, null)
    set(v) = prefs.edit().putString(K_TEST, v).apply()

  var voiceTriggerEnabled: Boolean
    get() = prefs.getBoolean(K_VOICE, false)
    set(v) = prefs.edit().putBoolean(K_VOICE, v).apply()

  /** SMS texts in her language, from the app. `{link}` is replaced by a map link. */
  var smsAlert: String
    get() = prefs.getString(K_SMS_ALERT, null) ?: DEFAULT_SMS_ALERT
    set(v) = prefs.edit().putString(K_SMS_ALERT, v).apply()

  var smsAlertNoLocation: String
    get() = prefs.getString(K_SMS_ALERT_NOLOC, null) ?: DEFAULT_SMS_ALERT_NOLOC
    set(v) = prefs.edit().putString(K_SMS_ALERT_NOLOC, v).apply()

  var smsSafe: String
    get() = prefs.getString(K_SMS_SAFE, null) ?: DEFAULT_SMS_SAFE
    set(v) = prefs.edit().putString(K_SMS_SAFE, v).apply()

  /** Second SOS text, with the live-tracking page. `{link}` is the tracking URL. */
  var smsTracking: String
    get() = prefs.getString(K_SMS_TRACKING, null) ?: DEFAULT_SMS_TRACKING
    set(v) = prefs.edit().putString(K_SMS_TRACKING, v).apply()

  // ---- Active alert (survives the service being killed and restarted) ----

  var alertActive: Boolean
    get() = prefs.getBoolean(K_ACTIVE, false)
    set(v) = prefs.edit().putBoolean(K_ACTIVE, v).apply()

  var alertId: String?
    get() = prefs.getString(K_ALERT_ID, null)
    set(v) = prefs.edit().putString(K_ALERT_ID, v).apply()

  var alertTrigger: String?
    get() = prefs.getString(K_ALERT_TRIGGER, null)
    set(v) = prefs.edit().putString(K_ALERT_TRIGGER, v).apply()

  /** Ringer mode before the SOS silenced the phone, restored on "I'm safe". -1 = none saved. */
  var savedRingerMode: Int
    get() = prefs.getInt(K_RINGER, -1)
    set(v) = prefs.edit().putInt(K_RINGER, v).apply()

  var audioChunkNo: Int
    get() = prefs.getInt(K_CHUNK, 0)
    set(v) = prefs.edit().putInt(K_CHUNK, v).apply()

  val isConfigured: Boolean
    get() = userId != null && prefs.getString(K_PIN_HASH, null) != null

  var contacts: List<SosContact>
    get() {
      val raw = prefs.getString(K_CONTACTS, null) ?: return emptyList()
      return try {
        val arr = JSONArray(raw)
        (0 until arr.length())
            .map { arr.getJSONObject(it) }
            .map { SosContact(it.optString("name"), it.optString("phone"), it.optInt("order", 1)) }
            .sortedBy { it.order }
      } catch (e: Exception) {
        emptyList()
      }
    }
    set(list) {
      val arr = JSONArray()
      list.forEach {
        arr.put(JSONObject().put("name", it.name).put("phone", it.phone).put("order", it.order))
      }
      prefs.edit().putString(K_CONTACTS, arr.toString()).apply()
    }

  /** Who gets the SMS and the silent call, in call order. 991 is never allowed. */
  fun recipients(): List<String> {
    val test = testContactPhone
    val numbers = if (!test.isNullOrBlank()) listOf(test) else contacts.map { it.phone }
    return numbers.filter { it.isNotBlank() && !isEmergencyNumber(it) }.distinct()
  }

  fun setPin(pin: String) {
    val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
    prefs
        .edit()
        .putString(K_PIN_SALT, salt.toHex())
        .putString(K_PIN_HASH, hash(salt, pin))
        .apply()
  }

  fun checkPin(pin: String): Boolean {
    val salt = prefs.getString(K_PIN_SALT, null)?.fromHex() ?: return false
    val expected = prefs.getString(K_PIN_HASH, null) ?: return false
    return MessageDigest.isEqual(expected.toByteArray(), hash(salt, pin).toByteArray())
  }

  fun clearAlert() {
    prefs
        .edit()
        .putBoolean(K_ACTIVE, false)
        .remove(K_ALERT_ID)
        .remove(K_ALERT_TRIGGER)
        .putInt(K_RINGER, -1)
        .putInt(K_CHUNK, 0)
        .apply()
  }

  /** "Delete everything". */
  fun wipe() {
    prefs.edit().clear().commit()
  }

  private fun hash(salt: ByteArray, pin: String): String =
      MessageDigest.getInstance("SHA-256").run {
        update(salt)
        update(pin.toByteArray(Charsets.UTF_8))
        digest().toHex()
      }

  companion object {
    private const val FILE = "safeher_sos"
    private const val K_USER = "userId"
    private const val K_API = "apiBaseUrl"
    private const val K_TOKEN = "authToken"
    private const val K_TEST = "testContactPhone"
    private const val K_VOICE = "voiceTrigger"
    private const val K_SMS_ALERT = "smsAlert"
    private const val K_SMS_ALERT_NOLOC = "smsAlertNoLocation"
    private const val K_SMS_SAFE = "smsSafe"
    private const val K_SMS_TRACKING = "smsTracking"
    private const val K_ACTIVE = "alertActive"
    private const val K_ALERT_ID = "alertId"
    private const val K_ALERT_TRIGGER = "alertTrigger"
    private const val K_RINGER = "savedRinger"
    private const val K_CHUNK = "audioChunkNo"
    private const val K_CONTACTS = "contacts"
    private const val K_PIN_SALT = "pinSalt"
    private const val K_PIN_HASH = "pinHash"

    const val DEFAULT_SMS_ALERT =
        "SafeHer SOS: I need help. My location: {link} You will receive a silent call. Stay quiet and listen. Do not call back."
    const val DEFAULT_SMS_ALERT_NOLOC =
        "SafeHer SOS: I need help. You will receive a silent call. Stay quiet and listen. Do not call back."
    const val DEFAULT_SMS_SAFE = "SafeHer: I am safe now. Thank you."
    const val DEFAULT_SMS_TRACKING = "SafeHer SOS: follow my live location here: {link}"

    fun isEmergencyNumber(phone: String): Boolean = phone.filter { it.isDigit() } == "991"

    private fun open(context: Context): SharedPreferences {
      fun create(): SharedPreferences {
        val key =
            MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        return EncryptedSharedPreferences.create(
            context,
            FILE,
            key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
      }
      return try {
        create()
      } catch (e: Exception) {
        // Keystore key lost (e.g. restored backup): start fresh rather than crash.
        context.deleteSharedPreferences(FILE)
        create()
      }
    }

    private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }

    private fun String.fromHex(): ByteArray =
        chunked(2).map { it.toInt(16).toByte() }.toByteArray()
  }
}
