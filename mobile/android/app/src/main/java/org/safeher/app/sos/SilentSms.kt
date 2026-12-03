package org.safeher.app.sos

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Looper
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Sends SMS straight from her SIM with SmsManager: works with no internet, costs her
 * normal SMS rate, reaches any number (AfroMessage only reaches approved numbers during
 * its beta), makes no sound, and shows nothing on screen.
 *
 * Known limit: Android writes messages sent by a non-default SMS app into the
 * phone's SMS "Sent" list. Only the default SMS app can avoid that.
 */
object SilentSms {

  /** Text one message per number (one text each). */
  data class Message(val phone: String, val text: String)

  /** SMS permission granted and the phone can send SMS at all. */
  fun canSend(context: Context): Boolean =
      ContextCompat.checkSelfPermission(context, Manifest.permission.SEND_SMS) ==
          PackageManager.PERMISSION_GRANTED &&
          context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)

  /** Fire and forget: true when the message was handed to the radio. */
  fun send(context: Context, number: String, text: String): Boolean {
    if (SosConfig.isEmergencyNumber(number) || !canSend(context)) {
      return false
    }
    return try {
      val sms = manager(context)
      val parts = sms.divideMessage(text)
      if (parts.size > 1) {
        sms.sendMultipartTextMessage(number, null, parts, null, null)
      } else {
        sms.sendTextMessage(number, null, text, null, null)
      }
      true
    } catch (e: Exception) {
      false
    }
  }

  /**
   * Sends every message, then waits (up to [timeoutMs]) for Android to say whether each
   * one really left the phone. Returns the numbers that failed — no airtime, no signal,
   * no permission — so the caller can send those through the server instead.
   *
   * Blocks: never call on the main thread (the "sent" results arrive there).
   */
  fun sendAllConfirmed(context: Context, messages: List<Message>, timeoutMs: Long = 45_000): List<String> {
    check(Looper.myLooper() != Looper.getMainLooper()) { "sendAllConfirmed blocks; call it off the main thread" }
    if (messages.isEmpty()) return emptyList()
    if (!canSend(context)) return messages.map { it.phone }

    val sms = manager(context)
    val pending = mutableListOf<Triple<String, CountDownLatch, AtomicBoolean>>()
    val receivers = mutableListOf<BroadcastReceiver>()
    val failed = mutableListOf<String>()

    for ((i, m) in messages.withIndex()) {
      if (SosConfig.isEmergencyNumber(m.phone)) {
        failed += m.phone
        continue
      }
      try {
        val parts = sms.divideMessage(m.text)
        val latch = CountDownLatch(parts.size)
        val ok = AtomicBoolean(true)
        val action = "org.safeher.app.SMS_SENT.${UUID.randomUUID()}"
        val receiver =
            object : BroadcastReceiver() {
              override fun onReceive(c: Context, intent: Intent) {
                if (resultCode != Activity.RESULT_OK) ok.set(false)
                latch.countDown()
              }
            }
        ContextCompat.registerReceiver(
            context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
        receivers += receiver
        val sent =
            PendingIntent.getBroadcast(
                context,
                i,
                Intent(action).setPackage(context.packageName),
                PendingIntent.FLAG_IMMUTABLE,
            )
        if (parts.size > 1) {
          sms.sendMultipartTextMessage(m.phone, null, parts, ArrayList(parts.map { sent }), null)
        } else {
          sms.sendTextMessage(m.phone, null, m.text, sent, null)
        }
        pending += Triple(m.phone, latch, ok)
      } catch (e: Exception) {
        failed += m.phone
      }
    }

    val deadline = System.currentTimeMillis() + timeoutMs
    for ((phone, latch, ok) in pending) {
      val left = (deadline - System.currentTimeMillis()).coerceAtLeast(0)
      val done = latch.await(left, TimeUnit.MILLISECONDS)
      if (!done || !ok.get()) failed += phone
    }
    receivers.forEach { runCatching { context.unregisterReceiver(it) } }
    return failed
  }

  fun mapLink(lat: Double, lng: Double): String =
      "https://maps.google.com/?q=%.6f,%.6f".format(java.util.Locale.US, lat, lng)

  private fun manager(context: Context): SmsManager =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        context.getSystemService(SmsManager::class.java)
      } else {
        @Suppress("DEPRECATION") SmsManager.getDefault()
      }
}
