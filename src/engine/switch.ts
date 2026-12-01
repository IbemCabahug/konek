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

export interface SwitchPortConfig {
  mode: 'access' | 'trunk';
  accessVlan: number;
  nativeVlan: number;
  allowedVlans: number[] | 'all';
}

export function isValidVlanId(vlanId: number): boolean {
  return Number.isInteger(vlanId) && vlanId >= 1 && vlanId <= 4094;
}

// L2 learning switch with IEEE 802.1Q access/trunk VLANs and MAC table aging.
export class SwitchDevice extends Device {
  readonly kind: 'switch' | 'ap';
  macAgingMs = 300_000;
  // MAC table keys are "vlan|mac" so identical MACs stay separated per VLAN.
  macTable = new Map<string, { iface: NetInterface; learnedAt: number }>();
  vlans = new Map<string, number>();
  portConfigs = new Map<string, SwitchPortConfig>();
  createdVlans = new Set<number>([1]);

  constructor(network: Network, id: string, name: string, kind: 'switch' | 'ap' = 'switch', ports = 8) {
    super(network, id, name);
    this.kind = kind;
    this.addInterfaces('p', ports, 1);
  }

  vlanOf(portName: string): number {
    return this.getPortConfig(portName).accessVlan;
  }

  getPortConfig(portName: string): SwitchPortConfig {
    const existing = this.portConfigs.get(portName);
    if (existing) {
      // Keep backward compat if external code mutated switch.vlans directly
      const legacy = this.vlans.get(portName);
      if (existing.mode === 'access' && legacy !== undefined && legacy !== existing.accessVlan) {
        existing.accessVlan = legacy;
      }
      return existing;
    }
    const accessVlan = this.vlans.get(portName) ?? 1;
    const cfg: SwitchPortConfig = {
      mode: 'access',
      accessVlan,
      nativeVlan: 1,
      allowedVlans: 'all',
    };
    this.portConfigs.set(portName, cfg);
    return cfg;
  }

  createVlan(vlanId: number): string | null {
    if (!isValidVlanId(vlanId)) {
      return `Invalid VLAN ID ${vlanId} (expected 1..4094)`;
    }
    this.createdVlans.add(vlanId);
    return null;
  }

  setPortMode(portName: string, mode: 'access' | 'trunk'): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    const cfg = this.getPortConfig(portName);
    cfg.mode = mode;
    if (mode === 'access') {
      this.vlans.set(portName, cfg.accessVlan);
    } else {
      this.vlans.delete(portName);
    }
    return null;
  }

  setAccessVlan(portName: string, vlanId: number): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    if (!isValidVlanId(vlanId)) return `Invalid VLAN ID ${vlanId} (expected 1..4094)`;
    const cfg = this.getPortConfig(portName);
    cfg.accessVlan = vlanId;
    this.createdVlans.add(vlanId);
    if (cfg.mode === 'access') {
      this.vlans.set(portName, vlanId);
    }
    return null;
  }

  setTrunkNativeVlan(portName: string, vlanId: number): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    if (!isValidVlanId(vlanId)) return `Invalid native VLAN ID ${vlanId} (expected 1..4094)`;
    const cfg = this.getPortConfig(portName);
    cfg.nativeVlan = vlanId;
    this.createdVlans.add(vlanId);
    return null;
  }

  setTrunkAllowedVlans(portName: string, allowed: number[] | 'all'): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    if (allowed !== 'all') {
      const unique: number[] = [];
      for (const v of allowed) {
        if (!isValidVlanId(v)) return `Invalid VLAN ID ${v} (expected 1..4094)`;
        if (!unique.includes(v)) unique.push(v);
        this.createdVlans.add(v);
      }
      unique.sort((a, b) => a - b);
      this.getPortConfig(portName).allowedVlans = unique;
      return null;
    }
    this.getPortConfig(portName).allowedVlans = 'all';
    return null;
  }

  isVlanAllowed(portName: string, vlanId: number): boolean {
    const cfg = this.getPortConfig(portName);
    if (cfg.mode === 'access') return cfg.accessVlan === vlanId;
    if (cfg.allowedVlans === 'all') return true;
    return cfg.allowedVlans.includes(vlanId);
  }

  getVlanSummary(): { vlan: number; ports: string[] }[] {
    const map = new Map<number, string[]>();
    for (const v of this.createdVlans) map.set(v, []);
    for (const iface of this.interfaces) {
      const cfg = this.getPortConfig(iface.name);
      if (cfg.mode === 'access') {
        if (!map.has(cfg.accessVlan)) map.set(cfg.accessVlan, []);
        map.get(cfg.accessVlan)!.push(iface.name);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([vlan, ports]) => ({ vlan, ports }));
  }

  getTrunkPorts(): { port: string; nativeVlan: number; allowedVlans: number[] | 'all' }[] {
    const list: { port: string; nativeVlan: number; allowedVlans: number[] | 'all' }[] = [];
    for (const iface of this.interfaces) {
      const cfg = this.getPortConfig(iface.name);
      if (cfg.mode === 'trunk') {
        list.push({
          port: iface.name,
          nativeVlan: cfg.nativeVlan,
          allowedVlans: cfg.allowedVlans === 'all' ? 'all' : [...cfg.allowedVlans],
        });
      }
    }
    return list;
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
    const cfg = this.getPortConfig(iface.name);

    let vlan: number;
    if (cfg.mode === 'access') {
      if (frame.vlanTag !== undefined && frame.vlanTag !== cfg.accessVlan) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'ethernet',
          action: 'drop',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          vlan: frame.vlanTag,
          reason: `tagged frame VLAN ${frame.vlanTag} dropped on access port (VLAN ${cfg.accessVlan})`,
        });
        return;
      }
      vlan = cfg.accessVlan;
    } else {
      vlan = frame.vlanTag ?? cfg.nativeVlan;
      if (!this.isVlanAllowed(iface.name, vlan)) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'ethernet',
          action: 'drop',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          vlan,
          reason: `VLAN ${vlan} not in trunk allowed list on ${iface.name}`,
        });
        return;
      }
    }

    const now = this.network.now;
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
      vlan,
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
    if (freshOut && freshOut.iface.operationalUp && this.isVlanAllowed(freshOut.iface.name, vlan)) {
      if (freshOut.iface !== iface) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: freshOut.iface.name,
          protocol: 'ethernet',
          action: 'forward',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          vlan,
          reason: `known unicast (VLAN ${vlan}) forwarded to ${freshOut.iface.name}`,
        });
        this.sendOnPort(freshOut.iface, vlan, frame);
      }
      return;
    }
    if (freshOut && !this.isVlanAllowed(freshOut.iface.name, vlan)) {
      this.macTable.delete(dstKey);
    }
    this.flood(vlan, iface, frame, 'unknown unicast');
  }

  private sendOnPort(outIface: NetInterface, vlan: number, frame: EthernetFrame): void {
    const outCfg = this.getPortConfig(outIface.name);
    if (outCfg.mode === 'access') {
      outIface.send({
        srcMac: frame.srcMac,
        dstMac: frame.dstMac,
        payload: frame.payload,
      });
      return;
    }
    const outFrame: EthernetFrame =
      vlan === outCfg.nativeVlan
        ? { srcMac: frame.srcMac, dstMac: frame.dstMac, payload: frame.payload }
        : { srcMac: frame.srcMac, dstMac: frame.dstMac, vlanTag: vlan, payload: frame.payload };
    outIface.send(outFrame);
  }

  private flood(vlan: number, except: NetInterface, frame: EthernetFrame, reason: string): void {
    const targets: string[] = [];
    for (const p of this.interfaces) {
      if (p !== except && p.operationalUp && this.isVlanAllowed(p.name, vlan)) {
        targets.push(p.name);
        this.sendOnPort(p, vlan, frame);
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
      vlan,
      reason: `${reason} (VLAN ${vlan}) flooded to [${targets.join(', ')}]`,
    });
  }
}

export class ApDevice extends SwitchDevice {
  ssid = 'konek-wifi';

  constructor(network: Network, id: string, name: string, ports = 8) {
    super(network, id, name, 'ap', ports);
  }
}
