import type { WireTransfer } from '../engine';

type QueuedHop = WireTransfer & { protectedHop: boolean };
const BACKGROUND_LIMIT = 24;
const PROBE_LIMIT = 128;

export class WirePlaybackQueue {
  private hops: QueuedHop[] = [];
  get length() { return this.hops.length; }

  enqueue(t: WireTransfer, probing: boolean) {
    // Keep echo and address-resolution evidence during a manual probe, including
    // the first synchronous send. Background traffic cannot evict these hops.
    const protectedHop = probing && (t.kind === 'icmp' || t.kind === 'arp' || t.kind === 'ndp');
    if (this.length >= (protectedHop ? PROBE_LIMIT : BACKGROUND_LIMIT)) {
      let index = this.hops.findIndex(h => !h.protectedHop && (h.kind === 'stp' || h.kind === 'udp'));
      if (index < 0) index = this.hops.findIndex(h => !h.protectedHop);
      if (index >= 0) this.hops.splice(index, 1);
      else return;
    }
    this.hops.push({ ...t, protectedHop });
  }

  nextBatch(): WireTransfer[] {
    const first = this.hops.shift();
    if (!first) return [];
    const batch = [first];
    while (batch.length < 6 && this.hops[0]?.start === first.start &&
      this.hops[0].fromDeviceId === first.fromDeviceId &&
      !batch.some(h => h.linkId === this.hops[0].linkId)) {
      batch.push(this.hops.shift()!);
    }
    return batch;
  }
}
