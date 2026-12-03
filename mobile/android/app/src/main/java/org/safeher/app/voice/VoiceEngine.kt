package org.safeher.app.voice

/**
 * The parts of B3 that need sherpa-onnx (neural VAD + speaker embeddings).
 * Real implementation: src/voice/java (when `npm run voice:fetch` has been run).
 * Fallback: src/novoice/java, where [available] is false.
 * Both provide `fun createVoiceEngine(context: Context): VoiceEngine`.
 */
interface VoiceEngine {
  val available: Boolean

  /** A fresh voice-activity detector. Not thread-safe: one per audio thread. */
  fun newVad(): VoiceVad

  /** L2-normalised speaker embedding for a speech clip, or null if it can't be computed. */
  fun embedding(samples: FloatArray): FloatArray?

  fun release()
}

interface VoiceVad {
  /** Feed 16 kHz mono float samples (any length). */
  fun accept(samples: FloatArray)

  /** True while speech is being heard. */
  fun speaking(): Boolean

  /** Next finished speech segment, or null. */
  fun nextSegment(): FloatArray?

  /** Forces the current speech (if any) out as a segment. */
  fun flush()

  fun reset()

  fun release()
}
