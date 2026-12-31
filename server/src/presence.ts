/** The menu asks every few seconds; whoever stops asking is gone. */
const TTL_MS = 15_000;
const MAX = 5000;

/** Who has the menu open. Anonymous ids, in memory only. */
export class Presence {
  private readonly ids = new Map<string, number>();
  seen(id: unknown, now = Date.now()): void {
    if (typeof id !== 'string' || !/^[a-z0-9]{8,24}$/.test(id) || (!this.ids.has(id) && this.count(now) >= MAX)) return;
    this.ids.set(id, now + TTL_MS);
  }
  count(now = Date.now()): number { for (const [id, until] of this.ids) if (until <= now) this.ids.delete(id); return this.ids.size; }
}
