import { Device, NetInterface } from './device';
import type { Network } from './network';
import type { EthernetFrame } from './types';
import { BROADCAST_MAC } from './ip';

export interface MacTableEntry {
  mac: string;
  vlan: number;
  iface: NetInterface;
  learnedAt: number;
}

// L2 learning switch with access-port VLANs and MAC table aging.
export class SwitchDevice extends Device {
  readonly kind: 'switch' | 'ap';
  macAgingMs = 300_000;
  // MAC table keys are "vlan|mac" so identical MACs stay separated per VLAN.
  macTable = new Map<string, { iface: NetInterface; learnedAt: number }>();
  vlans = new Map<string, number>();

  constructor(network: Network, id: string, name: string, kind: 'switch' | 'ap' = 'switch', ports = 8) {
    super(network, id, name);
    this.kind = kind;
    this.addInterfaces('p', ports, 1);
  }

  vlanOf(portName: string): number {
    return this.vlans.get(portName) ?? 1;
  }

  getMacEntries(): MacTableEntry[] {
    const now = this.network.now;
    const list: MacTableEntry[] = [];
    for (const [key, entry] of this.macTable.entries()) {
      if (now - entry.learnedAt >= this.macAgingMs) {
        this.macTable.delete(key);
        continue;
      }
      const sep = key.indexOf('|');
      const vlan = Number(key.slice(0, sep));
      const mac = key.slice(sep + 1);
      list.push({ mac, vlan, iface: entry.iface, learnedAt: entry.learnedAt });
    }
    return list;
  }

  receiveFrame(iface: NetInterface, frame: EthernetFrame): void {
    if (!iface.up) return;
    const now = this.network.now;
    const vlan = this.vlanOf(iface.name);
    const srcKey = `${vlan}|${frame.srcMac}`;
    this.macTable.set(srcKey, { iface, learnedAt: now });
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iface.name,
      protocol: 'ethernet',
      action: 'mac-learn',
      srcMac: frame.srcMac,
      dstMac: frame.dstMac,
      reason: `learned ${frame.srcMac} on ${iface.name} (VLAN ${vlan})`,
    });

    if (frame.dstMac === BROADCAST_MAC) {
      this.flood(vlan, iface, frame, 'broadcast frame');
      return;
    }

    const dstKey = `${vlan}|${frame.dstMac}`;
    const out = this.macTable.get(dstKey);
    if (out && now - out.learnedAt >= this.macAgingMs) {
      this.macTable.delete(dstKey);
    }
    const freshOut = this.macTable.get(dstKey);
    if (freshOut && this.vlanOf(freshOut.iface.name) === vlan && freshOut.iface.operationalUp) {
      if (freshOut.iface !== iface) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: freshOut.iface.name,
          protocol: 'ethernet',
          action: 'forward',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          reason: `known unicast forwarded to ${freshOut.iface.name}`,
        });
        freshOut.iface.send(frame);
      }
    } else {
      this.flood(vlan, iface, frame, 'unknown unicast');
    }
  }

  private flood(vlan: number, except: NetInterface, frame: EthernetFrame, reason: string): void {
    const targets: string[] = [];
    for (const p of this.interfaces) {
      if (p !== except && p.operationalUp && this.vlanOf(p.name) === vlan) {
        targets.push(p.name);
        p.send(frame);
      }
    }
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: except.name,
      protocol: 'ethernet',
      action: 'flood',
      srcMac: frame.srcMac,
      dstMac: frame.dstMac,
      reason: `${reason} flooded to [${targets.join(', ')}]`,
    });
  }
}

export class ApDevice extends SwitchDevice {
  ssid = 'konek-wifi';

  constructor(network: Network, id: string, name: string, ports = 8) {
    super(network, id, name, 'ap', ports);
  }
}
