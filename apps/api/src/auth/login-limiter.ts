const WINDOW_MS = 15 * 60_000;

/** Per-account (5 failures) and per-IP (20 failures) sliding window, 15 minutes (DEC-005). In-memory: single instance (DEC-016). */
export class LoginLimiter {
  private byEmail = new Map<string, number[]>();
  private byIp = new Map<string, number[]>();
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
    const now = this.clock().getTime();
    this.byEmail.set(email, [...this.recent(this.byEmail, email), now]);
    this.byIp.set(ip, [...this.recent(this.byIp, ip), now]);
  }
}
