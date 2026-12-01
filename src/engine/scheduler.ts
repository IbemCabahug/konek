// Discrete-event scheduler over a virtual clock (milliseconds). The UI
// advances the clock in real time; tests advance it deterministically.
export interface ScheduledEvent {
  t: number;
  seq: number;
  fn: () => void;
}

export class Scheduler {
  now = 0;
  maxEventsPerAdvance = 10_000;
  maxQueueSize = 5_000;
  onLimitReached: ((reason: string) => void) | null = null;
  private seq = 0;
  private queue: ScheduledEvent[] = [];

  schedule(delay: number, fn: () => void): ScheduledEvent {
    if (this.queue.length >= this.maxQueueSize) {
      this.onLimitReached?.(`scheduler queue limit reached (${this.maxQueueSize})`);
      return { t: this.now, seq: -1, fn: () => {} };
    }
    const ev: ScheduledEvent = { t: this.now + Math.max(0, delay), seq: this.seq++, fn };
    let lo = 0;
    let hi = this.queue.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const e = this.queue[mid];
      if (e.t < ev.t || (e.t === ev.t && e.seq < ev.seq)) lo = mid + 1;
      else hi = mid;
    }
    this.queue.splice(lo, 0, ev);
    return ev;
  }

  cancel(ev: ScheduledEvent): void {
    const i = this.queue.indexOf(ev);
    if (i >= 0) this.queue.splice(i, 1);
  }

  advanceTo(t: number): void {
    let executed = 0;
    while (this.queue.length && this.queue[0].t <= t) {
      if (executed >= this.maxEventsPerAdvance) {
        this.onLimitReached?.(`event step limit reached (${this.maxEventsPerAdvance})`);
        return;
      }
      const ev = this.queue.shift()!;
      this.now = ev.t;
      executed++;
      ev.fn();
    }
    if (t > this.now) this.now = t;
  }

  stepNext(): boolean {
    if (!this.queue.length) return false;
    const nextT = this.queue[0].t;
    this.advanceTo(nextT);
    return true;
  }

  clear(): void {
    this.queue = [];
  }

  get pending(): number {
    return this.queue.length;
  }
}
