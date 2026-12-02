const WINDOW_MS = 15 * 60_000;
/** Upper bound on tracked keys per map; the oldest key is evicted first, so memory stays bounded whatever the client sends. */
const MAX_KEYS = 10_000;

/** Per-account (5 failures) and per-IP (20 failures) sliding window, 15 minutes (DEC-005). In-memory: single instance (DEC-016). */
export class LoginLimiter {
  private byEmail = new Map<string, number[]>();
  private byIp = new Map<string, number[]>();
  private lastSweep = 0;
  constructor(private clock: () => Date) {}

  private recent(map: Map<string, number[]>, key: string): number[] {
    const since = this.clock().getTime() - WINDOW_MS;
    const list = (map.get(key) ?? []).filter((t) => t > since);
    if (list.length) map.set(key, list);
    else map.delete(key);
    return list;
  }
  isBlocked(email: string, ip: string): boolean {
    return this.recent(this.byEmail, email).length >= 5 || this.recent(this.byIp, ip).length >= 20;
  }
  recordFailure(email: string, ip: string): void {
    this.reserve(email, ip);
  }
  /**
   * Counts an attempt synchronously, before any await, so concurrent attempts cannot all pass isBlocked.
   * The returned function takes the attempt back (a successful sign-in is not a failure).
   */
  reserve(email: string, ip: string): () => void {
    const now = this.clock().getTime();
    this.sweep(now);
    this.track(this.byEmail, email, now);
    this.track(this.byIp, ip, now);
    return () => {
      this.drop(this.byEmail, email, now);
      this.drop(this.byIp, ip, now);
    };
  }
  private track(map: Map<string, number[]>, key: string, now: number): void {
    const list = [...this.recent(map, key), now];
    map.delete(key); // re-insert so Map order stays oldest-activity first
    map.set(key, list);
    while (map.size > MAX_KEYS) map.delete(map.keys().next().value!);
  }
  /** Once per window, drops every key whose attempts have all expired, so keys that are never retried do not accumulate. */
  private sweep(now: number): void {
    if (now - this.lastSweep < WINDOW_MS) return;
    this.lastSweep = now;
    for (const map of [this.byEmail, this.byIp]) {
      for (const [key, list] of map) if (!list.some((t) => t > now - WINDOW_MS)) map.delete(key);
    }
  }
  /** Number of tracked keys (for tests). */
  get size(): number {
    return this.byEmail.size + this.byIp.size;
  }
  private drop(map: Map<string, number[]>, key: string, at: number): void {
    const list = map.get(key);
    if (!list) return;
    const i = list.indexOf(at);
    if (i < 0) return;
    const next = [...list.slice(0, i), ...list.slice(i + 1)];
    if (next.length) map.set(key, next);
    else map.delete(key);
  }
}
