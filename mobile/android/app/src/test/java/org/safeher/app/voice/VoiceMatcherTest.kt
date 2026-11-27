package org.safeher.app.voice

import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * JVM tests for the code-word matching maths (no device, no sherpa-onnx):
 *   cd mobile/android && ./gradlew :app:testDebugUnitTest
 *
 * "Words" are synthetic: a word is a sequence of tones; a repetition is the same
 * tones with small changes in speed, pitch and noise; another word uses other tones.
 */
class VoiceMatcherTest {
  private val rate = Mfcc.SAMPLE_RATE

  private fun word(tones: List<Double>, rnd: Random, stretch: Double = 1.0, pitch: Double = 1.0): FloatArray {
    val segLen = (rate * 0.18 * stretch).toInt()
    val out = FloatArray(segLen * tones.size)
    var p = 0.0
    for ((s, f) in tones.withIndex()) {
      for (i in 0 until segLen) {
        p += 2 * PI * f * pitch / rate
        out[s * segLen + i] = (0.4 * sin(p) + 0.2 * sin(2.3 * p) + 0.02 * (rnd.nextDouble() - 0.5)).toFloat()
      }
    }
    return out
  }

  private val codeWord = listOf(320.0, 540.0, 410.0, 700.0, 380.0)
  private val otherWord = listOf(900.0, 260.0, 1200.0, 300.0, 1000.0)

  /** Fake speaker model: same "voice" → similar vectors; other voice → different. */
  private class FakeEngine(private val voiceOf: (FloatArray) -> FloatArray) : VoiceEngine {
    override val available = true

    override fun newVad(): VoiceVad = throw UnsupportedOperationException()

    override fun embedding(samples: FloatArray) = VoiceMatcher.normalized(voiceOf(samples))

    override fun release() {}
  }

  private val herVoice = FloatArray(64) { if (it % 3 == 0) 1f else 0.2f }
  private val otherVoice = FloatArray(64) { if (it % 3 == 1) 1f else 0.2f }

  private fun enrollHer(rnd: Random): Pair<VoiceProfile, FakeEngine> {
    val engine = FakeEngine { herVoice.copyOf().also { v -> v[rnd.nextInt(64)] += 0.1f } }
    val clips = (0 until 5).map { word(codeWord, rnd, stretch = 0.92 + 0.04 * it, pitch = 0.97 + 0.015 * it) }
    val r = VoiceMatcher.enroll(clips, engine)
    assertTrue("enrollment should succeed: $r", r is EnrollResult.Ok)
    return (r as EnrollResult.Ok).profile to engine
  }

  @Test
  fun mfccShape() {
    val f = Mfcc.compute(FloatArray(rate) { (0.3 * sin(2 * PI * 440 * it / rate)).toFloat() })
    assertEquals(98, f.size) // 1 s → (16000 - 400) / 160 + 1 frames
    assertEquals(12, f[0].size)
    assertTrue(Mfcc.compute(FloatArray(100)).isEmpty())
  }

  @Test
  fun dtwIsZeroForSameAndPositiveForDifferent() {
    val rnd = Random(1)
    val a = Mfcc.compute(word(codeWord, rnd))
    val b = Mfcc.compute(word(otherWord, rnd))
    assertEquals(0f, Dtw.distance(a, a), 1e-4f)
    assertTrue(Dtw.distance(a, b) > Dtw.distance(a, Mfcc.compute(word(codeWord, rnd, stretch = 1.1))))
  }

  @Test
  fun herWordInHerVoiceMatches() {
    val rnd = Random(2)
    val (profile, engine) = enrollHer(rnd)
    val r = VoiceMatcher.score(word(codeWord, rnd, stretch = 1.05, pitch = 1.01), profile, engine)
    assertTrue("word ${r.wordDistance} <= ${profile.wordThreshold}", r.wordMatch)
    assertTrue("voice ${r.voiceScore} >= ${profile.voiceThreshold}", r.voiceMatch)
    assertTrue(r.match)
  }

  @Test
  fun otherWordDoesNotMatch() {
    val rnd = Random(3)
    val (profile, engine) = enrollHer(rnd)
    val r = VoiceMatcher.score(word(otherWord, rnd), profile, engine)
    assertFalse(r.wordMatch)
    assertFalse(r.match)
  }

  @Test
  fun herWordInAnotherVoiceDoesNotMatch() {
    val rnd = Random(4)
    val (profile, _) = enrollHer(rnd)
    val stranger = FakeEngine { otherVoice }
    val r = VoiceMatcher.score(word(codeWord, rnd, stretch = 1.02), profile, stranger)
    assertFalse(r.voiceMatch)
    assertFalse(r.match)
  }

  @Test
  fun inconsistentEnrollmentIsRejected() {
    val rnd = Random(5)
    val engine = FakeEngine { herVoice }
    val clips = (0 until 4).map { word(codeWord, rnd) } + listOf(word(otherWord, rnd, stretch = 1.6))
    assertTrue(VoiceMatcher.enroll(clips, engine) is EnrollResult.Failed)
  }

  @Test
  fun profileRoundTripsThroughJson() {
    val (profile, _) = enrollHer(Random(6))
    val back = VoiceProfile.fromJson(profile.toJson())
    assertEquals(profile.templates.size, back.templates.size)
    assertEquals(profile.wordThreshold, back.wordThreshold, 1e-6f)
    assertEquals(profile.embedding[3], back.embedding[3], 1e-6f)
  }
}
