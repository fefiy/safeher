package org.safeher.app.sos

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Starts the SOS service after a reboot or an app update, once she has signed up. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED -> {
        if (SosConfig(context).isConfigured) {
          SosService.send(context, SosService.ACTION_START)
        }
      }
    }
  }
}
