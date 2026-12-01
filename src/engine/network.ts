import { Scheduler } from './scheduler';
import { Link } from './device';
import type { Device, DeviceKind, NetInterface } from './device';
import type { EthernetFrame } from './types';
import type { TraceEvent } from './trace';
import { SwitchDevice } from './switch';
import { IpDevice } from './ipdevice';

export interface WireTransfer {
  id: number;
  linkId: string;
  fromDeviceId: string;
  toDeviceId: string;
  kind: 'arp' | 'icmp' | 'tcp' | 'udp' | 'stp';
  start: number;
  end: number;
}

const NAME_PREFIX: Record<DeviceKind, string> = {
  host: 'pc',
  switch: 'sw',
  router: 'r',
  firewall: 'fw',
  server: 'srv',
  ap: 'ap',
};

export class Network {
  scheduler = new Scheduler();
  devices = new Map<string, Device>();
  links = new Map<string, Link>();
  traceLog: TraceEvent[] = [];
  maxTraceEvents = 500;
  onWireTransfer: ((t: WireTransfer) => void) | null = null;
  onTrace: ((ev: TraceEvent) => void) | null = null;
  onFwDrop: ((deviceId: string) => void) | null = null;

  private macCounter = 0;
  private wireCounter = 0;
  private idCounter = 0;
  private traceCounter = 0;

  constructor() {
    this.scheduler.onLimitReached = (reason) => {
      this.emitTrace({
        deviceId: 'sim',
        deviceName: 'sim',
        protocol: 'sim',
        action: 'sim-limit',
        reason,
      });
    };
  }

  get now(): number {
    return this.scheduler.now;
  }

  nextMac(): string {
    const n = ++this.macCounter;
    const b1 = ((n >> 8) & 0xff).toString(16).padStart(2, '0');
    const b0 = (n & 0xff).toString(16).padStart(2, '0');
    return `02:00:00:00:${b1}:${b0}`;
  }

  allocId(prefix: string): string {
    let id: string;
    do {
      id = `${prefix}${++this.idCounter}`;
    } while (this.devices.has(id) || this.links.has(id));
    return id;
  }

  allocName(kind: DeviceKind): string {
    const used = new Set([...this.devices.values()].map((d) => d.name));
    let n = 0;
    let name: string;
    do {
      name = `${NAME_PREFIX[kind]}${++n}`;
    } while (used.has(name));
    return name;
  }

  register(device: Device): void {
    this.devices.set(device.id, device);
  }

  removeDevice(id: string): string[] {
    const d = this.devices.get(id);
    if (!d) return [];
    const removedLinks: string[] = [];
    for (const iface of d.interfaces) {
      if (iface.link) {
        removedLinks.push(iface.link.id);
        this.disconnect(iface.link.id);
      }
    }
    this.devices.delete(id);
    return removedLinks;
  }

  private hasSwitchPath(start: SwitchDevice, target: SwitchDevice, skipLink?: Link): boolean {
    const visited = new Set<string>([start.id]);
    const queue: SwitchDevice[] = [start];
    while (queue.length) {
      const cur = queue.shift()!;
      if (cur === target) return true;
      for (const iface of cur.interfaces) {
        if (!iface.link || iface.link === skipLink) continue;
        const peerDev = iface.link.other(iface).device;
        if (peerDev instanceof SwitchDevice && !visited.has(peerDev.id)) {
          visited.add(peerDev.id);
          queue.push(peerDev);
        }
      }
    }
    return false;
  }

  private switchComponent(start: SwitchDevice): SwitchDevice[] {
    const visited = new Set<string>([start.id]);
    const list: SwitchDevice[] = [start];
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      for (const iface of cur.interfaces) {
        if (!iface.link) continue;
        const peerDev = iface.link.other(iface).device;
        if (peerDev instanceof SwitchDevice && !visited.has(peerDev.id)) {
          visited.add(peerDev.id);
          list.push(peerDev);
        }
      }
    }
    return list;
  }

  isSwitchInCycle(sw: SwitchDevice): boolean {
    for (const iface of sw.interfaces) {
      if (!iface.link) continue;
      const peerDev = iface.link.other(iface).device;
      if (peerDev instanceof SwitchDevice && this.hasSwitchPath(sw, peerDev, iface.link)) {
        return true;
      }
    }
    return false;
  }

  connect(
    aId: string,
    bId: string,
    opts: { id?: string; aIface?: string; bIface?: string } = {},
  ): Link {
    const a = this.devices.get(aId);
    const b = this.devices.get(bId);
    if (!a || !b) throw new Error('unknown device');
    if (aId === bId) throw new Error('cannot connect a device to itself');
    if (a instanceof SwitchDevice && b instanceof SwitchDevice && this.hasSwitchPath(a, b)) {
      const comp = this.switchComponent(a);
      if (comp.some((sw) => !sw.stpEnabled)) {
        throw new Error('L2 loop rejected: enable STP on all switches before creating a switch cycle');
      }
    }
    const ia = opts.aIface ? a.getInterface(opts.aIface) : a.freeInterface();
    const ib = opts.bIface ? b.getInterface(opts.bIface) : b.freeInterface();
    if (!ia) throw new Error(`${a.name}: no free interface`);
    if (!ib) throw new Error(`${b.name}: no free interface`);
    if (ia.link || ib.link) throw new Error('interface already connected');
    const link = new Link(this, opts.id ?? this.allocId('link-'), ia, ib);
    this.links.set(link.id, link);
    this.notifyTopologyChange();
    return link;
  }

  disconnect(linkId: string): void {
    const l = this.links.get(linkId);
    if (!l) return;
    l.detach();
    this.links.delete(linkId);
    this.notifyTopologyChange();
  }

  notifyTopologyChange(): void {
    for (const dev of this.devices.values()) {
      if (dev instanceof SwitchDevice && dev.stpEnabled) {
        dev.onTopologyChange();
      }
    }
  }

  interfaceOwner(iface: NetInterface): Device {
    return iface.device;
  }

  emitTrace(ev: Omit<TraceEvent, 'id' | 't'>): TraceEvent {
    const full: TraceEvent = {
      id: ++this.traceCounter,
      t: this.scheduler.now,
      ...ev,
    };
    this.traceLog.push(full);
    if (this.traceLog.length > this.maxTraceEvents) {
      this.traceLog.shift();
    }
    this.onTrace?.(full);
    return full;
  }

  clearTrace(): void {
    this.traceLog = [];
  }

  resetDynamicState(): void {
    this.scheduler.clear();
    this.traceLog = [];
    for (const dev of this.devices.values()) {
      if (dev instanceof SwitchDevice) dev.clearDynamicState();
      if (dev instanceof IpDevice) dev.clearDynamicState();
    }
  }

  emitWire(link: Link, from: Device, to: Device, frame: EthernetFrame): void {
    if (!this.onWireTransfer) return;
    this.onWireTransfer({
      id: ++this.wireCounter,
      linkId: link.id,
      fromDeviceId: from.id,
      toDeviceId: to.id,
      kind:
        frame.payload.kind === 'arp'
          ? 'arp'
          : frame.payload.kind === 'bpdu'
            ? 'stp'
            : frame.payload.l4.kind,
      start: this.scheduler.now,
      end: this.scheduler.now + link.latency,
    });
  }
}
