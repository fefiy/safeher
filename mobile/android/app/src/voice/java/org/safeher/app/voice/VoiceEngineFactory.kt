package org.safeher.app.voice

import android.content.Context
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingExtractor
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingExtractorConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig

/** Real B3 engine: sherpa-onnx Silero VAD + CAM++ speaker embeddings, all on the phone. */
fun createVoiceEngine(context: Context): VoiceEngine = SherpaVoiceEngine(context.applicationContext)

private const val VAD_MODEL = "sherpa/silero_vad.onnx"
private const val SPEAKER_MODEL = "sherpa/speaker.onnx"

private class SherpaVoiceEngine(private val context: Context) : VoiceEngine {

  private val extractor: SpeakerEmbeddingExtractor? by lazy {
    try {
      SpeakerEmbeddingExtractor(
          assetManager = context.assets,
          config = SpeakerEmbeddingExtractorConfig(model = SPEAKER_MODEL, numThreads = 1, debug = false, provider = "cpu"),
      )
    } catch (e: Throwable) {
      null
    }
  }

  override val available: Boolean
    get() = extractor != null

  override fun newVad(): VoiceVad = SherpaVad(context)

  @Synchronized
  override fun embedding(samples: FloatArray): FloatArray? {
    val ex = extractor ?: return null
    return try {
      val stream = ex.createStream()
      try {
        stream.acceptWaveform(samples, Mfcc.SAMPLE_RATE)
        stream.inputFinished()
        if (!ex.isReady(stream)) null else VoiceMatcher.normalized(ex.compute(stream))
      } finally {
        stream.release()
      }
    } catch (e: Throwable) {
      null
    }
  }

  override fun release() {
    try {
      extractor?.release()
    } catch (e: Throwable) {}
  }
}

private class SherpaVad(context: Context) : VoiceVad {
  private val vad =
      Vad(
          assetManager = context.assets,
          config =
              VadModelConfig(
                  sileroVadModelConfig =
                      SileroVadModelConfig(
                          model = VAD_MODEL,
                          threshold = 0.5f,
                          // A code word is short: end the segment after a brief pause.
                          minSilenceDuration = 0.35f,
                          minSpeechDuration = 0.25f,
                          windowSize = WINDOW,
                          maxSpeechDuration = 4.0f,
                      ),
                  sampleRate = Mfcc.SAMPLE_RATE,
                  numThreads = 1,
                  provider = "cpu",
                  debug = false,
              ),
      )

  private val pending = FloatArray(WINDOW)
  private var filled = 0

  override fun accept(samples: FloatArray) {
    var i = 0
    while (i < samples.size) {
      val n = minOf(WINDOW - filled, samples.size - i)
      System.arraycopy(samples, i, pending, filled, n)
      filled += n
      i += n
      if (filled == WINDOW) {
        vad.acceptWaveform(pending.copyOf())
        filled = 0
      }
    }
  }

  override fun speaking(): Boolean = vad.isSpeechDetected()

  override fun nextSegment(): FloatArray? {
    if (vad.empty()) return null
    val seg = vad.front().samples
    vad.pop()
    return seg
  }

  override fun flush() = vad.flush()

  override fun reset() {
    filled = 0
    vad.reset()
  }

  override fun release() = vad.release()

  companion object {
    const val WINDOW = 512
  }
}
