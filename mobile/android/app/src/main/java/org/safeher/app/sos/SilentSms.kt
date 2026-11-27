package org.safeher.app.sos

import android.content.Context
import android.os.Build
import android.telephony.SmsManager

/**
 * Sends SMS straight from her SIM with SmsManager: works with no internet,
 * makes no sound, and shows nothing on screen.
 *
 * Known limit: Android writes messages sent by a non-default SMS app into the
 * phone's SMS "Sent" list. Only the default SMS app can avoid that.
 */
object SilentSms {

  fun send(context: Context, number: String, text: String): Boolean {
    if (SosConfig.isEmergencyNumber(number)) {
      return false
    }
    return try {
      val sms: SmsManager =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(SmsManager::class.java)
          } else {
            @Suppress("DEPRECATION") SmsManager.getDefault()
          }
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

  fun mapLink(lat: Double, lng: Double): String =
      "https://maps.google.com/?q=%.6f,%.6f".format(java.util.Locale.US, lat, lng)
}
