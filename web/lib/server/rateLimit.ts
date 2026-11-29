import { ApiError } from './http';

/**
 * Fixed-window rate limit kept in memory. Good enough for one server; on Vercel each
 * instance counts separately, so limits are per instance (move to Postgres/Redis later).
 */
const windows = new Map<string, { start: number; count: number }>();

export function hit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    windows.set(key, { start: now, count: 1 });
    return { ok: true, retryAfterSeconds: 0 };
  }
  w.count += 1;
  if (w.count > limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((w.start + windowMs - now) / 1000) };
  }
  return { ok: true, retryAfterSeconds: 0 };
}

/** Throws 429 when any of the given limits is exceeded. */
export function limit(rules: Array<{ key: string; limit: number; windowMs: number }>, now = Date.now()) {
  for (const r of rules) {
    const res = hit(r.key, r.limit, r.windowMs, now);
    if (!res.ok) throw new ApiError('rate_limited', res.retryAfterSeconds);
  }
}

export function resetRateLimits() {
  windows.clear();
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
