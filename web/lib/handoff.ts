// Client only. Short-lived hand-over of her own words between pages (e.g. across login).
// sessionStorage only (gone when the tab closes, cleared by Quick Exit), read once, and
// ignored after 30 minutes so an abandoned hand-over does not linger.
const TTL_MS = 30 * 60_000;

export function writeHandoff(key: string, text: string) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ text: text.slice(0, 5000), at: Date.now() }));
  } catch {
    // storage blocked: the next page starts empty
  }
}

export function takeHandoff(key: string): string | null {
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as { text?: unknown; at?: unknown };
    if (typeof v.text !== 'string' || typeof v.at !== 'number' || Date.now() - v.at > TTL_MS) return null;
    return v.text;
  } catch {
    return null;
  }
}
