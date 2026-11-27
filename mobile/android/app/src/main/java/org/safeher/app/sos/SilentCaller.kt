package org.safeher.app.sos

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.telecom.TelecomManager
import android.telephony.PhoneStateListener
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager
import java.util.concurrent.Executors

/**
 * Silent open-line call: speakerphone off and in-call volume at its minimum, so
 * the person she calls hears the room but nothing is heard from her phone.
 *
 * Calls contacts in order. Android cannot tell an app when an outgoing call is
 * answered, so: if a call ends within [ANSWERED_AFTER_MS] it counts as not
 * answered and the next contact is called; a longer call counts as answered.
 */
class SilentCaller(private val context: Context) {

  private val main = Handler(Looper.getMainLooper())
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val telephony = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager

  private var queue: List<String> = emptyList()
  private var index = -1
  private var offhookAt = 0L
  private var running = false
  private var unregister: (() -> Unit)? = null

  private val noCallTimeout = Runnable { next() }

  fun callInOrder(numbers: List<String>) {
    stop()
    queue = numbers.filterNot { SosConfig.isEmergencyNumber(it) }
    index = -1
    running = queue.isNotEmpty()
    if (running) {
      listenToCallState()
      next()
    }
  }

  fun stop() {
    running = false
    main.removeCallbacks(noCallTimeout)
    unregister?.invoke()
    unregister = null
  }

  private fun next() {
    main.removeCallbacks(noCallTimeout)
    if (!running) return
    index += 1
    if (index >= queue.size) {
      stop()
      return
    }
    offhookAt = 0L
    if (!place(context, queue[index])) {
      main.postDelayed({ next() }, 1_000)
      return
    }
    // If the call never connects (no signal, refused), move on.
    main.postDelayed(noCallTimeout, NO_CALL_TIMEOUT_MS)
  }

  private fun onCallState(state: Int) {
    if (!running) return
    when (state) {
      TelephonyManager.CALL_STATE_OFFHOOK -> {
        main.removeCallbacks(noCallTimeout)
        if (offhookAt == 0L) offhookAt = System.currentTimeMillis()
        muteOurSide(audio)
      }
      TelephonyManager.CALL_STATE_IDLE -> {
        if (offhookAt == 0L) return
        val lasted = System.currentTimeMillis() - offhookAt
        if (lasted < ANSWERED_AFTER_MS) {
          main.postDelayed({ next() }, BETWEEN_CALLS_MS)
        } else {
          stop() // Answered: she has an open line, don't ring anyone else.
        }
      }
    }
  }

  @SuppressLint("MissingPermission")
  private fun listenToCallState() {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val executor = Executors.newSingleThreadExecutor()
        val cb =
            object : TelephonyCallback(), TelephonyCallback.CallStateListener {
              override fun onCallStateChanged(state: Int) {
                main.post { onCallState(state) }
              }
            }
        telephony.registerTelephonyCallback(executor, cb)
        unregister = {
          telephony.unregisterTelephonyCallback(cb)
          executor.shutdown()
        }
      } else {
        @Suppress("DEPRECATION")
        val listener =
            object : PhoneStateListener() {
              @Deprecated("Deprecated in Java")
              override fun onCallStateChanged(state: Int, phoneNumber: String?) {
                main.post { onCallState(state) }
              }
            }
        main.post {
          @Suppress("DEPRECATION") telephony.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
        }
        unregister = {
          @Suppress("DEPRECATION") telephony.listen(listener, PhoneStateListener.LISTEN_NONE)
        }
      }
    } catch (e: SecurityException) {
      // No READ_PHONE_STATE: we can't follow the call, so only contact 1 is called.
      unregister = null
    }
  }

  companion object {
    const val ANSWERED_AFTER_MS = 25_000L
    const val NO_CALL_TIMEOUT_MS = 45_000L
    const val BETWEEN_CALLS_MS = 3_000L

    /** Places one silent call. Also used by the B1 test button. */
    @SuppressLint("MissingPermission")
    fun place(context: Context, number: String): Boolean {
      if (SosConfig.isEmergencyNumber(number)) return false
      val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      muteOurSide(audio)
      val uri = Uri.fromParts("tel", number, null)
      return try {
        // TelecomManager.placeCall works from a background service; an ACTION_CALL
        // activity start would be blocked on Android 10+.
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager
        val extras = Bundle().apply { putBoolean(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, false) }
        telecom.placeCall(uri, extras)
        true
      } catch (e: Exception) {
        try {
          context.startActivity(Intent(Intent.ACTION_CALL, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          true
        } catch (e2: Exception) {
          false
        }
      }
    }

    fun muteOurSide(audio: AudioManager) {
      try {
        @Suppress("DEPRECATION")
        audio.isSpeakerphoneOn = false
        val min =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
              audio.getStreamMinVolume(AudioManager.STREAM_VOICE_CALL)
            } else {
              0
            }
        audio.setStreamVolume(AudioManager.STREAM_VOICE_CALL, min, 0)
      } catch (e: Exception) {
        // Some phones refuse; keep calling anyway.
      }
    }
  }
}
