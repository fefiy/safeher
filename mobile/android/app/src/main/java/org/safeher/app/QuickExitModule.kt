package org.safeher.app

import android.os.Process
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.io.File

/**
 * Quick exit: closes SafeHer and removes it from the recent-apps list so nobody
 * looking at the phone can switch back to it.
 */
class QuickExitModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  @ReactMethod
  fun exit() {
    val activity = reactApplicationContext.currentActivity
    if (activity != null) {
      activity.runOnUiThread {
        activity.finishAndRemoveTask()
        Process.killProcess(Process.myPid())
      }
    } else {
      Process.killProcess(Process.myPid())
    }
  }

  companion object {
    const val NAME = "QuickExit"
  }
}

/**
 * No traces: deletes temporary files (voice notes, picked-photo copies) after they
 * are uploaded. Only files inside SafeHer's own cache or files folder can be deleted.
 */
class SafeFilesModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  @ReactMethod
  fun deleteFile(pathOrUri: String, promise: Promise) {
    try {
      val path = pathOrUri.removePrefix("file://")
      val file = File(path).canonicalFile
      val allowed =
          listOf(reactApplicationContext.cacheDir, reactApplicationContext.filesDir).map {
            it.canonicalPath + File.separator
          }
      if (allowed.none { file.path.startsWith(it) }) {
        promise.resolve(false)
        return
      }
      promise.resolve(!file.exists() || file.delete())
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  companion object {
    const val NAME = "SafeFiles"
  }
}

class QuickExitPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      when (name) {
        QuickExitModule.NAME -> QuickExitModule(reactContext)
        SafeFilesModule.NAME -> SafeFilesModule(reactContext)
        else -> null
      }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    listOf(QuickExitModule.NAME to QuickExitModule::class.java, SafeFilesModule.NAME to SafeFilesModule::class.java)
        .associate { (name, cls) ->
          name to
              ReactModuleInfo(
                  name,
                  cls.name,
                  canOverrideExistingModule = false,
                  needsEagerInit = false,
                  isCxxModule = false,
                  isTurboModule = false,
              )
        }
  }
}
