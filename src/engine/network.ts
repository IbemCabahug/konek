import { Scheduler } from './scheduler';
import { Link } from './device';
import type { Device, DeviceKind, NetInterface } from './device';
import type { EthernetFrame } from './types';
import type { TraceEvent } from './trace';
import { ApDevice, SwitchDevice } from './switch';
import { IpDevice } from './ipdevice';
import { runDhcpRenew } from './dhcp';

export interface WireTransfer {
  id: number;
  linkId: string;
  fromDeviceId: string;
  toDeviceId: string;
  kind: 'arp' | 'icmp' | 'tcp' | 'udp' | 'stp' | 'ndp' | 'ospf';
  start: number;
  end: number;
}

const NAME_PREFIX: Record<DeviceKind, string> = {
  host: 'pc',
  switch: 'sw',
  l3switch: 'l3sw',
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
    if (d instanceof SwitchDevice && d.stpEnabled) d.enableStp(false);
    if (d instanceof IpDevice) {
      if (d.ripEnabled) d.enableRip(false);
      if (d.ospfEnabled) d.enableOspf(false);
      d.dhcpRequest?.cancel();
    }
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

  connectionError(a: NetInterface, b: NetInterface): string | null {
    if (this.devices.get(a.device.id) !== a.device || this.devices.get(b.device.id) !== b.device ||
      a.device.getInterface(a.name) !== a || b.device.getInterface(b.name) !== b) {
      return 'Both ports must belong to devices on this canvas.';
    }
    if (a.device === b.device) return 'Pick ports on two different devices.';
    if (a.parent || b.parent) return 'Connect the cable to the physical port shared by the subinterface.';
    if (a.link || b.link) return 'A selected port already has a connection. Disconnect it first.';
    if (a.medium !== b.medium) return 'Ethernet cables join Ethernet ports. For Wi-Fi, choose two wireless interfaces.';
    if (a.medium === 'wifi' &&
      (a.device instanceof ApDevice ? b.device.kind !== 'host' : b.device instanceof ApDevice ? a.device.kind !== 'host' : true)) {
      return 'A Wi-Fi connection needs one PC and one access point.';
    }
    if (a.device instanceof SwitchDevice && b.device instanceof SwitchDevice && this.hasSwitchPath(a.device, b.device) &&
      this.switchComponent(a.device).some((sw) => !sw.stpEnabled)) {
      return 'L2 loop rejected: enable Spanning Tree (STP) on all connected switches before adding this redundant link.';
    }
    return null;
  }

  connect(
    aId: string,
    bId: string,
    opts: { id?: string; aIface?: string; bIface?: string } = {},
  ): Link {
    const a = this.devices.get(aId);
    const b = this.devices.get(bId);
    if (!a || !b) throw new Error('unknown device');
    const preferWifi =
      !opts.aIface &&
      !opts.bIface &&
      ((a instanceof ApDevice && b.interfaces.some((i) => i.medium === 'wifi' && !i.link)) ||
        (b instanceof ApDevice && a.interfaces.some((i) => i.medium === 'wifi' && !i.link)));
    const ia = opts.aIface
      ? a.getInterface(opts.aIface)
      : a.freeInterface(preferWifi ? 'wifi' : 'ethernet');
    const ib = opts.bIface
      ? b.getInterface(opts.bIface)
      : b.freeInterface(preferWifi ? 'wifi' : 'ethernet');
    if (!ia) throw new Error(`${a.name}: no free interface`);
    if (!ib) throw new Error(`${b.name}: no free interface`);
    const error = this.connectionError(ia, ib);
    if (error) throw new Error(error);
    if (opts.id && (this.links.has(opts.id) || this.devices.has(opts.id))) {
      throw new Error(`Link ID "${opts.id}" is already in use.`);
    }
    const link = new Link(this, opts.id ?? this.allocId('link-'), ia, ib, 80, ia.medium);
    if (link.medium === 'wifi') {
      const ap = a instanceof ApDevice ? a : b instanceof ApDevice ? b : null;
      const peer = ap === a ? b : a;
      link.associationCheck = ap
        ? () => ap.checkWifiAssociation(peer)
        : () => ({ ok: false, reason: 'Wi-Fi link requires an Access Point' });
      const status = link.associationStatus;
      this.emitTrace({
        deviceId: peer.id,
        deviceName: peer.name,
        iface: (peer === a ? ia : ib).name,
        protocol: 'wifi',
        action: status.ok ? 'associate' : 'auth-fail',
        medium: 'wifi',
        ssid: ap?.ssid,
        reason: status.reason,
      });
    }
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
      if (dev instanceof IpDevice && (dev.ripEnabled || dev.ospfEnabled)) {
        dev.onTopologyChange();
      }
    }
  }

  interfaceOwner(iface: NetInterface): Device {
    return iface.device;
  }

  emitTrace(ev: Omit<TraceEvent, 'id' | 't'>): TraceEvent {
    let medium = ev.medium;
    let ssid = ev.ssid;
    if (ev.iface && (!medium || !ssid)) {
      const dev = this.devices.get(ev.deviceId);
      const iface = dev?.getInterface(ev.iface);
      if (iface) {
        if (!medium) medium = iface.medium;
        if (!ssid && iface.medium === 'wifi') {
          if (dev instanceof ApDevice) ssid = dev.ssid;
          else if (iface.link?.other(iface).device instanceof ApDevice) {
            ssid = (iface.link.other(iface).device as ApDevice).ssid;
          }
        }
      }
    }
    const full: TraceEvent = {
      id: ++this.traceCounter,
      t: this.scheduler.now,
      ...ev,
      ...(medium ? { medium } : {}),
      ...(ssid ? { ssid } : {}),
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
    this.reacquireDhcp();
  }

  reacquireDhcp(): void {
    const clients = [...this.devices.values()].filter(
      (device): device is IpDevice => device instanceof IpDevice && device.dhcpClientPort !== null,
    );
    if (!clients.length) return;
    const delay = [...this.devices.values()].some((d) => d instanceof SwitchDevice && d.stpEnabled) ? 4000 : 0;
    this.scheduler.schedule(delay, () => {
      for (const device of clients) {
        if (this.devices.get(device.id) === device && device.dhcpClientPort && !device.dhcpBinding && !device.dhcpRequest) {
          runDhcpRenew(device, () => {}, () => {});
        }
      }
    });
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
            : frame.payload.kind === 'ipv6'
              ? frame.payload.icmpv6.type === 'ndp-ns' || frame.payload.icmpv6.type === 'ndp-na'
                ? 'ndp'
                : 'icmp'
              : 'ospf' in frame.payload
                ? 'ospf'
                : frame.payload.l4.kind,
      start: this.scheduler.now,
      end: this.scheduler.now + link.latency,
    });
  }
}
