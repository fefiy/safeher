package org.safeher.app.sos

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Hidden recording in 15-second WAV chunks (16 kHz mono PCM) written to the app's
 * private cache, never the gallery or shared storage. Each finished chunk is handed
 * to [onChunk]; the caller uploads it and deletes it.
 *
 * Note: while a phone call is active, Android may give this recorder silence,
 * because the call owns the microphone. Recording continues after the call ends.
 */
class AudioChunkRecorder(
    context: Context,
    private val onChunk: (file: File, chunkNo: Int) -> Unit,
    private val onError: (code: String) -> Unit,
) {
  private val dir = chunkDir(context)

  @Volatile private var running = false
  private var thread: Thread? = null

  @SuppressLint("MissingPermission")
  fun start(firstChunkNo: Int) {
    if (running) return
    running = true
    thread =
        Thread({ loop(firstChunkNo) }, "safeher-audio").apply {
          isDaemon = true
          start()
        }
  }

  fun stop() {
    running = false
    thread?.join(2_000)
    thread = null
  }

  @SuppressLint("MissingPermission")
  private fun loop(firstChunkNo: Int) {
    val minBuf = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val bufSize = maxOf(minBuf, RATE / 2)
    val recorder =
        try {
          AudioRecord(
              MediaRecorder.AudioSource.MIC,
              RATE,
              AudioFormat.CHANNEL_IN_MONO,
              AudioFormat.ENCODING_PCM_16BIT,
              bufSize,
          )
        } catch (e: Exception) {
          running = false
          onError("mic_unavailable")
          return
        }
    if (recorder.state != AudioRecord.STATE_INITIALIZED) {
      recorder.release()
      running = false
      onError("mic_unavailable")
      return
    }

    val chunkBytes = RATE * 2 * CHUNK_SECONDS
    val buffer = ByteArray(bufSize)
    var pcm = ByteArrayOutputStream(chunkBytes)
    var chunkNo = firstChunkNo
    try {
      recorder.startRecording()
      while (running) {
        val n = recorder.read(buffer, 0, buffer.size)
        if (n > 0) pcm.write(buffer, 0, n)
        if (pcm.size() >= chunkBytes) {
          emit(pcm.toByteArray(), chunkNo++)
          pcm = ByteArrayOutputStream(chunkBytes)
        }
      }
      // Keep the last partial chunk if it has at least 1 second of sound.
      if (pcm.size() >= RATE * 2) emit(pcm.toByteArray(), chunkNo)
    } catch (e: Exception) {
      onError("mic_unavailable")
    } finally {
      try {
        recorder.stop()
      } catch (e: Exception) {}
      recorder.release()
      running = false
    }
  }

  private fun emit(pcm: ByteArray, chunkNo: Int) {
    val file = File(dir, "chunk-%05d.wav".format(chunkNo))
    FileOutputStream(file).use { out ->
      out.write(wavHeader(pcm.size))
      out.write(pcm)
    }
    onChunk(file, chunkNo)
  }

  private fun wavHeader(dataLen: Int): ByteArray =
      ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
        put("RIFF".toByteArray())
        putInt(36 + dataLen)
        put("WAVE".toByteArray())
        put("fmt ".toByteArray())
        putInt(16)
        putShort(1.toShort()) // PCM
        putShort(1.toShort()) // mono
        putInt(RATE)
        putInt(RATE * 2) // byte rate
        putShort(2.toShort()) // block align
        putShort(16.toShort()) // bits per sample
        put("data".toByteArray())
        putInt(dataLen)
      }.array()

  companion object {
    const val RATE = 16_000
    const val CHUNK_SECONDS = 15

    fun chunkDir(context: Context): File = File(context.cacheDir, "sos-audio").apply { mkdirs() }

    /** Finished chunks on disk, oldest first (including ones left by a killed run). */
    fun pendingChunks(context: Context): List<File> =
        chunkDir(context).listFiles { f -> f.name.endsWith(".wav") }?.sortedBy { it.name } ?: emptyList()
  }
}
