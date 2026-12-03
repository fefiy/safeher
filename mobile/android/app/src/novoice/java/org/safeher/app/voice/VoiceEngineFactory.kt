package org.safeher.app.voice

import android.content.Context

/**
 * Built when the sherpa-onnx files were not downloaded (`npm run voice:fetch`).
 * The voice code word reports itself unavailable; everything else works.
 */
fun createVoiceEngine(context: Context): VoiceEngine = UnavailableVoiceEngine

private object UnavailableVoiceEngine : VoiceEngine {
  override val available = false

  override fun newVad(): VoiceVad = NoVad

  override fun embedding(samples: FloatArray): FloatArray? = null

  override fun release() {}
}

private object NoVad : VoiceVad {
  override fun accept(samples: FloatArray) {}

  override fun speaking() = false

  override fun nextSegment(): FloatArray? = null

  override fun flush() {}

  override fun reset() {}

  override fun release() {}
}
