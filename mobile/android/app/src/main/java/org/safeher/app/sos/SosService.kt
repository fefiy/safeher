package org.safeher.app.sos

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.util.concurrent.Executors
import org.safeher.app.MainActivity
import org.safeher.app.R
import org.safeher.app.voice.VoiceProfileStore
import org.safeher.app.voice.VoiceState
import org.safeher.app.voice.VoiceTrigger

/**
 * Keeps SafeHer's SOS ready with the phone locked in a pocket.
 *
 * Triggers: the app's SOS button (ACTION_TRIGGER) and the power button pressed
 * 3 times within 2 seconds (3 screen on/off changes). After a 5-second silent
 * cancel window the alert:
 *  1. silences the phone,
 *  2. texts every contact a map link from her SIM (works offline),
 *  3. creates the alert on the server (AfroMessage SMS + tracking link),
 *  4. calls contact 1 silently, then 2 and 3 if unanswered,
 *  5. records audio in 15 s chunks and sends her location every 30 s,
 * until "I'm safe" with the PIN (ACTION_SAFE).
 */
class SosService : Service() {

  private val main = Handler(Looper.getMainLooper())
  private val io = Executors.newSingleThreadExecutor()

  private lateinit var config: SosConfig
  private lateinit var api: SosApi
  private lateinit var location: LocationHelper
  private lateinit var caller: SilentCaller
  private var recorder: AudioChunkRecorder? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var micAllowed = false
  private var voice: VoiceTrigger? = null

  private val screenEvents = ArrayDeque<Long>()

  private val screenReceiver =
      object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
          onScreenToggle()
        }
      }

  // ---------------------------------------------------------------- lifecycle

  override fun onCreate() {
    super.onCreate()
    config = SosConfig(this)
    api = SosApi(config)
    location = LocationHelper(this)
    caller = SilentCaller(this)
    createChannel()
    val filter =
        IntentFilter().apply {
          addAction(Intent.ACTION_SCREEN_ON)
          addAction(Intent.ACTION_SCREEN_OFF)
        }
    ContextCompat.registerReceiver(this, screenReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!promoteToForeground()) {
      SosEvents.emit("error", mapOf("code" to "permissions"))
      stopSelf()
      return START_NOT_STICKY
    }
    running = true
    when (intent?.action) {
      ACTION_TRIGGER -> trigger(intent.getStringExtra(EXTRA_TRIGGER) ?: "button")
      ACTION_CANCEL -> cancelCountdown()
      ACTION_SAFE -> endAlert(intent.getStringExtra(EXTRA_PIN) ?: "")
      ACTION_STOP -> {
        stopVoice()
        stopAlertWork()
        stopSelf()
        return START_NOT_STICKY
      }
      else -> if (config.alertActive && state == SosState.IDLE) resumeAlert()
    }
    refreshVoice()
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    try {
      unregisterReceiver(screenReceiver)
    } catch (e: Exception) {}
    main.removeCallbacksAndMessages(null)
    stopVoice()
    recorder?.stop()
    caller.stop()
    releaseWakeLock()
    io.shutdown()
    if (state == SosState.COUNTDOWN) state = SosState.IDLE
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  // ---------------------------------------------------------------- triggers

  private fun onScreenToggle() {
    val now = System.currentTimeMillis()
    screenEvents.addLast(now)
    while (screenEvents.isNotEmpty() && now - screenEvents.first() > POWER_WINDOW_MS) {
      screenEvents.removeFirst()
    }
    if (screenEvents.size >= POWER_PRESSES) {
      screenEvents.clear()
      trigger("power")
    }
  }

  private fun trigger(trigger: String) {
    if (state != SosState.IDLE || !config.isConfigured) return
    state = SosState.COUNTDOWN
    // The alert needs the microphone for its recording; the code-word listener pauses.
    stopVoice()
    var left = CANCEL_WINDOW_S
    val tick =
        object : Runnable {
          override fun run() {
            if (state != SosState.COUNTDOWN) return
            if (left > 0) {
              SosEvents.emit("countdown", mapOf("secondsLeft" to left))
              left -= 1
              main.postDelayed(this, 1_000)
            } else {
              startAlert(trigger)
            }
          }
        }
    main.post(tick)
  }

  private fun cancelCountdown() {
    if (state != SosState.COUNTDOWN) return
    state = SosState.IDLE
    main.removeCallbacksAndMessages(null)
    SosEvents.emit("cancelled")
    refreshVoice()
  }

  // ---------------------------------------------------------------- voice code word (B3)

  /**
   * Listens for her code word only when: she turned it on, recorded it, the service has
   * microphone access, no alert is running, and she is not recording/testing the word.
   */
  private fun refreshVoice() {
    val engine = VoiceState.engine(this)
    val profile = if (config.voiceTriggerEnabled) VoiceProfileStore.load(this) else null
    val shouldRun =
        profile != null &&
            engine.available &&
            micAllowed &&
            state == SosState.IDLE &&
            !config.alertActive &&
            !VoiceState.enrolling &&
            hasPermission(Manifest.permission.RECORD_AUDIO)
    if (!shouldRun) {
      stopVoice()
      return
    }
    if (voice?.isRunning == true) return
    voice =
        VoiceTrigger(engine, profile!!) { main.post { trigger("codeword") } }.also {
          if (!it.start()) voice = null
        }
  }

  private fun stopVoice() {
    voice?.stop()
    voice = null
  }

  // ---------------------------------------------------------------- alert

  private fun startAlert(trigger: String) {
    state = SosState.ACTIVE
    config.alertActive = true
    config.alertTrigger = trigger
    config.audioChunkNo = 0
    acquireWakeLock()
    silencePhone()
    SosEvents.emit("started", mapOf("trigger" to trigger))

    val recipients = config.recipients()
    location.current(FIRST_FIX_TIMEOUT_MS) { loc ->
      val text =
          if (loc != null) config.smsAlert.replace("{link}", SilentSms.mapLink(loc.latitude, loc.longitude))
          else config.smsAlertNoLocation
      recipients.forEach { SilentSms.send(this, it, text) }
      // Give the SMS a head start before the line is busy with a call.
      main.postDelayed({ if (state == SosState.ACTIVE) caller.callInOrder(recipients) }, 2_000)
      io.execute { ensureAlertCreated(loc?.latitude, loc?.longitude) }
    }

    startRecording()
    main.postDelayed(locationTick, LOCATION_INTERVAL_MS)
  }

  /** The service was killed mid-alert and restarted: keep tracking, don't re-send SMS. */
  private fun resumeAlert() {
    state = SosState.ACTIVE
    acquireWakeLock()
    SosEvents.emit("started", mapOf("trigger" to (config.alertTrigger ?: "button")))
    io.execute { ensureAlertCreated(null, null) }
    startRecording()
    main.post(locationTick)
  }

  private val locationTick =
      object : Runnable {
        override fun run() {
          if (state != SosState.ACTIVE) return
          location.current(LOCATION_FIX_TIMEOUT_MS) { loc ->
            if (loc != null) {
              val at = System.currentTimeMillis()
              io.execute {
                val id = ensureAlertCreated(loc.latitude, loc.longitude)
                if (id != null) api.sendLocation(id, loc.latitude, loc.longitude, at)
              }
            }
          }
          main.postDelayed(this, LOCATION_INTERVAL_MS)
        }
      }

  /** Runs on [io]. Creates the server alert once; retries on later ticks when offline. */
  private fun ensureAlertCreated(lat: Double?, lng: Double?): String? {
    config.alertId?.let { return it }
    // Text the tracking link from her SIM when we can: free, and reaches any number
    // (AfroMessage only reaches approved numbers during its beta).
    val fromPhone = SilentSms.canSend(this)
    val created = api.createAlert(config.alertTrigger ?: "button", lat, lng, fromPhone) ?: return null
    config.alertId = created.id
    if (fromPhone && created.trackingUrl != null) {
      // Waiting for "sent" results takes a while: don't hold up location and audio.
      val url = created.trackingUrl
      Thread { sendTrackingLink(created.id, url) }.start()
    }
    uploadPendingAudio(created.id)
    return created.id
  }

  /** Runs on its own thread. Numbers the SIM could not reach get the link through the server. */
  private fun sendTrackingLink(alertId: String, url: String) {
    val text = config.smsTracking.replace("{link}", url)
    val failed = SilentSms.sendAllConfirmed(this, config.recipients().map { SilentSms.Message(it, text) })
    if (failed.isNotEmpty()) api.smsFallback(alertId, failed)
  }

  private fun startRecording() {
    val rec =
        AudioChunkRecorder(
            this,
            onChunk = { _, _ -> io.execute { config.alertId?.let { uploadPendingAudio(it) } } },
            onError = { code -> SosEvents.emit("error", mapOf("code" to code)) },
        )
    recorder = rec
    if (micAllowed && hasPermission(Manifest.permission.RECORD_AUDIO)) {
      rec.start(config.audioChunkNo)
    }
  }

  /** Runs on [io]. Uploads every chunk on disk in order; deletes each after upload. */
  private fun uploadPendingAudio(alertId: String) {
    for (file in AudioChunkRecorder.pendingChunks(this)) {
      val no = chunkNo(file) ?: continue
      if (api.uploadAudio(alertId, file, no)) {
        file.delete()
        if (no + 1 > config.audioChunkNo) config.audioChunkNo = no + 1
      } else {
        return // Offline: try again after the next chunk.
      }
    }
  }

  private fun endAlert(pin: String) {
    if (state != SosState.ACTIVE && !config.alertActive) return
    val alertId = config.alertId
    val recipients = config.recipients()
    stopAlertWork()
    // She is safe now; uploads below may still take a while, but the alert is over.
    config.alertActive = false
    restorePhoneSound()
    val safeText = config.smsSafe
    io.execute {
      // "I'm safe" from her SIM first; the server texts only the numbers that failed.
      val fromPhone = SilentSms.canSend(this)
      val failed =
          if (fromPhone) SilentSms.sendAllConfirmed(this, recipients.map { SilentSms.Message(it, safeText) })
          else recipients
      val id = alertId ?: ensureAlertCreated(null, null)
      if (id != null) {
        uploadPendingAudio(id)
        api.markSafe(id, pin, fromPhone, failed)
      }
      // Never leave recordings on the phone, even ones that could not be sent.
      AudioChunkRecorder.pendingChunks(this).forEach { it.delete() }
      config.clearAlert()
    }
    SosEvents.emit("safe")
    main.postDelayed({ refreshVoice() }, 2_000)
  }

  private fun stopAlertWork() {
    state = SosState.IDLE
    main.removeCallbacksAndMessages(null)
    recorder?.stop()
    caller.stop()
    releaseWakeLock()
  }

  // ---------------------------------------------------------------- phone sound

  private fun silencePhone() {
    val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    if (config.savedRingerMode == -1) config.savedRingerMode = audio.ringerMode
    try {
      audio.ringerMode = AudioManager.RINGER_MODE_SILENT
    } catch (e: SecurityException) {
      // Silent mode needs Do Not Disturb access on some phones: turn the volumes down instead.
      listOf(AudioManager.STREAM_RING, AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM).forEach {
        try {
          audio.setStreamVolume(it, 0, 0)
        } catch (e2: Exception) {}
      }
    }
  }

  private fun restorePhoneSound() {
    val saved = config.savedRingerMode
    if (saved == -1) return
    try {
      (getSystemService(Context.AUDIO_SERVICE) as AudioManager).ringerMode = saved
    } catch (e: Exception) {}
  }

  // ---------------------------------------------------------------- foreground

  /**
   * Starts as a foreground service. Microphone access only works if the service was
   * started while SafeHer was on screen (Android 14 rule), so after a reboot the
   * service runs with location only until she opens the app once.
   */
  private fun promoteToForeground(): Boolean {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification)
      micAllowed = true
      return true
    }
    val loc = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
    val mic = ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    val attempts =
        listOf(loc or mic to true, loc to false, mic to true).filter { (type, _) ->
          (type and loc == 0 || hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)) &&
              (type and mic == 0 || hasPermission(Manifest.permission.RECORD_AUDIO))
        }
    for ((type, withMic) in attempts) {
      try {
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        micAllowed = withMic
        return true
      } catch (e: Exception) {
        // Not allowed from the background with this type: try the next one.
      }
    }
    return false
  }

  /** Minimum-importance, silent, and deliberately plain: it must not draw attention. */
  private fun buildNotification(): Notification {
    val open =
        PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE,
        )
    return NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(R.mipmap.ic_launcher)
        .setContentTitle(getString(R.string.sos_service_title))
        .setPriority(NotificationCompat.PRIORITY_MIN)
        .setVisibility(NotificationCompat.VISIBILITY_SECRET)
        .setSilent(true)
        .setOngoing(true)
        .setShowWhen(false)
        .setContentIntent(open)
        .build()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel =
        NotificationChannel(CHANNEL_ID, getString(R.string.sos_service_title), NotificationManager.IMPORTANCE_MIN)
            .apply {
              setSound(null, null)
              enableVibration(false)
              setShowBadge(false)
              lockscreenVisibility = Notification.VISIBILITY_SECRET
            }
    (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    wakeLock =
        (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SafeHer:sos")
            .apply { acquire(MAX_ALERT_MS) }
  }

  private fun releaseWakeLock() {
    try {
      wakeLock?.takeIf { it.isHeld }?.release()
    } catch (e: Exception) {}
    wakeLock = null
  }

  private fun hasPermission(p: String) =
      ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

  private fun chunkNo(file: File): Int? =
      Regex("chunk-(\\d+)\\.wav").find(file.name)?.groupValues?.get(1)?.toIntOrNull()

  companion object {
    const val ACTION_START = "org.safeher.app.sos.START"
    const val ACTION_TRIGGER = "org.safeher.app.sos.TRIGGER"
    const val ACTION_CANCEL = "org.safeher.app.sos.CANCEL"
    const val ACTION_SAFE = "org.safeher.app.sos.SAFE"
    const val ACTION_STOP = "org.safeher.app.sos.STOP"
    /** Re-checks whether the code-word listener should run (settings / enrollment changed). */
    const val ACTION_VOICE_REFRESH = "org.safeher.app.sos.VOICE_REFRESH"
    const val EXTRA_TRIGGER = "trigger"
    const val EXTRA_PIN = "pin"

    const val CANCEL_WINDOW_S = 5
    const val POWER_PRESSES = 3
    const val POWER_WINDOW_MS = 2_000L
    const val FIRST_FIX_TIMEOUT_MS = 5_000L
    const val LOCATION_FIX_TIMEOUT_MS = 10_000L
    const val LOCATION_INTERVAL_MS = 30_000L
    const val MAX_ALERT_MS = 2 * 60 * 60 * 1000L

    private const val CHANNEL_ID = "safeher_background"
    private const val NOTIFICATION_ID = 4821

    @Volatile var state: SosState = SosState.IDLE
      private set

    @Volatile var running = false
      private set

    fun send(context: Context, action: String, extras: Intent.() -> Unit = {}) {
      val intent = Intent(context, SosService::class.java).setAction(action).apply(extras)
      try {
        ContextCompat.startForegroundService(context, intent)
      } catch (e: Exception) {
        // Starting from the background can be refused; the app retries on next open.
      }
    }
  }
}
