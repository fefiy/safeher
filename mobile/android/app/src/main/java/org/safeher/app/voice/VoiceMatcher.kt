package org.safeher.app.voice

import kotlin.math.sqrt

data class MatchResult(
    /** Best DTW distance to her templates (lower is closer). */
    val wordDistance: Float,
    /** Cosine similarity to her voiceprint (higher is closer); -1 if not computed. */
    val voiceScore: Float,
    val wordMatch: Boolean,
    val voiceMatch: Boolean,
) {
  val match: Boolean
    get() = wordMatch && voiceMatch
}

sealed class EnrollResult {
  data class Ok(val profile: VoiceProfile) : EnrollResult()

  /** The 5 recordings don't sound like the same word, or the voice couldn't be read. */
  data class Failed(val reason: String) : EnrollResult()
}

/**
 * Code word = the right word (MFCC + DTW against 5 templates) AND her voice
 * (speaker embedding cosine). Both thresholds are learned from her own 5 recordings,
 * so a quiet speaker and a loud one both work. Tune with the "Test" button.
 */
object VoiceMatcher {
  const val SAMPLES_NEEDED = 5

  // Word: allow this much more than her own repetitions differ from each other.
  private const val WORD_SLACK = 1.35f
  private const val WORD_MIN = 0.9f
  private const val WORD_MAX = 2.6f
  private const val INCONSISTENT_RATIO = 1.6f

  // Voice: margin below her weakest own sample, kept within sane bounds.
  private const val VOICE_MARGIN = 0.10f
  private const val VOICE_MIN = 0.45f
  private const val VOICE_MAX = 0.80f

  /** Rejects clips far shorter/longer than her word before running the expensive checks. */
  fun plausibleLength(samples: Int, profile: VoiceProfile): Boolean =
      samples >= profile.meanSamples / 2 && samples <= profile.meanSamples * 2 + Mfcc.SAMPLE_RATE / 2

  fun enroll(clips: List<FloatArray>, engine: VoiceEngine): EnrollResult {
    if (clips.size < SAMPLES_NEEDED) return EnrollResult.Failed("not_enough")
    val templates = clips.map { Mfcc.compute(it) }
    if (templates.any { it.size < 20 }) return EnrollResult.Failed("too_short")

    val n = templates.size
    val dist = Array(n) { FloatArray(n) }
    for (i in 0 until n) for (j in i + 1 until n) {
      dist[i][j] = Dtw.distance(templates[i], templates[j])
      dist[j][i] = dist[i][j]
    }
    // One recording that is clearly a different word (or a cough) → record again.
    // Each recording's average distance to the others must be close to the typical one.
    val perClip = FloatArray(n) { i -> (0 until n).filter { it != i }.map { dist[i][it] }.average().toFloat() }
    val typical = perClip.sorted()[n / 2]
    if (perClip.any { it > typical * INCONSISTENT_RATIO }) return EnrollResult.Failed("inconsistent")

    val pair = (0 until n).flatMap { i -> (i + 1 until n).map { j -> dist[i][j] } }
    val mean = pair.average().toFloat()
    val std = sqrt(pair.map { (it - mean) * (it - mean) }.average()).toFloat()
    val wordThreshold = maxOf(mean + 2 * std, mean * WORD_SLACK).coerceIn(WORD_MIN, WORD_MAX)

    val embeddings = clips.mapNotNull { engine.embedding(it) }
    if (embeddings.size < SAMPLES_NEEDED) return EnrollResult.Failed("voice_unreadable")
    val centroid = normalized(FloatArray(embeddings[0].size) { k -> embeddings.map { it[k] }.average().toFloat() })
    val selfScores = embeddings.map { cosine(it, centroid) }
    val voiceThreshold = (selfScores.min() - VOICE_MARGIN).coerceIn(VOICE_MIN, VOICE_MAX)

    return EnrollResult.Ok(
        VoiceProfile(
            templates = templates,
            embedding = centroid,
            wordThreshold = wordThreshold,
            voiceThreshold = voiceThreshold,
            meanSamples = clips.map { it.size }.average().toInt(),
        ),
    )
  }

  /** Full check. Skips the speaker model when the word already doesn't match (saves battery). */
  fun score(clip: FloatArray, profile: VoiceProfile, engine: VoiceEngine, alwaysScoreVoice: Boolean = false): MatchResult {
    val feats = Mfcc.compute(clip)
    // Average of the two closest templates is steadier than the single best.
    val dists = profile.templates.map { Dtw.distance(feats, it) }.sorted()
    val word = if (dists.size >= 2) (dists[0] + dists[1]) / 2 else dists.firstOrNull() ?: Float.MAX_VALUE
    val wordMatch = word <= profile.wordThreshold
    val voice =
        if (wordMatch || alwaysScoreVoice) engine.embedding(clip)?.let { cosine(it, profile.embedding) } ?: -1f
        else -1f
    return MatchResult(word, voice, wordMatch, voice >= profile.voiceThreshold)
  }

  fun cosine(a: FloatArray, b: FloatArray): Float {
    var dot = 0f
    var na = 0f
    var nb = 0f
    for (i in a.indices) {
      dot += a[i] * b[i]
      na += a[i] * a[i]
      nb += b[i] * b[i]
    }
    return if (na == 0f || nb == 0f) 0f else dot / (sqrt(na) * sqrt(nb))
  }

  fun normalized(v: FloatArray): FloatArray {
    var n = 0f
    for (x in v) n += x * x
    val s = sqrt(n)
    return if (s == 0f) v else FloatArray(v.size) { v[it] / s }
  }
}
