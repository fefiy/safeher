package org.safeher.app.sos

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/**
 * JavaScript bridge for the SOS service (mobile/src/sos/SOS.ts).
 * Events go to JS as "SafeHerSos": {type, secondsLeft?, trigger?, code?}.
 */
class SosModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

  private val config by lazy { SosConfig(reactApplicationContext) }

  override fun getName(): String = NAME

  override fun initialize() {
    super.initialize()
    SosEvents.sink = { type, extras ->
      val map = Arguments.createMap()
      map.putString("type", type)
      extras.forEach { (k, v) ->
        when (v) {
          is Int -> map.putInt(k, v)
          is Boolean -> map.putBoolean(k, v)
          else -> map.putString(k, v.toString())
        }
      }
      // Works in bridgeless (New Architecture) mode too; SosEvents swallows errors if JS is gone.
      reactApplicationContext.emitDeviceEvent(EVENT, map)
    }
  }

  override fun invalidate() {
    SosEvents.sink = null
    super.invalidate()
  }

  /** Saves the config and starts the always-on service (called on every app start). */
  @ReactMethod
  fun start(options: ReadableMap, promise: Promise) {
    try {
      config.userId = options.getString("userId")
      config.apiBaseUrl = options.getString("apiBaseUrl")
      config.authToken = options.getString("authToken")
      options.getString("pin")?.takeIf { it.isNotEmpty() }?.let { config.setPin(it) }
      config.testContactPhone =
          if (options.hasKey("testContactPhone") && !options.isNull("testContactPhone")) {
            options.getString("testContactPhone")
          } else {
            null
          }
      if (options.hasKey("smsAlert")) options.getString("smsAlert")?.let { config.smsAlert = it }
      if (options.hasKey("smsAlertNoLocation")) {
        options.getString("smsAlertNoLocation")?.let { config.smsAlertNoLocation = it }
      }
      if (options.hasKey("smsSafe")) options.getString("smsSafe")?.let { config.smsSafe = it }
      SosService.send(reactApplicationContext, SosService.ACTION_START)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("sos_start", "Could not start SOS", e)
    }
  }

  @ReactMethod
  fun setContacts(list: ReadableArray, promise: Promise) {
    config.contacts =
        (0 until list.size()).mapNotNull { i ->
          val m = list.getMap(i) ?: return@mapNotNull null
          val phone = m.getString("phone") ?: return@mapNotNull null
          SosContact(m.getString("name") ?: "", phone, if (m.hasKey("order")) m.getInt("order") else i + 1)
        }
    promise.resolve(null)
  }

  @ReactMethod
  fun trigger(trigger: String, promise: Promise) {
    SosService.send(reactApplicationContext, SosService.ACTION_TRIGGER) {
      putExtra(SosService.EXTRA_TRIGGER, trigger)
    }
    promise.resolve(null)
  }

  /** PIN cancels during the 5-second window. Resolves false for a wrong PIN. */
  @ReactMethod
  fun cancel(pin: String, promise: Promise) {
    if (!config.checkPin(pin)) {
      promise.resolve(false)
      return
    }
    SosService.send(reactApplicationContext, SosService.ACTION_CANCEL)
    promise.resolve(true)
  }

  /** "I'm safe": PIN ends the alert and tells contacts. Resolves false for a wrong PIN. */
  @ReactMethod
  fun imSafe(pin: String, promise: Promise) {
    if (!config.checkPin(pin)) {
      promise.resolve(false)
      return
    }
    SosService.send(reactApplicationContext, SosService.ACTION_SAFE) { putExtra(SosService.EXTRA_PIN, pin) }
    promise.resolve(true)
  }

  /** "idle" | "countdown" | "active", so the app shows the right panel when reopened. */
  @ReactMethod
  fun getState(promise: Promise) {
    val s = if (SosService.state == SosState.IDLE && config.alertActive) SosState.ACTIVE else SosService.state
    promise.resolve(s.js)
  }

  @ReactMethod
  fun setVoiceTriggerEnabled(enabled: Boolean, promise: Promise) {
    config.voiceTriggerEnabled = enabled
    promise.resolve(null)
  }

  /** Voice code word (B3) is not built yet: always false. */
  @ReactMethod
  fun enrollCodeWord(promise: Promise) {
    promise.resolve(false)
  }

  /** "Delete everything": stops the service and wipes the SOS config. */
  @ReactMethod
  fun reset(promise: Promise) {
    SosService.send(reactApplicationContext, SosService.ACTION_STOP)
    config.wipe()
    promise.resolve(null)
  }

  // ---- B1: silent SMS and call test (never 991) ----

  @ReactMethod
  fun testSms(number: String, promise: Promise) {
    promise.resolve(
        SilentSms.send(reactApplicationContext, number, "SafeHer test: this is a silent SMS test. No action needed."),
    )
  }

  @ReactMethod
  fun testCall(number: String, promise: Promise) {
    promise.resolve(SilentCaller.place(reactApplicationContext, number))
  }

  /** Opens the battery-optimisation prompt so Android doesn't stop the SOS service. */
  @ReactMethod
  fun openBatterySettings(promise: Promise) {
    val ctx = reactApplicationContext
    try {
      val pm = ctx.getSystemService(PowerManager::class.java)
      val intent =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !pm.isIgnoringBatteryOptimizations(ctx.packageName)) {
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
          } else {
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
          }
      ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun isIgnoringBatteryOptimizations(promise: Promise) {
    val ctx = reactApplicationContext
    val pm = ctx.getSystemService(PowerManager::class.java)
    promise.resolve(Build.VERSION.SDK_INT < Build.VERSION_CODES.M || pm.isIgnoringBatteryOptimizations(ctx.packageName))
  }

  // Required by NativeEventEmitter.
  @ReactMethod fun addListener(eventName: String) {}

  @ReactMethod fun removeListeners(count: Double) {}

  companion object {
    const val NAME = "SosModule"
    const val EVENT = "SafeHerSos"
  }
}

class SosPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      if (name == SosModule.NAME) SosModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
        SosModule.NAME to
            ReactModuleInfo(
                SosModule.NAME,
                SosModule::class.java.name,
                canOverrideExistingModule = false,
                needsEagerInit = false,
                isCxxModule = false,
                isTurboModule = false,
            ),
    )
  }
}
