package org.safeher.app.sos

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.os.Handler
import android.os.Looper
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.tasks.CancellationTokenSource

/**
 * One-shot location with a timeout. Falls back to the last known location when
 * GPS is off or slow, and to null when nothing is known or permission is missing.
 */
class LocationHelper(context: Context) {

  private val client = LocationServices.getFusedLocationProviderClient(context.applicationContext)
  private val main = Handler(Looper.getMainLooper())

  @Volatile var lastKnown: Location? = null
    private set

  @SuppressLint("MissingPermission")
  fun current(timeoutMs: Long, callback: (Location?) -> Unit) {
    var done = false
    val token = CancellationTokenSource()
    fun finish(loc: Location?) {
      if (done) return
      done = true
      if (loc != null) lastKnown = loc
      callback(loc ?: lastKnown)
    }
    val fallback = Runnable {
      token.cancel()
      useLastLocation { finish(it) }
    }
    main.postDelayed(fallback, timeoutMs)
    try {
      client
          .getCurrentLocation(LocationRequest.PRIORITY_HIGH_ACCURACY, token.token)
          .addOnSuccessListener { loc ->
            if (loc != null) {
              main.removeCallbacks(fallback)
              finish(loc)
            }
          }
          .addOnFailureListener {
            main.removeCallbacks(fallback)
            useLastLocation { finish(it) }
          }
    } catch (e: SecurityException) {
      main.removeCallbacks(fallback)
      finish(null)
    }
  }

  @SuppressLint("MissingPermission")
  private fun useLastLocation(callback: (Location?) -> Unit) {
    try {
      client.lastLocation
          .addOnSuccessListener { callback(it) }
          .addOnFailureListener { callback(null) }
    } catch (e: SecurityException) {
      callback(null)
    }
  }
}
