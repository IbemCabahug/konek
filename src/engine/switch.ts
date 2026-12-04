import { Device, NetInterface } from './device';
import type { Network } from './network';
import type { ScheduledEvent } from './scheduler';
import type { BpduPayload, EthernetFrame } from './types';
import { BROADCAST_MAC } from './ip';

export const STP_MULTICAST_MAC = '01:80:c2:00:00:00';
export const STP_PATH_COST = 19;
export const STP_HELLO_MS = 2000;
export const STP_MAX_AGE_MS = 6000;

export type StpPortRole = 'root' | 'designated' | 'alternate' | 'disabled';
export type StpPortState = 'forwarding' | 'blocking' | 'disabled';

export interface StpPortStatus {
  port: string;
  role: StpPortRole;
  state: StpPortState;
  cost: number;
}

export interface StpSummary {
  enabled: boolean;
  isRoot: boolean;
  bridgePriority: number;
  bridgeMac: string;
  rootPriority: number;
  rootMac: string;
  rootCost: number;
  rootPort: string | null;
  ports: StpPortStatus[];
}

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

export type PortSecurityViolation = 'restrict' | 'shutdown';

export interface PortSecurityState {
  enabled: boolean;
  maxMacs: number;
  violation: PortSecurityViolation;
  learnedMacs: string[];
  violationCount: number;
  errDisabled: boolean;
}

export function isValidVlanId(vlanId: number): boolean {
  return Number.isInteger(vlanId) && vlanId >= 1 && vlanId <= 4094;
}

export function isValidStpPriority(prio: number): boolean {
  return Number.isInteger(prio) && prio >= 0 && prio <= 61440 && prio % 4096 === 0;
}

function compareBridgeId(pA: number, mA: string, pB: number, mB: string): number {
  if (pA !== pB) return pA - pB;
  return mA < mB ? -1 : mA > mB ? 1 : 0;
}

function compareStpVector(
  a: [number, string, number, number, string, number, number?],
  b: [number, string, number, number, string, number, number?],
): number {
  const rootCmp = compareBridgeId(a[0], a[1], b[0], b[1]);
  if (rootCmp !== 0) return rootCmp;
  if (a[2] !== b[2]) return a[2] - b[2];
  const senderCmp = compareBridgeId(a[3], a[4], b[3], b[4]);
  if (senderCmp !== 0) return senderCmp;
  if (a[5] !== b[5]) return a[5] - b[5];
  return (a[6] ?? 0) - (b[6] ?? 0);
}

function portNumberOf(portName: string, fallbackIdx: number): number {
  const m = /(\d+)$/.exec(portName);
  return m ? Number(m[1]) : fallbackIdx + 1;
}

// L2 learning switch with IEEE 802.1Q access/trunk VLANs, single-tree STP, and MAC aging.
export class SwitchDevice extends Device {
  readonly kind: 'switch' | 'l3switch' | 'ap';
  macAgingMs = 300_000;
  // MAC table keys are "vlan|mac" so identical MACs stay separated per VLAN.
  macTable = new Map<string, { iface: NetInterface; learnedAt: number }>();
  vlans = new Map<string, number>();
  portConfigs = new Map<string, SwitchPortConfig>();
  portSecurity = new Map<string, PortSecurityState>();
  createdVlans = new Set<number>([1]);

  stpEnabled = false;
  stpPriority = 32768;
  stpRootPriority = 32768;
  stpRootMac = '';
  stpRootCost = 0;
  stpRootPort: string | null = null;
  private stpPorts = new Map<
    string,
    { role: StpPortRole; state: StpPortState; lastBpduAt: number; peerBpdu: BpduPayload | null }
  >();
  private helloTimer: ScheduledEvent | null = null;
  private burstTimer: ScheduledEvent | null = null;

  constructor(
    network: Network,
    id: string,
    name: string,
    kind: 'switch' | 'l3switch' | 'ap' = 'switch',
    ports = 8,
  ) {
    super(network, id, name);
    this.kind = kind;
    if (ports > 0) this.addInterfaces('p', ports, 1);
    this.stpRootMac = this.bridgeMac;
  }

  get bridgeMac(): string {
    return this.interfaces[0]?.mac ?? '02:00:00:00:00:00';
  }

  vlanOf(portName: string): number {
    return this.getPortConfig(portName).accessVlan;
  }

  getPortConfig(portName: string): SwitchPortConfig {
    const existing = this.portConfigs.get(portName);
    if (existing) {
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

  getPortSecurity(portName: string): PortSecurityState {
    const existing = this.portSecurity.get(portName);
    if (existing) return existing;
    const state: PortSecurityState = {
      enabled: false,
      maxMacs: 1,
      violation: 'shutdown',
      learnedMacs: [],
      violationCount: 0,
      errDisabled: false,
    };
    this.portSecurity.set(portName, state);
    return state;
  }

  override isInterfaceErrDisabled(name: string): boolean {
    return this.portSecurity.get(name)?.errDisabled === true;
  }

  enablePortSecurity(portName: string, enabled: boolean): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    const st = this.getPortSecurity(portName);
    st.enabled = enabled;
    if (!enabled) {
      st.learnedMacs = [];
      st.errDisabled = false;
    }
    return null;
  }

  setPortSecurityMax(portName: string, maxMacs: number): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    if (!Number.isInteger(maxMacs) || maxMacs < 1 || maxMacs > 16) {
      return `Invalid port-security maximum ${maxMacs} (expected integer 1..16)`;
    }
    const st = this.getPortSecurity(portName);
    st.maxMacs = maxMacs;
    if (st.learnedMacs.length > maxMacs) st.learnedMacs = st.learnedMacs.slice(0, maxMacs);
    return null;
  }

  setPortSecurityViolation(portName: string, mode: PortSecurityViolation): string | null {
    const iface = this.getInterface(portName);
    if (!iface) return `Invalid interface "${portName}"`;
    this.getPortSecurity(portName).violation = mode;
    return null;
  }

  clearPortSecurityError(portName: string): void {
    const st = this.portSecurity.get(portName);
    if (!st) return;
    st.errDisabled = false;
    st.learnedMacs = [];
  }

  getPortSecuritySummary(): {
    port: string;
    enabled: boolean;
    maxMacs: number;
    learnedCount: number;
    violation: PortSecurityViolation;
    violationCount: number;
    errDisabled: boolean;
  }[] {
    return this.interfaces
      .map((i) => {
        const st = this.portSecurity.get(i.name);
        if (!st || (!st.enabled && st.maxMacs === 1 && st.violation === 'shutdown' && !st.errDisabled)) {
          return null;
        }
        return {
          port: i.name,
          enabled: st.enabled,
          maxMacs: st.maxMacs,
          learnedCount: st.learnedMacs.length,
          violation: st.violation,
          violationCount: st.violationCount,
          errDisabled: st.errDisabled,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  enableStp(on: boolean): string | null {
    if (!on) {
      if (this.stpEnabled && this.network.isSwitchInCycle(this)) {
        return 'Cannot disable STP while switch is in an active L2 loop';
      }
      this.stpEnabled = false;
      this.cancelStpTimers();
      this.stpPorts.clear();
      this.stpRootPriority = this.stpPriority;
      this.stpRootMac = this.bridgeMac;
      this.stpRootCost = 0;
      this.stpRootPort = null;
      return null;
    }

    const wasEnabled = this.stpEnabled;
    this.stpEnabled = true;
    if (!wasEnabled || !this.helloTimer) {
      this.stpRootPriority = this.stpPriority;
      this.stpRootMac = this.bridgeMac;
      this.stpRootCost = 0;
      this.stpRootPort = null;
      this.recomputeStpRoles();
      this.scheduleHello();
      this.sendBpdus();
    }
    return null;
  }

  setStpPriority(prio: number): string | null {
    if (!isValidStpPriority(prio)) {
      return `Invalid STP priority ${prio} (must be multiple of 4096 in 0..61440)`;
    }
    this.stpPriority = prio;
    if (this.stpEnabled) {
      this.recomputeStpRoles();
      this.scheduleBurst();
    } else {
      this.stpRootPriority = prio;
    }
    return null;
  }

  getStpPort(portName: string): { role: StpPortRole; state: StpPortState } {
    const iface = this.getInterface(portName);
    if (!iface || !iface.operationalUp) {
      return { role: 'disabled', state: 'disabled' };
    }
    if (!this.stpEnabled) {
      return { role: 'designated', state: 'forwarding' };
    }
    const entry = this.stpPorts.get(portName);
    if (!entry) return { role: 'designated', state: 'forwarding' };
    return { role: entry.role, state: entry.state };
  }

  getStpSummary(): StpSummary {
    const isRoot =
      !this.stpEnabled ||
      (this.stpRootPriority === this.stpPriority && this.stpRootMac === this.bridgeMac);
    return {
      enabled: this.stpEnabled,
      isRoot,
      bridgePriority: this.stpPriority,
      bridgeMac: this.bridgeMac,
      rootPriority: this.stpEnabled ? this.stpRootPriority : this.stpPriority,
      rootMac: this.stpEnabled ? this.stpRootMac : this.bridgeMac,
      rootCost: this.stpEnabled ? this.stpRootCost : 0,
      rootPort: this.stpEnabled ? this.stpRootPort : null,
      ports: this.interfaces.map((i) => {
        const st = this.getStpPort(i.name);
        return { port: i.name, role: st.role, state: st.state, cost: STP_PATH_COST };
      }),
    };
  }

  onTopologyChange(): void {
    if (!this.stpEnabled) return;
    this.macTable.clear();
    this.recomputeStpRoles();
    this.scheduleBurst();
  }

  clearDynamicState(): void {
    this.macTable.clear();
    for (const ps of this.portSecurity.values()) {
      ps.learnedMacs = [];
      ps.violationCount = 0;
    }
    this.cancelStpTimers();
    this.stpPorts.clear();
    this.stpRootPriority = this.stpPriority;
    this.stpRootMac = this.bridgeMac;
    this.stpRootCost = 0;
    this.stpRootPort = null;
    if (this.stpEnabled) {
      this.recomputeStpRoles();
      this.scheduleHello();
      this.scheduleBurst();
    }
  }

  private cancelStpTimers(): void {
    if (this.helloTimer) {
      this.network.scheduler.cancel(this.helloTimer);
      this.helloTimer = null;
    }
    if (this.burstTimer) {
      this.network.scheduler.cancel(this.burstTimer);
      this.burstTimer = null;
    }
  }

  private scheduleHello(): void {
    if (!this.stpEnabled || this.helloTimer) return;
    this.helloTimer = this.network.scheduler.schedule(STP_HELLO_MS, () => {
      this.helloTimer = null;
      if (!this.stpEnabled) return;
      this.recomputeStpRoles();
      this.sendBpdus();
      this.scheduleHello();
    });
  }

  private scheduleBurst(): void {
    if (!this.stpEnabled || this.burstTimer) return;
    this.burstTimer = this.network.scheduler.schedule(40, () => {
      this.burstTimer = null;
      if (!this.stpEnabled) return;
      this.sendBpdus();
    });
  }

  private sendBpdus(): void {
    if (!this.stpEnabled) return;
    for (let idx = 0; idx < this.interfaces.length; idx++) {
      const iface = this.interfaces[idx];
      if (!iface.operationalUp) continue;
      // Only send BPDUs out switch links or designated ports (not blocking/root ports)
      const st = this.stpPorts.get(iface.name);
      if (st && st.role !== 'designated') continue;
      const bpdu: BpduPayload = {
        kind: 'bpdu',
        rootPriority: this.stpRootPriority,
        rootMac: this.stpRootMac,
        rootPathCost: this.stpRootCost,
        senderPriority: this.stpPriority,
        senderMac: this.bridgeMac,
        senderPortNum: portNumberOf(iface.name, idx),
      };
      iface.send({
        srcMac: this.bridgeMac,
        dstMac: STP_MULTICAST_MAC,
        payload: bpdu,
      });
    }
  }

  private handleBpdu(iface: NetInterface, bpdu: BpduPayload): void {
    if (!iface.operationalUp) return;
    if (bpdu.senderMac === this.bridgeMac) return;
    const entry = this.stpPorts.get(iface.name) ?? {
      role: 'designated' as StpPortRole,
      state: 'forwarding' as StpPortState,
      lastBpduAt: 0,
      peerBpdu: null,
    };
    // Always store the peer switch's latest vector on this port so link failures propagate immediately
    entry.peerBpdu = bpdu;
    entry.lastBpduAt = this.network.now;
    this.stpPorts.set(iface.name, entry);
    this.recomputeStpRoles();
  }

  private recomputeStpRoles(): void {
    const now = this.network.now;
    const prevKey = `${this.stpRootPriority}|${this.stpRootMac}|${this.stpRootCost}|${this.stpRootPort ?? ''}|${this.interfaces
      .map((i) => `${i.name}:${this.stpPorts.get(i.name)?.role ?? ''}:${this.stpPorts.get(i.name)?.state ?? ''}`)
      .join(',')}`;

    // Purge stale or disconnected peer BPDUs
    for (const iface of this.interfaces) {
      const entry = this.stpPorts.get(iface.name);
      if (!entry) continue;
      if (!iface.operationalUp || (entry.peerBpdu && now - entry.lastBpduAt > STP_MAX_AGE_MS)) {
        entry.peerBpdu = null;
      }
    }

    // Step 1: Elect Root Bridge & Root Port
    let bestRootPriority = this.stpPriority;
    let bestRootMac = this.bridgeMac;
    let bestRootCost = 0;
    let bestRootPort: string | null = null;
    let bestCandidateVec: [number, string, number, number, string, number, number] = [
      this.stpPriority,
      this.bridgeMac,
      0,
      this.stpPriority,
      this.bridgeMac,
      0,
      0,
    ];

    for (let idx = 0; idx < this.interfaces.length; idx++) {
      const iface = this.interfaces[idx];
      if (!iface.operationalUp) continue;
      const bpdu = this.stpPorts.get(iface.name)?.peerBpdu;
      if (!bpdu) continue;
      if (compareBridgeId(bpdu.rootPriority, bpdu.rootMac, this.stpPriority, this.bridgeMac) >= 0) {
        continue;
      }
      const candCost = bpdu.rootPathCost + STP_PATH_COST;
      const candVec: [number, string, number, number, string, number, number] = [
        bpdu.rootPriority,
        bpdu.rootMac,
        candCost,
        bpdu.senderPriority,
        bpdu.senderMac,
        bpdu.senderPortNum,
        portNumberOf(iface.name, idx),
      ];
      if (compareStpVector(candVec, bestCandidateVec) < 0) {
        bestCandidateVec = candVec;
        bestRootPriority = bpdu.rootPriority;
        bestRootMac = bpdu.rootMac;
        bestRootCost = candCost;
        bestRootPort = iface.name;
      }
    }

    this.stpRootPriority = bestRootPriority;
    this.stpRootMac = bestRootMac;
    this.stpRootCost = bestRootCost;
    this.stpRootPort = bestRootPort;

    // Step 2: Assign role & state to every switch port
    for (let idx = 0; idx < this.interfaces.length; idx++) {
      const iface = this.interfaces[idx];
      const existing = this.stpPorts.get(iface.name) ?? {
        role: 'disabled' as StpPortRole,
        state: 'disabled' as StpPortState,
        lastBpduAt: 0,
        peerBpdu: null,
      };
      if (!iface.operationalUp) {
        existing.role = 'disabled';
        existing.state = 'disabled';
        this.stpPorts.set(iface.name, existing);
        continue;
      }
      if (iface.name === bestRootPort) {
        existing.role = 'root';
        existing.state = 'forwarding';
        this.stpPorts.set(iface.name, existing);
        continue;
      }
      const peer = existing.peerBpdu;
      if (!peer) {
        existing.role = 'designated';
        existing.state = 'forwarding';
        this.stpPorts.set(iface.name, existing);
        continue;
      }
      const ourOffer: [number, string, number, number, string, number] = [
        this.stpRootPriority,
        this.stpRootMac,
        this.stpRootCost,
        this.stpPriority,
        this.bridgeMac,
        portNumberOf(iface.name, idx),
      ];
      const peerOffer: [number, string, number, number, string, number] = [
        peer.rootPriority,
        peer.rootMac,
        peer.rootPathCost,
        peer.senderPriority,
        peer.senderMac,
        peer.senderPortNum,
      ];
      if (compareStpVector(ourOffer, peerOffer) < 0) {
        existing.role = 'designated';
        existing.state = 'forwarding';
      } else {
        existing.role = 'alternate';
        existing.state = 'blocking';
      }
      this.stpPorts.set(iface.name, existing);
    }

    const nextKey = `${this.stpRootPriority}|${this.stpRootMac}|${this.stpRootCost}|${this.stpRootPort ?? ''}|${this.interfaces
      .map((i) => `${i.name}:${this.stpPorts.get(i.name)?.role ?? ''}:${this.stpPorts.get(i.name)?.state ?? ''}`)
      .join(',')}`;

    if (prevKey !== nextKey) {
      this.macTable.clear();
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'stp',
        action: 'stp-converge',
        reason: `root=${this.stpRootPriority}.${this.stpRootMac} cost=${this.stpRootCost} rootPort=${this.stpRootPort ?? 'self'}`,
      });
      this.scheduleBurst();
    }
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
    if (this instanceof ApDevice && iface.medium === 'wifi' && !this.wifiEnabled) return;
    const isWifi = this instanceof ApDevice && iface.medium === 'wifi';
    const wifiMeta = isWifi ? { medium: 'wifi' as const, ssid: this.ssid } : {};
    if (frame.payload.kind === 'bpdu') {
      if (this.stpEnabled) this.handleBpdu(iface, frame.payload);
      return;
    }

    if (this.stpEnabled && this.getStpPort(iface.name).state !== 'forwarding') {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iface.name,
        protocol: 'stp',
        action: 'drop',
        srcMac: frame.srcMac,
        dstMac: frame.dstMac,
        ...wifiMeta,
        reason: `frame dropped on STP blocking port ${iface.name}`,
      });
      return;
    }

    const ps = this.portSecurity.get(iface.name);
    if (ps?.enabled) {
      if (ps.errDisabled) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'ethernet',
          action: 'drop',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          ...wifiMeta,
          reason: `port-security err-disabled on ${iface.name}`,
        });
        return;
      }
      if (!ps.learnedMacs.includes(frame.srcMac)) {
        if (ps.learnedMacs.length < ps.maxMacs) {
          ps.learnedMacs.push(frame.srcMac);
        } else {
          ps.violationCount++;
          if (ps.violation === 'shutdown') {
            ps.errDisabled = true;
            this.network.notifyTopologyChange();
          }
          this.network.emitTrace({
            deviceId: this.id,
            deviceName: this.name,
            iface: iface.name,
            protocol: 'ethernet',
            action: 'drop',
            srcMac: frame.srcMac,
            dstMac: frame.dstMac,
            ...wifiMeta,
            reason: `port-security violation (${ps.violation}) on ${iface.name}: max ${ps.maxMacs} MAC(s)`,
          });
          return;
        }
      }
    }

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
          ...wifiMeta,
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
          ...wifiMeta,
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
      protocol: isWifi ? 'wifi' : 'ethernet',
      action: 'mac-learn',
      srcMac: frame.srcMac,
      dstMac: frame.dstMac,
      vlan,
      ...wifiMeta,
      reason: `learned ${frame.srcMac} on ${iface.name} (VLAN ${vlan})`,
    });

    if (this.onSwitchFrame(iface, vlan, frame)) {
      return;
    }

    if (frame.dstMac === BROADCAST_MAC) {
      this.flood(vlan, iface, frame, 'broadcast frame');
      return;
    }

    if ((parseInt(frame.dstMac.slice(0, 2), 16) & 1) !== 0) {
      this.flood(vlan, iface, frame, 'multicast frame');
      return;
    }

    const dstKey = `${vlan}|${frame.dstMac}`;
    const out = this.macTable.get(dstKey);
    if (out && now - out.learnedAt >= this.macAgingMs) {
      this.macTable.delete(dstKey);
    }
    const freshOut = this.macTable.get(dstKey);
    if (
      freshOut &&
      freshOut.iface.operationalUp &&
      this.isVlanAllowed(freshOut.iface.name, vlan) &&
      (!this.stpEnabled || this.getStpPort(freshOut.iface.name).state === 'forwarding')
    ) {
      if (freshOut.iface !== iface) {
        const outWifi = this instanceof ApDevice && (isWifi || freshOut.iface.medium === 'wifi');
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: freshOut.iface.name,
          protocol: outWifi ? 'wifi' : 'ethernet',
          action: 'forward',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          vlan,
          ...(outWifi ? { medium: 'wifi' as const, ssid: this.ssid } : {}),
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

  protected onSwitchFrame(_iface: NetInterface, _vlan: number, _frame: EthernetFrame): boolean {
    return false;
  }

  protected sendOnPort(outIface: NetInterface, vlan: number, frame: EthernetFrame): void {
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

  protected flood(vlan: number, except: NetInterface, frame: EthernetFrame, reason: string): void {
    const targets: string[] = [];
    let anyWifi = this instanceof ApDevice && except.medium === 'wifi';
    for (const p of this.interfaces) {
      if (
        p !== except &&
        p.operationalUp &&
        this.isVlanAllowed(p.name, vlan) &&
        (!this.stpEnabled || this.getStpPort(p.name).state === 'forwarding')
      ) {
        if (p.medium === 'wifi') anyWifi = true;
        targets.push(p.name);
        this.sendOnPort(p, vlan, frame);
      }
    }
    const wifiTag = this instanceof ApDevice && anyWifi;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: except.name,
      protocol: wifiTag ? 'wifi' : 'ethernet',
      action: 'flood',
      srcMac: frame.srcMac,
      dstMac: frame.dstMac,
      vlan,
      ...(wifiTag ? { medium: 'wifi' as const, ssid: this.ssid } : {}),
      reason: `${reason} (VLAN ${vlan}) flooded to [${targets.join(', ')}]`,
    });
  }
}

export type WifiSecurity = 'open' | 'wpa2';

export class ApDevice extends SwitchDevice {
  ssid = 'KONEK-WiFi';
  wifiSecurity: WifiSecurity = 'open';
  wifiPassphrase = '';
  wifiChannel = 6;
  wifiEnabled = true;

  constructor(network: Network, id: string, name: string) {
    super(network, id, name, 'ap', 0);
    this.addInterfaces('eth', 1, 0, 'ethernet');
    this.addInterfaces('wlan', 6, 1, 'wifi');
    this.stpRootMac = this.bridgeMac;
  }

  checkWifiAssociation(clientDev: Device): { ok: boolean; reason: string } {
    if (!this.wifiEnabled) return { ok: false, reason: 'AP radio disabled' };
    const cfg = (
      clientDev as unknown as { wifiClient?: { ssid: string; passphrase: string } }
    ).wifiClient;
    if (cfg) {
      if (cfg.ssid.trim() !== this.ssid.trim()) {
        return { ok: false, reason: `SSID mismatch (${cfg.ssid || 'unset'} != ${this.ssid})` };
      }
      if (this.wifiSecurity === 'wpa2' && cfg.passphrase !== this.wifiPassphrase) {
        return { ok: false, reason: 'WPA2 passphrase mismatch' };
      }
    }
    return {
      ok: true,
      reason: `Associated (${this.ssid}, ${this.wifiSecurity.toUpperCase()}, Ch ${this.wifiChannel})`,
    };
  }

  associatedClients(): { device: Device; iface: string; peerIface: string; status: { ok: boolean; reason: string } }[] {
    const list: {
      device: Device;
      iface: string;
      peerIface: string;
      status: { ok: boolean; reason: string };
    }[] = [];
    for (const i of this.interfaces) {
      if (i.medium !== 'wifi' || !i.link) continue;
      const peer = i.link.other(i);
      list.push({
        device: peer.device,
        iface: i.name,
        peerIface: peer.name,
        status: i.link.associationStatus,
      });
    }
    return list;
  }
}
