package org.safeher.app.voice

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder

/** 16 kHz mono microphone reader that yields float samples in [-1, 1]. */
internal class MicReader private constructor(private val record: AudioRecord, private val chunk: Int) {
  private val pcm = ShortArray(chunk)

  /** Blocks until up to ~100 ms of audio is read. Null on error. */
  fun read(): FloatArray? {
    val n = record.read(pcm, 0, chunk)
    if (n <= 0) return null
    return FloatArray(n) { pcm[it] / 32768f }
  }

  fun close() {
    try {
      record.stop()
    } catch (e: Exception) {}
    record.release()
  }

  companion object {
    @SuppressLint("MissingPermission")
    fun open(): MicReader? {
      val rate = Mfcc.SAMPLE_RATE
      val chunk = rate / 10
      val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
      return try {
        // VOICE_RECOGNITION: no automatic gain tricks, closest to how she sounds.
        val r =
            AudioRecord(
                MediaRecorder.AudioSource.VOICE_RECOGNITION,
                rate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                maxOf(min, chunk * 4),
            )
        if (r.state != AudioRecord.STATE_INITIALIZED) {
          r.release()
          null
        } else {
          r.startRecording()
          MicReader(r, chunk)
        }
      } catch (e: Exception) {
        null
      }
    }
  }
}

sealed class CaptureResult {
  data class Ok(val samples: FloatArray) : CaptureResult()

  /** no_mic | no_speech | too_short | too_long */
  data class Failed(val reason: String) : CaptureResult()
}

/**
 * Records ONE spoken word for enrollment or the test button: waits up to
 * [waitMs] for speech, then returns the speech segment the VAD cut out.
 */
object VoiceCapture {
  private const val MIN_SAMPLES = Mfcc.SAMPLE_RATE * 3 / 10 // 0.3 s
  private const val MAX_SAMPLES = Mfcc.SAMPLE_RATE * 3 // 3 s

  fun captureOne(engine: VoiceEngine, waitMs: Long = 6_000): CaptureResult {
    val mic = MicReader.open() ?: return CaptureResult.Failed("no_mic")
    val vad = engine.newVad()
    try {
      val deadline = System.currentTimeMillis() + waitMs
      var heard = false
      while (System.currentTimeMillis() < deadline || (heard && vad.speaking())) {
        val samples = mic.read() ?: return CaptureResult.Failed("no_mic")
        vad.accept(samples)
        if (vad.speaking()) heard = true
        vad.nextSegment()?.let { return check(it) }
      }
      vad.flush()
      return vad.nextSegment()?.let { check(it) } ?: CaptureResult.Failed("no_speech")
    } finally {
      mic.close()
      vad.release()
    }
  }

  private fun check(seg: FloatArray): CaptureResult =
      when {
        seg.size < MIN_SAMPLES -> CaptureResult.Failed("too_short")
        seg.size > MAX_SAMPLES -> CaptureResult.Failed("too_long")
        else -> CaptureResult.Ok(seg)
      }
}

/**
 * Always-on listener used by SosService. Everything stays in memory: speech segments
 * are checked and dropped, nothing is recorded or uploaded. Calls [onMatch] on its
 * own thread when her code word is heard in her voice.
 */
class VoiceTrigger(
    private val engine: VoiceEngine,
    private val profile: VoiceProfile,
    private val onMatch: () -> Unit,
) {
  @Volatile private var running = false
  private var thread: Thread? = null
  private var lastMatchAt = 0L

  val isRunning: Boolean
    get() = running

  fun start(): Boolean {
    if (running) return true
    if (!engine.available) return false
    running = true
    thread =
        Thread({ loop() }, "safeher-voice").apply {
          isDaemon = true
          priority = Thread.NORM_PRIORITY - 1
          start()
        }
    return true
  }

  fun stop() {
    running = false
    thread?.join(1_500)
    thread = null
  }

  private fun loop() {
    val mic = MicReader.open()
    if (mic == null) {
      running = false
      return
    }
    val vad = engine.newVad()
    try {
      while (running) {
        val samples = mic.read() ?: break
        vad.accept(samples)
        while (true) {
          val seg = vad.nextSegment() ?: break
          if (!VoiceMatcher.plausibleLength(seg.size, profile)) continue
          val now = System.currentTimeMillis()
          if (now - lastMatchAt < COOLDOWN_MS) continue
          if (VoiceMatcher.score(seg, profile, engine).match) {
            lastMatchAt = now
            onMatch()
          }
        }
      }
    } finally {
      mic.close()
      vad.release()
      running = false
    }
  }

  companion object {
    const val COOLDOWN_MS = 30_000L
  }
}

/** Shared state so enrollment and the SOS listener never fight over the microphone. */
object VoiceState {
  @Volatile var enrolling = false

  /** Recordings collected during the current enrollment (memory only). */
  val session = mutableListOf<FloatArray>()

  @Volatile private var engine: VoiceEngine? = null

  @Synchronized
  fun engine(context: android.content.Context): VoiceEngine =
      engine ?: createVoiceEngine(context).also { engine = it }
}
