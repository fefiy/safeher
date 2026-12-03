package org.safeher.app.sos

/**
 * Tiny bus from SosService to SosModule (which forwards to JavaScript as the
 * "SafeHerSos" event). Works when JS is not running: events are simply dropped.
 */
object SosEvents {
  @Volatile var sink: ((type: String, extras: Map<String, Any>) -> Unit)? = null

  fun emit(type: String, extras: Map<String, Any> = emptyMap()) {
    try {
      sink?.invoke(type, extras)
    } catch (e: Exception) {
      // JS not ready: ignore.
    }
  }
}

enum class SosState(val js: String) {
  IDLE("idle"),
  COUNTDOWN("countdown"),
  ACTIVE("active"),
}
