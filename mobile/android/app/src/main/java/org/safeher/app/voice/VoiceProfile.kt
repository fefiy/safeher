package org.safeher.app.voice

import android.content.Context
import androidx.security.crypto.EncryptedFile
import androidx.security.crypto.MasterKey
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * Her code word: 5 MFCC templates + her voiceprint (mean speaker embedding) and the
 * thresholds learned at enrollment. Stored only on the phone, encrypted with the
 * Android Keystore. No audio is kept.
 */
data class VoiceProfile(
    val templates: List<Array<FloatArray>>,
    val embedding: FloatArray,
    /** Max DTW distance that still counts as her word. */
    val wordThreshold: Float,
    /** Min cosine similarity that still counts as her voice. */
    val voiceThreshold: Float,
    /** Average spoken length of the word, in samples (16 kHz). */
    val meanSamples: Int,
) {
  fun toJson(): String =
      JSONObject()
          .put("v", 1)
          .put("wordThreshold", wordThreshold.toDouble())
          .put("voiceThreshold", voiceThreshold.toDouble())
          .put("meanSamples", meanSamples)
          .put("embedding", floats(embedding))
          .put(
              "templates",
              JSONArray().apply {
                templates.forEach { t -> put(JSONArray().apply { t.forEach { put(floats(it)) } }) }
              },
          )
          .toString()

  companion object {
    private fun floats(a: FloatArray) = JSONArray().apply { a.forEach { put(it.toDouble()) } }

    private fun floats(a: JSONArray) = FloatArray(a.length()) { a.getDouble(it).toFloat() }

    fun fromJson(s: String): VoiceProfile {
      val o = JSONObject(s)
      val t = o.getJSONArray("templates")
      return VoiceProfile(
          templates =
              (0 until t.length()).map { i ->
                val frames = t.getJSONArray(i)
                Array(frames.length()) { f -> floats(frames.getJSONArray(f)) }
              },
          embedding = floats(o.getJSONArray("embedding")),
          wordThreshold = o.getDouble("wordThreshold").toFloat(),
          voiceThreshold = o.getDouble("voiceThreshold").toFloat(),
          meanSamples = o.getInt("meanSamples"),
      )
    }
  }
}

object VoiceProfileStore {
  private const val FILE = "voice_profile.enc"

  @Volatile private var cached: VoiceProfile? = null

  private fun file(context: Context) = File(context.filesDir, FILE)

  private fun encrypted(context: Context, f: File): EncryptedFile {
    val key = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
    return EncryptedFile.Builder(context, f, key, EncryptedFile.FileEncryptionScheme.AES256_GCM_HKDF_4KB).build()
  }

  fun exists(context: Context): Boolean = file(context).exists()

  fun load(context: Context): VoiceProfile? {
    cached?.let { return it }
    val f = file(context)
    if (!f.exists()) return null
    return try {
      val text = encrypted(context, f).openFileInput().use { it.readBytes().toString(Charsets.UTF_8) }
      VoiceProfile.fromJson(text).also { cached = it }
    } catch (e: Exception) {
      // Keystore key lost or file damaged: she has to record the word again.
      f.delete()
      null
    }
  }

  fun save(context: Context, profile: VoiceProfile) {
    val f = file(context)
    if (f.exists()) f.delete() // EncryptedFile refuses to overwrite.
    encrypted(context, f).openFileOutput().use { it.write(profile.toJson().toByteArray(Charsets.UTF_8)) }
    cached = profile
  }

  fun delete(context: Context) {
    file(context).delete()
    cached = null
  }
}
