package org.safeher.app.voice

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * MFCC features for code-word matching (16 kHz mono float samples in [-1, 1]).
 * 25 ms frames, 10 ms hop, Hamming window, 512-point FFT, 26 mel filters,
 * cepstral coefficients 1–12, then per-utterance mean/variance normalisation so
 * loudness and microphone differences matter less.
 */
object Mfcc {
  const val SAMPLE_RATE = 16_000
  private const val FRAME = 400
  private const val HOP = 160
  private const val NFFT = 512
  private const val NMEL = 26
  private const val NCEP = 12
  private const val PRE_EMPHASIS = 0.97f

  private val window = FloatArray(FRAME) { i -> (0.54 - 0.46 * cos(2 * PI * i / (FRAME - 1))).toFloat() }
  private val melBank: Array<FloatArray> = buildMelBank()
  private val dct: Array<FloatArray> =
      Array(NCEP) { k -> FloatArray(NMEL) { n -> cos(PI * (k + 1) * (n + 0.5) / NMEL).toFloat() } }

  /** Returns one feature vector (size 12) per 10 ms frame. Empty if the clip is too short. */
  fun compute(samples: FloatArray): Array<FloatArray> {
    if (samples.size < FRAME) return emptyArray()
    val emphasized = FloatArray(samples.size)
    emphasized[0] = samples[0]
    for (i in 1 until samples.size) emphasized[i] = samples[i] - PRE_EMPHASIS * samples[i - 1]

    val frames = 1 + (samples.size - FRAME) / HOP
    val out = Array(frames) { FloatArray(NCEP) }
    val re = FloatArray(NFFT)
    val im = FloatArray(NFFT)
    val mel = FloatArray(NMEL)
    for (f in 0 until frames) {
      re.fill(0f)
      im.fill(0f)
      val start = f * HOP
      for (i in 0 until FRAME) re[i] = emphasized[start + i] * window[i]
      fft(re, im)
      for (m in 0 until NMEL) {
        var e = 0f
        val filter = melBank[m]
        for (b in filter.indices) {
          if (filter[b] != 0f) e += filter[b] * (re[b] * re[b] + im[b] * im[b])
        }
        mel[m] = ln(max(e, 1e-10f))
      }
      for (k in 0 until NCEP) {
        var c = 0f
        for (n in 0 until NMEL) c += dct[k][n] * mel[n]
        out[f][k] = c
      }
    }
    normalize(out)
    return out
  }

  private fun normalize(feats: Array<FloatArray>) {
    if (feats.isEmpty()) return
    for (k in 0 until NCEP) {
      var mean = 0f
      for (f in feats) mean += f[k]
      mean /= feats.size
      var v = 0f
      for (f in feats) v += (f[k] - mean).pow(2)
      val std = sqrt(v / feats.size).coerceAtLeast(1e-5f)
      for (f in feats) f[k] = (f[k] - mean) / std
    }
  }

  private fun hzToMel(hz: Double) = 2595.0 * log10(1 + hz / 700.0)

  private fun melToHz(mel: Double) = 700.0 * (10.0.pow(mel / 2595.0) - 1)

  private fun buildMelBank(): Array<FloatArray> {
    val bins = NFFT / 2 + 1
    val low = hzToMel(20.0)
    val high = hzToMel(7600.0)
    val points = DoubleArray(NMEL + 2) { melToHz(low + (high - low) * it / (NMEL + 1)) }
    val bin = IntArray(NMEL + 2) { ((NFFT + 1) * points[it] / SAMPLE_RATE).toInt().coerceIn(0, bins - 1) }
    return Array(NMEL) { m ->
      FloatArray(bins).also { filter ->
        val (l, c, r) = Triple(bin[m], bin[m + 1], bin[m + 2])
        for (k in l until c) if (c > l) filter[k] = (k - l).toFloat() / (c - l)
        for (k in c until r) if (r > c) filter[k] = (r - k).toFloat() / (r - c)
      }
    }
  }

  /** In-place iterative radix-2 FFT (size must be a power of two). */
  private fun fft(re: FloatArray, im: FloatArray) {
    val n = re.size
    var j = 0
    for (i in 1 until n) {
      var bit = n shr 1
      while (j and bit != 0) {
        j = j xor bit
        bit = bit shr 1
      }
      j = j xor bit
      if (i < j) {
        re[i] = re[j].also { re[j] = re[i] }
        im[i] = im[j].also { im[j] = im[i] }
      }
    }
    var len = 2
    while (len <= n) {
      val ang = -2 * PI / len
      val wr = cos(ang).toFloat()
      val wi = sin(ang).toFloat()
      var i = 0
      while (i < n) {
        var cr = 1f
        var ci = 0f
        for (k in 0 until len / 2) {
          val ur = re[i + k]
          val ui = im[i + k]
          val vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
          val vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
          re[i + k] = ur + vr
          im[i + k] = ui + vi
          re[i + k + len / 2] = ur - vr
          im[i + k + len / 2] = ui - vi
          val nr = cr * wr - ci * wi
          ci = cr * wi + ci * wr
          cr = nr
        }
        i += len
      }
      len = len shl 1
    }
  }
}

/** Dynamic time warping between two MFCC sequences, normalised by path length. */
object Dtw {
  fun distance(a: Array<FloatArray>, b: Array<FloatArray>): Float {
    if (a.isEmpty() || b.isEmpty()) return Float.MAX_VALUE
    val n = a.size
    val m = b.size
    // Sakoe–Chiba band: the same word should not be stretched more than ~2x.
    val band = max(kotlin.math.abs(n - m), max(n, m) / 2)
    val inf = Float.MAX_VALUE / 4
    var prev = FloatArray(m + 1) { inf }
    var cur = FloatArray(m + 1) { inf }
    prev[0] = 0f
    for (i in 1..n) {
      cur.fill(inf)
      val lo = max(1, i - band)
      val hi = kotlin.math.min(m, i + band)
      for (j in lo..hi) {
        val d = euclid(a[i - 1], b[j - 1])
        cur[j] = d + minOf(prev[j], cur[j - 1], prev[j - 1])
      }
      val t = prev
      prev = cur
      cur = t
    }
    return prev[m] / (n + m)
  }

  private fun euclid(x: FloatArray, y: FloatArray): Float {
    var s = 0f
    for (k in x.indices) {
      val d = x[k] - y[k]
      s += d * d
    }
    return sqrt(s)
  }
}
