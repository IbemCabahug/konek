import { Device, NetInterface } from './device';
import type { ScheduledEvent } from './scheduler';
import type {
  AppData,
  ArpPayload,
  DhcpApp,
  EthernetFrame,
  IcmpMessage,
  Ipv4Packet,
  Ipv6Packet,
  L4,
  OriginalRef,
  OspfHelloApp,
  OspfIpv4Packet,
  OspfLinkInfo,
  OspfLsaApp,
  TcpSegment,
  UdpDatagram,
} from './types';
import { BROADCAST_IP, BROADCAST_MAC, ipToString, networkOf, type U32 } from './ip';
import {
  isIpv6Multicast,
  ipv6MulticastMac,
  ipv6NetworkOf,
  ipv6ToString,
  linkLocalFromMac,
  solicitedNodeMulticast,
  type U128,
} from './ipv6';
import { FirewallModel, type EvalResult, type FilterHook, type RuleMatch } from './firewall';
import { ConnTrack, tupleOf, type CtEntry } from './conntrack';
import { filterRuleText } from './firewall-fmt';
import type { Network } from './network';

export const DEFAULT_TTL = 64;
const ARP_RETRY_MS = 500;
const ARP_MAX_TRIES = 3;
const FW_LOG_MAX = 80;
const DNS_TIMEOUT_MS = 2500;
const RIP_INTERVAL_MS = 4_000;
const RIP_TIMEOUT_MS = 14_000;
const RIP_INFINITY = 16;
const RIP_MULTICAST_IP = 0xe0000009;
const RIP_MULTICAST_MAC = '01:00:5e:00:00:09';
const OSPF_HELLO_MS = 2_000;
const OSPF_DEAD_MS = 8_000;
const OSPF_LINK_COST = 10;
const OSPF_ALL_ROUTERS = 0xe0000005;
const OSPF_ALL_ROUTERS_MAC = '01:00:5e:00:00:05';

export interface OspfNeighbor {
  routerId: string;
  ip: U32;
  ifaceName: string;
  state: '2-WAY' | 'FULL';
  lastHeard: number;
}

interface OspfLsaEntry {
  routerId: string;
  seq: number;
  links: OspfLinkInfo[];
  learnedAt: number;
}

export type IcmpEvent =
  | { type: 'reply'; from: U32; seq: number; ttl: number }
  | { type: 'time-exceeded'; from: U32; seq: number | null }
  | { type: 'unreachable'; from: U32; seq: number | null; code: 'net' | 'host' | 'port' }
  | { type: 'send-error'; seq: number | null; message: string };

export type Icmpv6Event =
  | { type: 'reply'; from: U128; seq: number; hopLimit: number }
  | { type: 'time-exceeded'; from: U128; seq: number | null }
  | { type: 'unreachable'; from: U128; seq: number | null; code: 'net' | 'host' }
  | { type: 'send-error'; seq: number | null; message: string };

export interface Route6 {
  dest: U128;
  prefix: number;
  via: U128 | null;
  ifaceName: string;
  kind: 'connected' | 'static';
}

export interface NdpEntry {
  mac: string;
  ifaceName: string;
  at: number;
}

interface PendingNdp {
  iface: NetInterface;
  queue: Ipv6Packet[];
  tries: number;
  timer: ScheduledEvent | null;
}

export type SocketResult = 'open' | 'refused' | 'timeout' | 'unreachable';

export type TcpSessionEvent =
  | { type: 'open' }
  | { type: 'refused' }
  | { type: 'unreachable' }
  | { type: 'data'; app: AppData };

export type DnsResult = U32 | null | 'timeout' | 'refused';

interface DhcpBinding {
  port: string;
  address: U32;
  prefix: number;
  serverIp: U32;
  defaultRoute: Route | undefined;
  dns: U32 | null | undefined;
}

export interface Route {
  dest: U32;
  prefix: number;
  via: U32 | null;
  ifaceName: string;
  kind: 'connected' | 'static' | 'ospf' | 'rip';
  metric?: number;
}

interface RipRoute {
  dest: U32;
  prefix: number;
  via: U32;
  ifaceName: string;
  metric: number;
  learnedAt: number;
}

export interface ArpEntry {
  mac: string;
  ifaceName: string;
  at: number;
}

export interface FwLogEntry {
  t: number;
  hook: FilterHook;
  verdict: string;
  rule: string;
  pkt: string;
}

export interface DhcpServerConfig {
  enabled: boolean;
  rangeStart: U32;
  rangeEnd: U32;
  router: U32 | null;
  dns: U32 | null;
  leases: Map<string, U32>;
}

export interface DnsServerConfig {
  enabled: boolean;
  records: Map<string, U32>;
}

export interface HttpServerConfig {
  enabled: boolean;
  port: number;
  body: string;
}

interface PendingArp {
  iface: NetInterface;
  queue: Ipv4Packet[];
  tries: number;
  timer: ScheduledEvent | null;
}

export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/\.$/, '');
}

function refOf(pkt: Ipv4Packet): OriginalRef {
  const l4 = pkt.l4;
  if (l4.kind === 'tcp' || l4.kind === 'udp') {
    return {
      src: pkt.src,
      dst: pkt.dst,
      proto: l4.kind,
      icmpId: null,
      icmpSeq: null,
      srcPort: l4.srcPort,
      dstPort: l4.dstPort,
    };
  }
  const msg = l4.msg;
  const hasIds = msg.type === 'echo-request' || msg.type === 'echo-reply';
  return {
    src: pkt.src,
    dst: pkt.dst,
    proto: 'icmp',
    icmpId: hasIds ? msg.id : null,
    icmpSeq: hasIds ? msg.seq : null,
    srcPort: null,
    dstPort: null,
  };
}

function isIcmpError(pkt: Ipv4Packet): boolean {
  return pkt.l4.kind === 'icmp' && (pkt.l4.msg.type === 'time-exceeded' || pkt.l4.msg.type === 'dest-unreachable');
}

function correlationOf(pkt: Ipv4Packet): string | undefined {
  if (pkt.l4.kind !== 'icmp') return undefined;
  const msg = pkt.l4.msg;
  if (msg.type === 'echo-request' || msg.type === 'echo-reply') {
    return `icmp:${msg.id}:${msg.seq}`;
  }
  if (msg.original.icmpId !== null && msg.original.icmpSeq !== null) {
    return `icmp:${msg.original.icmpId}:${msg.original.icmpSeq}`;
  }
  return undefined;
}

export function summarizePacket(pkt: Ipv4Packet | OspfIpv4Packet): string {
  if ('ospf' in pkt) {
    return `ospf (IP protocol ${pkt.protocol}) ${ipToString(pkt.src)} > ${ipToString(pkt.dst)}`;
  }
  const l4 = pkt.l4;
  if (l4.kind === 'tcp') {
    const flags = [l4.syn && 'SYN', l4.ack && 'ACK', l4.rst && 'RST', l4.fin && 'FIN']
      .filter(Boolean)
      .join(',');
    return `tcp ${ipToString(pkt.src)}:${l4.srcPort} > ${ipToString(pkt.dst)}:${l4.dstPort}${flags ? ` [${flags}]` : ''}`;
  }
  if (l4.kind === 'udp')
    return `udp ${ipToString(pkt.src)}:${l4.srcPort} > ${ipToString(pkt.dst)}:${l4.dstPort}`;
  return `icmp ${l4.msg.type} ${ipToString(pkt.src)} > ${ipToString(pkt.dst)}`;
}

export abstract class IpDevice extends Device {
  forwarding = false;
  arpTimeoutMs = 60_000;
  arpTable = new Map<U32, ArpEntry>();
  staticRoutes: Route[] = [];
  fw = new FirewallModel();
  ct = new ConnTrack();
  fwLog: FwLogEntry[] = [];
  services = { tcp: new Set<number>(), udp: new Set<number>() };
  ncTcp = new Map<number, (msg: string) => void>();
  ncUdp = new Map<number, (msg: string) => void>();
  nameserver: U32 | null = null;
  dhcpServer: DhcpServerConfig | null = null;
  dnsServer: DnsServerConfig | null = null;
  httpServer: HttpServerConfig | null = null;
  dhcpListeners = new Set<(app: DhcpApp) => void>();
  dhcpClientPort: string | null = null;
  dhcpBinding: DhcpBinding | null = null;
  dhcpRequest: { port: string; cancel: () => void } | null = null;
  wifiClient: { ssid: string; passphrase: string } = { ssid: 'KONEK-WiFi', passphrase: '' };
  ripEnabled = false;
  private ripRoutes: RipRoute[] = [];
  private ripTimer: ScheduledEvent | null = null;
  ospfEnabled = false;
  ospfArea = 0;
  ospfRouterId: string | null = null;
  ospfNeighbors = new Map<string, OspfNeighbor>();
  ospfLsdb = new Map<string, OspfLsaEntry>();
  private ospfRoutes: { dest: U32; prefix: number; via: U32; ifaceName: string; cost: number }[] = [];
  private ospfSeq = 0;
  private ospfTimer: ScheduledEvent | null = null;
  ipv6UnicastRouting = false;
  ipv6StaticRoutes: Route6[] = [];
  ndpTable = new Map<U128, NdpEntry>();

  private pendingArp = new Map<U32, PendingArp>();
  private pendingNdp = new Map<string, PendingNdp>();
  private icmpListeners = new Map<number, (ev: IcmpEvent) => void>();
  private icmpv6Listeners = new Map<number, (ev: Icmpv6Event) => void>();
  private icmpIdSeq = 0;
  private tcpSessions = new Map<string, (ev: TcpSessionEvent) => void>();
  private udpSessions = new Map<string, (r: SocketResult) => void>();
  private dnsPending = new Map<number, { finish: (r: DnsResult) => void }>();
  private ephemeralPort = 39999;
  private dnsQidSeq = 0;
  private dhcpXidSeq = 0;
  private natPortSeq = 0;

  clearDynamicState(): void {
    this.dhcpRequest?.cancel();
    this.clearDhcpBinding();
    for (const p of this.pendingArp.values()) {
      if (p.timer) this.network.scheduler.cancel(p.timer);
    }
    this.pendingArp.clear();
    this.arpTable.clear();
    for (const p of this.pendingNdp.values()) {
      if (p.timer) this.network.scheduler.cancel(p.timer);
    }
    this.pendingNdp.clear();
    this.ndpTable.clear();
    this.dhcpServer?.leases.clear();
    this.ct = new ConnTrack();
    this.fwLog = [];
    this.ripRoutes = [];
    if (this.ripTimer) {
      this.network.scheduler.cancel(this.ripTimer);
      this.ripTimer = null;
    }
    if (this.ripEnabled) this.ripTick();

    this.ospfNeighbors.clear();
    this.ospfLsdb.clear();
    this.ospfRoutes = [];
    if (this.ospfTimer) {
      this.network.scheduler.cancel(this.ospfTimer);
      this.ospfTimer = null;
    }
    if (this.ospfEnabled) this.ospfTick();
  }

  bindDhcp(port: string, app: DhcpApp): void {
    const iface = this.getInterface(port);
    if (!iface || app.yourIp === undefined || app.prefix === undefined || app.serverIp === undefined) return;
    this.clearDhcpBinding();
    iface.ip = { addr: app.yourIp, prefix: app.prefix };
    this.dhcpClientPort = port;
    this.delRoute(0, 0);
    if (app.router != null) this.addRoute(0, 0, app.router, port);
    if (app.dns !== undefined) this.nameserver = app.dns;
    this.dhcpBinding = {
      port,
      address: app.yourIp,
      prefix: app.prefix,
      serverIp: app.serverIp,
      defaultRoute: this.staticRoutes.find((r) => r.prefix === 0),
      dns: app.dns,
    };
  }

  private clearDhcpBinding(): void {
    const lease = this.dhcpBinding;
    if (!lease) return;
    const iface = this.getInterface(lease.port);
    if (iface?.ip?.addr === lease.address && iface.ip.prefix === lease.prefix) iface.ip = null;
    this.staticRoutes = this.staticRoutes.filter((r) => r !== lease.defaultRoute);
    if (this.nameserver === lease.dns) this.nameserver = null;
    this.dhcpBinding = null;
  }

  releaseDhcp(ifaceName?: string): boolean {
    if (ifaceName && ifaceName !== this.dhcpClientPort && ifaceName !== this.dhcpRequest?.port) return false;
    const active = this.dhcpClientPort !== null || this.dhcpRequest !== null;
    this.dhcpRequest?.cancel();
    const lease = this.dhcpBinding;
    const iface = lease && this.getInterface(lease.port);
    if (lease && iface?.operationalUp) {
      this.sendL4(lease.serverIp, {
        kind: 'udp', srcPort: 68, dstPort: 67,
        app: {
          kind: 'dhcp', op: 'release', xid: this.nextDhcpXid(), clientMac: iface.mac,
          serverIp: lease.serverIp, yourIp: lease.address,
        },
      }, { srcOverride: lease.address });
    }
    this.clearDhcpBinding();
    this.dhcpClientPort = null;
    return active;
  }

  freshArpEntries(): Map<U32, ArpEntry> {
    const now = this.network.now;
    for (const [ipAddr, entry] of this.arpTable.entries()) {
      if (now - entry.at >= this.arpTimeoutMs) {
        this.arpTable.delete(ipAddr);
      }
    }
    return this.arpTable;
  }

  allocIcmpId(): number {
    return ++this.icmpIdSeq;
  }

  nextDhcpXid(): number {
    return ++this.dhcpXidSeq;
  }

  onIcmp(id: number, fn: (ev: IcmpEvent) => void): void {
    this.icmpListeners.set(id, fn);
  }

  offIcmp(id: number): void {
    this.icmpListeners.delete(id);
  }

  myIps(): U32[] {
    return this.interfaces.filter((i) => i.ip).map((i) => i.ip!.addr);
  }

  hasIp(ip: U32): boolean {
    return this.interfaces.some((i) => i.ip && i.ip.addr === ip);
  }

  ensureSubinterface(name: string): { iface: NetInterface | null; error: string | null } {
    if (!this.forwarding) {
      return { iface: null, error: 'Subinterfaces are only supported on routers' };
    }
    const existing = this.getInterface(name);
    if (existing) {
      if (!existing.parent) {
        return { iface: null, error: `"${name}" is a physical interface, not a subinterface` };
      }
      return { iface: existing, error: null };
    }
    const dot = name.indexOf('.');
    if (dot <= 0) {
      return { iface: null, error: `Invalid subinterface "${name}" (expected <port>.<id>, e.g. g0/0.10)` };
    }
    const parentName = name.slice(0, dot);
    const subStr = name.slice(dot + 1);
    const subId = Number(subStr);
    if (!/^\d+$/.test(subStr) || !Number.isInteger(subId) || subId < 1 || subId > 4094) {
      return { iface: null, error: `Invalid subinterface ID "${subStr}" (expected 1..4094)` };
    }
    const parent = this.getInterface(parentName);
    if (!parent || parent.parent !== null) {
      return { iface: null, error: `Parent interface "${parentName}" not found` };
    }
    const sub = new NetInterface(this, name, parent.mac);
    sub.parent = parent;
    sub.up = true;
    this.interfaces.push(sub);
    return { iface: sub, error: null };
  }

  setSubinterfaceVlan(name: string, vlanId: number | null): string | null {
    const iface = this.getInterface(name);
    if (!iface || !iface.parent) {
      return `"${name}" is not a dot1Q subinterface`;
    }
    if (vlanId === null) {
      iface.vlanId = null;
      return null;
    }
    if (!Number.isInteger(vlanId) || vlanId < 1 || vlanId > 4094) {
      return `Invalid VLAN ID ${vlanId} (expected 1..4094)`;
    }
    const clash = this.interfaces.find(
      (i) => i !== iface && i.parent === iface.parent && i.vlanId === vlanId,
    );
    if (clash) {
      return `VLAN ${vlanId} is already assigned to ${clash.name}`;
    }
    iface.vlanId = vlanId;
    return null;
  }

  removeSubinterface(name: string): string | null {
    const idx = this.interfaces.findIndex((i) => i.name === name);
    if (idx < 0) return `Interface "${name}" not found`;
    if (!this.interfaces[idx].parent) return `Cannot delete physical interface "${name}"`;
    this.interfaces.splice(idx, 1);
    this.staticRoutes = this.staticRoutes.filter((r) => r.ifaceName !== name);
    return null;
  }

  routes(): Route[] {
    const rs: Route[] = [];
    for (const i of this.interfaces) {
      if (i.operationalUp && i.ip) {
        rs.push({
          dest: networkOf(i.ip.addr, i.ip.prefix),
          prefix: i.ip.prefix,
          via: null,
          ifaceName: i.name,
          kind: 'connected',
        });
      }
    }
    rs.push(...this.staticRoutes);
    for (const r of this.ospfRoutes) {
      rs.push({ dest: r.dest, prefix: r.prefix, via: r.via, ifaceName: r.ifaceName, kind: 'ospf', metric: r.cost });
    }
    for (const r of this.freshRipRoutes()) {
      rs.push({ dest: r.dest, prefix: r.prefix, via: r.via, ifaceName: r.ifaceName, kind: 'rip', metric: r.metric });
    }
    return rs;
  }

  private freshRipRoutes(): RipRoute[] {
    const now = this.network.now;
    this.ripRoutes = this.ripRoutes.filter((r) => now - r.learnedAt < RIP_TIMEOUT_MS);
    return this.ripRoutes;
  }

  enableRip(on: boolean): void {
    this.ripEnabled = on;
    if (this.ripTimer) {
      this.network.scheduler.cancel(this.ripTimer);
      this.ripTimer = null;
    }
    if (on) {
      this.ripTick();
    } else {
      this.ripRoutes = [];
    }
  }

  private ripTick(): void {
    if (!this.ripEnabled) {
      this.ripTimer = null;
      return;
    }
    for (const iface of this.interfaces) {
      if (iface.operationalUp && iface.ip) this.advertiseRip(iface);
    }
    this.ripTimer = this.network.scheduler.schedule(RIP_INTERVAL_MS, () => this.ripTick());
  }

  private advertiseRip(iface: NetInterface): void {
    const entries: { dest: U32; prefix: number; metric: number }[] = [];
    for (const i of this.interfaces) {
      if (i === iface || !i.operationalUp || !i.ip) continue;
      entries.push({ dest: networkOf(i.ip.addr, i.ip.prefix), prefix: i.ip.prefix, metric: 1 });
    }
    for (const r of this.freshRipRoutes()) {
      if (r.ifaceName === iface.name) continue;
      entries.push({ dest: r.dest, prefix: r.prefix, metric: r.metric });
    }
    if (!entries.length) return;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iface.name,
      protocol: 'rip',
      action: 'rip-update',
      srcIp: ipToString(iface.ip!.addr),
      dstIp: ipToString(RIP_MULTICAST_IP),
      srcMac: iface.mac,
      dstMac: RIP_MULTICAST_MAC,
      ipProtocol: 17,
      srcPort: 520,
      dstPort: 520,
      ttl: 1,
      reason: `RIPv2 advertised ${entries.length} route(s) on ${iface.name}`,
    });
    this.sendLanUdp(iface, iface.ip!.addr, 520, 520, { kind: 'rip', routes: entries },
      RIP_MULTICAST_IP, RIP_MULTICAST_MAC, 1);
  }

  private handleRip(app: { routes: { dest: U32; prefix: number; metric: number }[] }, iif: string, from: U32): void {
    const now = this.network.now;
    for (const e of app.routes) {
      const metric = Math.min(e.metric + 1, RIP_INFINITY);
      const isConnected = this.interfaces.some(
        (i) => i.operationalUp && i.ip && networkOf(i.ip.addr, i.ip.prefix) === e.dest && i.ip.prefix === e.prefix,
      );
      const isStatic = this.staticRoutes.some((r) => r.dest === e.dest && r.prefix === e.prefix);
      if (isConnected || isStatic) continue;
      const existing = this.freshRipRoutes().find((r) => r.dest === e.dest && r.prefix === e.prefix);
      if (metric >= RIP_INFINITY) {
        if (existing && existing.via === from) {
          this.ripRoutes = this.ripRoutes.filter((r) => r !== existing);
          this.network.emitTrace({
            deviceId: this.id,
            deviceName: this.name,
            iface: iif,
            protocol: 'rip',
            action: 'rip-withdraw',
            srcIp: ipToString(from),
            reason: `RIPv2 withdrew ${ipToString(e.dest)}/${e.prefix}`,
          });
        }
        continue;
      }
      if (!existing) {
        this.ripRoutes.push({ dest: e.dest, prefix: e.prefix, via: from, ifaceName: iif, metric, learnedAt: now });
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iif,
          protocol: 'rip',
          action: 'rip-learn',
          srcIp: ipToString(from),
          reason: `RIPv2 learned ${ipToString(e.dest)}/${e.prefix} via ${ipToString(from)} (metric ${metric})`,
        });
      } else if (existing.via === from || metric < existing.metric) {
        existing.via = from;
        existing.ifaceName = iif;
        existing.metric = metric;
        existing.learnedAt = now;
      }
    }
  }

  effectiveOspfRouterId(): string {
    if (this.ospfRouterId) return this.ospfRouterId;
    let bestIp: number | null = null;
    for (const i of this.interfaces) {
      if (i.ip && (bestIp === null || (i.ip.addr >>> 0) > (bestIp >>> 0))) {
        bestIp = i.ip.addr;
      }
    }
    return bestIp !== null ? ipToString(bestIp) : this.id;
  }

  enableOspf(on: boolean, area = 0): void {
    this.ospfEnabled = on;
    this.ospfArea = area;
    if (this.ospfTimer) {
      this.network.scheduler.cancel(this.ospfTimer);
      this.ospfTimer = null;
    }
    if (on) {
      this.ospfNeighbors.clear();
      this.ospfLsdb.clear();
      this.ospfRoutes = [];
      this.ospfTick();
    } else {
      this.ospfNeighbors.clear();
      this.ospfLsdb.clear();
      this.ospfRoutes = [];
    }
  }

  onTopologyChange(): void {
    let ripChanged = false;
    const nextRip = this.ripRoutes.filter((r) => Boolean(this.getInterface(r.ifaceName)?.operationalUp));
    if (nextRip.length !== this.ripRoutes.length) {
      this.ripRoutes = nextRip;
      ripChanged = true;
    }
    if (this.ripEnabled && ripChanged) {
      if (this.ripTimer) this.network.scheduler.cancel(this.ripTimer);
      this.ripTimer = this.network.scheduler.schedule(50, () => this.ripTick());
    }

    let ospfChanged = false;
    for (const [k, n] of this.ospfNeighbors.entries()) {
      if (!this.getInterface(n.ifaceName)?.operationalUp) {
        this.ospfNeighbors.delete(k);
        ospfChanged = true;
      }
    }
    if (this.ospfEnabled && ospfChanged) {
      this.originateAndFloodOspfLsa(true);
      this.recomputeOspfSpf();
      if (this.ospfTimer) this.network.scheduler.cancel(this.ospfTimer);
      this.ospfTimer = this.network.scheduler.schedule(50, () => this.ospfTick());
    }
  }

  private ospfTick(): void {
    if (!this.ospfEnabled) {
      this.ospfTimer = null;
      return;
    }
    const now = this.network.now;
    let changed = false;
    for (const [k, n] of this.ospfNeighbors.entries()) {
      if (!this.getInterface(n.ifaceName)?.operationalUp || now - n.lastHeard >= OSPF_DEAD_MS) {
        this.ospfNeighbors.delete(k);
        changed = true;
      }
    }

    const selfId = this.effectiveOspfRouterId();
    const seen = [...this.ospfNeighbors.values()].map((n) => n.routerId);
    for (const iface of this.interfaces) {
      if (!iface.operationalUp || !iface.ip) continue;
      this.sendOspf(iface, iface.ip.addr, {
        kind: 'ospf-hello',
        routerId: selfId,
        area: this.ospfArea,
        seenNeighbors: seen,
      });
    }
    this.originateAndFloodOspfLsa(changed);
    if (changed) this.recomputeOspfSpf();
    this.ospfTimer = this.network.scheduler.schedule(OSPF_HELLO_MS, () => this.ospfTick());
  }

  private buildSelfOspfLinks(): OspfLinkInfo[] {
    const links: OspfLinkInfo[] = [];
    for (const iface of this.interfaces) {
      if (!iface.operationalUp || !iface.ip) continue;
      const netAddr = networkOf(iface.ip.addr, iface.ip.prefix);
      const ifaceNeighbors = [...this.ospfNeighbors.values()].filter(
        (n) => n.ifaceName === iface.name && n.state === 'FULL',
      );
      if (ifaceNeighbors.length === 0) {
        links.push({ network: netAddr, prefix: iface.ip.prefix, neighborRouterId: null, cost: OSPF_LINK_COST });
      } else {
        for (const n of ifaceNeighbors) {
          links.push({
            network: netAddr,
            prefix: iface.ip.prefix,
            neighborRouterId: n.routerId,
            cost: OSPF_LINK_COST,
          });
        }
      }
    }
    return links;
  }

  private originateAndFloodOspfLsa(forceBump = false, exceptIface?: string): void {
    const selfId = this.effectiveOspfRouterId();
    const links = this.buildSelfOspfLinks();
    const existing = this.ospfLsdb.get(selfId);
    const sig = (ls: OspfLinkInfo[]) =>
      ls
        .map((l) => `${l.network}/${l.prefix}:${l.neighborRouterId ?? ''}:${l.cost}`)
        .sort()
        .join('|');
    const linksChanged = !existing || sig(existing.links) !== sig(links);
    if (!forceBump && !linksChanged) return;
    this.ospfSeq = Math.max(this.ospfSeq, existing?.seq ?? 0) + 1;
    const entry: OspfLsaEntry = {
      routerId: selfId,
      seq: this.ospfSeq,
      links,
      learnedAt: this.network.now,
    };
    this.ospfLsdb.set(selfId, entry);
    const app: OspfLsaApp = {
      kind: 'ospf-lsa',
      originRouterId: selfId,
      area: this.ospfArea,
      seq: entry.seq,
      links,
    };
    for (const iface of this.interfaces) {
      if (iface.name === exceptIface || !iface.operationalUp || !iface.ip) continue;
      this.sendOspf(iface, iface.ip.addr, app);
    }
  }

  private handleOspfHello(app: OspfHelloApp, iif: string, from: U32): void {
    if (app.area !== this.ospfArea) return;
    const selfId = this.effectiveOspfRouterId();
    if (app.routerId === selfId) return;
    const now = this.network.now;
    const key = `${iif}|${app.routerId}`;
    const prev = this.ospfNeighbors.get(key);
    const nextState: '2-WAY' | 'FULL' =
      app.seenNeighbors.includes(selfId) || prev !== undefined ? 'FULL' : '2-WAY';
    const promoted = !prev || (prev.state !== 'FULL' && nextState === 'FULL');
    this.ospfNeighbors.set(key, {
      routerId: app.routerId,
      ip: from,
      ifaceName: iif,
      state: nextState,
      lastHeard: now,
    });

    if (promoted) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'ospf',
        action: 'ospf-neighbor',
        srcIp: ipToString(from),
        reason: `OSPF neighbor ${app.routerId} (${ipToString(from)}) on ${iif} -> ${nextState}`,
      });
      if (nextState === 'FULL') {
        this.originateAndFloodOspfLsa(true);
        const iface = this.getInterface(iif);
        if (iface?.operationalUp && iface.ip) {
          for (const lsa of this.ospfLsdb.values()) {
            this.sendOspf(iface, iface.ip.addr, {
              kind: 'ospf-lsa',
              originRouterId: lsa.routerId,
              area: this.ospfArea,
              seq: lsa.seq,
              links: lsa.links,
            });
          }
        }
        this.recomputeOspfSpf();
      }
    }
  }

  private handleOspfLsa(app: OspfLsaApp, iif: string): void {
    if (app.area !== this.ospfArea) return;
    const selfId = this.effectiveOspfRouterId();
    if (app.originRouterId === selfId) return;
    const existing = this.ospfLsdb.get(app.originRouterId);
    if (existing && app.seq <= existing.seq) return;
    this.ospfLsdb.set(app.originRouterId, {
      routerId: app.originRouterId,
      seq: app.seq,
      links: app.links.map((l) => ({ ...l })),
      learnedAt: this.network.now,
    });
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iif,
      protocol: 'ospf',
      action: 'ospf-lsa',
      reason: `OSPF LSA from ${app.originRouterId} (seq ${app.seq}, ${app.links.length} links)`,
    });
    for (const iface of this.interfaces) {
      if (iface.name === iif || !iface.operationalUp || !iface.ip) continue;
      this.sendOspf(iface, iface.ip.addr, app);
    }
    this.recomputeOspfSpf();
  }

  private recomputeOspfSpf(): void {
    if (!this.ospfEnabled) {
      this.ospfRoutes = [];
      return;
    }
    const selfId = this.effectiveOspfRouterId();
    const selfLinks = this.buildSelfOspfLinks();
    if (!this.ospfLsdb.has(selfId)) {
      this.ospfLsdb.set(selfId, { routerId: selfId, seq: this.ospfSeq, links: selfLinks, learnedAt: this.network.now });
    } else {
      this.ospfLsdb.get(selfId)!.links = selfLinks;
    }

    // Build bidirectional router adjacency graph from LSDB
    const adj = new Map<string, { to: string; cost: number }[]>();
    for (const [u, uLsa] of this.ospfLsdb.entries()) {
      const edges: { to: string; cost: number }[] = [];
      for (const l of uLsa.links) {
        if (!l.neighborRouterId) continue;
        const vLsa = this.ospfLsdb.get(l.neighborRouterId);
        if (!vLsa || !vLsa.links.some((vl) => vl.neighborRouterId === u)) continue;
        edges.push({ to: l.neighborRouterId, cost: l.cost });
      }
      adj.set(u, edges);
    }

    // Dijkstra shortest path from selfId tracking first-hop routerId
    const dist = new Map<string, number>([[selfId, 0]]);
    const firstHop = new Map<string, string>();
    const visited = new Set<string>();
    const nodes = [...this.ospfLsdb.keys()];
    while (visited.size < nodes.length) {
      let u: string | null = null;
      let best = Infinity;
      for (const id of nodes) {
        if (visited.has(id)) continue;
        const d = dist.get(id) ?? Infinity;
        if (d < best) {
          best = d;
          u = id;
        }
      }
      if (u === null || best === Infinity) break;
      visited.add(u);
      for (const e of adj.get(u) ?? []) {
        const alt = best + e.cost;
        if (alt < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, alt);
          firstHop.set(e.to, u === selfId ? e.to : firstHop.get(u)!);
        }
      }
    }

    const connectedNets = new Set<string>();
    for (const iface of this.interfaces) {
      if (iface.operationalUp && iface.ip) {
        connectedNets.add(`${networkOf(iface.ip.addr, iface.ip.prefix)}/${iface.ip.prefix}`);
      }
    }

    const bestByNet = new Map<string, { dest: U32; prefix: number; via: U32; ifaceName: string; cost: number }>();
    for (const [rId, rCost] of dist.entries()) {
      if (rId === selfId) continue;
      const fhId = firstHop.get(rId);
      if (!fhId) continue;
      const nh = [...this.ospfNeighbors.values()].find(
        (n) => n.routerId === fhId && this.getInterface(n.ifaceName)?.operationalUp,
      );
      if (!nh) continue;
      const lsa = this.ospfLsdb.get(rId);
      if (!lsa) continue;
      for (const l of lsa.links) {
        const key = `${l.network}/${l.prefix}`;
        if (connectedNets.has(key)) continue;
        const totalCost = rCost + l.cost;
        const prev = bestByNet.get(key);
        if (!prev || totalCost < prev.cost) {
          bestByNet.set(key, {
            dest: l.network,
            prefix: l.prefix,
            via: nh.ip,
            ifaceName: nh.ifaceName,
            cost: totalCost,
          });
        }
      }
    }

    const nextRoutes = [...bestByNet.values()];
    const sig = (rs: typeof nextRoutes) =>
      rs.map((r) => `${r.dest}/${r.prefix}:${r.via}:${r.ifaceName}:${r.cost}`).sort().join('|');
    if (sig(nextRoutes) !== sig(this.ospfRoutes)) {
      this.ospfRoutes = nextRoutes;
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'ospf',
        action: 'ospf-spf',
        reason: `OSPF SPF installed ${nextRoutes.length} Area ${this.ospfArea} route(s)`,
      });
    } else {
      this.ospfRoutes = nextRoutes;
    }
  }

  lookupRoute(dst: U32): Route | null {
    const adOf = (kind: Route['kind']) =>
      kind === 'connected' ? 0 : kind === 'static' ? 1 : kind === 'ospf' ? 110 : 120;
    let best: Route | null = null;
    for (const r of this.routes()) {
      if (networkOf(dst, r.prefix) !== r.dest) continue;
      const iface = this.getInterface(r.ifaceName);
      if (!iface || !iface.operationalUp) continue;
      if (!best) {
        best = r;
        continue;
      }
      if (r.prefix > best.prefix) {
        best = r;
      } else if (r.prefix === best.prefix) {
        const rAd = adOf(r.kind);
        const bAd = adOf(best.kind);
        if (rAd < bAd || (rAd === bAd && (r.metric ?? 0) < (best.metric ?? 0))) {
          best = r;
        }
      }
    }
    return best;
  }

  setIp(ifaceName: string, addr: U32 | null, prefix = 24): string | null {
    const iface = this.getInterface(ifaceName);
    if (!iface) return `Cannot find device "${ifaceName}"`;
    if (addr !== null && (!Number.isInteger(prefix) || prefix < 0 || prefix > 32)) {
      return `Invalid prefix length /${prefix}`;
    }
    if (this.dhcpClientPort === ifaceName || this.dhcpRequest?.port === ifaceName) this.releaseDhcp(ifaceName);
    iface.ip = addr === null ? null : { addr, prefix };
    return null;
  }

  addIp(ifaceName: string, addr: U32, prefix: number): string | null {
    const iface = this.getInterface(ifaceName);
    if (!iface) return `Cannot find device "${ifaceName}"`;
    if (iface.ip && iface.ip.addr === addr && iface.ip.prefix === prefix)
      return 'RTNETLINK answers: File exists';
    if (iface.ip)
      return `One address per interface: remove ${ifaceName}'s current address first`;
    return this.setIp(ifaceName, addr, prefix);
  }

  delIp(ifaceName: string, addr: U32, prefix: number): string | null {
    const iface = this.getInterface(ifaceName);
    if (!iface) return `Cannot find device "${ifaceName}"`;
    if (!iface.ip || iface.ip.addr !== addr || iface.ip.prefix !== prefix)
      return 'RTNETLINK answers: Cannot assign requested address';
    return this.setIp(ifaceName, null);
  }

  addRoute(dest: U32, prefix: number, via: U32 | null, dev?: string): string | null {
    let ifaceName = dev ?? null;
    if (ifaceName && !this.getInterface(ifaceName)) return `Cannot find device "${ifaceName}"`;
    if (!ifaceName) {
      if (via === null) return 'Error: either "via" or "dev" is required.';
      const r = this.lookupRoute(via);
      if (!r || r.kind !== 'connected') return 'Error: Nexthop has invalid gateway.';
      ifaceName = r.ifaceName;
    }
    const netDest = networkOf(dest, prefix);
    if (this.staticRoutes.some((r) => r.dest === netDest && r.prefix === prefix))
      return 'RTNETLINK answers: File exists';
    this.staticRoutes.push({ dest: netDest, prefix, via, ifaceName, kind: 'static' });
    return null;
  }

  delRoute(dest: U32, prefix: number): string | null {
    const netDest = networkOf(dest, prefix);
    const i = this.staticRoutes.findIndex((r) => r.dest === netDest && r.prefix === prefix);
    if (i < 0) return 'RTNETLINK answers: No such process';
    this.staticRoutes.splice(i, 1);
    return null;
  }

  sendEcho(dst: U32, id: number, seq: number, ttl = DEFAULT_TTL): string | null {
    return this.sendL4(dst, { kind: 'icmp', msg: { type: 'echo-request', id, seq } }, { ttl });
  }

  sendIcmp(dst: U32, msg: IcmpMessage, opts: { ttl?: number; srcOverride?: U32 } = {}): string | null {
    return this.sendL4(dst, { kind: 'icmp', msg }, opts);
  }

  sendL4(dst: U32, l4: L4, opts: { ttl?: number; srcOverride?: U32 } = {}): string | null {
    if (this.hasIp(dst)) {
      const pkt: Ipv4Packet = {
        kind: 'ipv4',
        src: opts.srcOverride ?? dst,
        dst,
        ttl: opts.ttl ?? DEFAULT_TTL,
        l4,
      };
      this.network.scheduler.schedule(1, () => this.deliverLocal(pkt));
      return null;
    }
    const route = this.lookupRoute(dst);
    if (!route) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'ipv4',
        action: 'route-miss',
        dstIp: ipToString(dst),
        reason: `no usable route to ${ipToString(dst)}`,
      });
      return 'Network is unreachable';
    }
    const iface = this.getInterface(route.ifaceName)!;
    const src = opts.srcOverride ?? iface.ip?.addr;
    if (src === undefined) return 'Network is unreachable';
    let pkt: Ipv4Packet = { kind: 'ipv4', src, dst, ttl: opts.ttl ?? DEFAULT_TTL, l4 };

    const now = this.network.now;
    const proc = this.ct.process(pkt, now);
    pkt = proc.pkt;
    const res = this.fw.evaluate('output', pkt, { oif: route.ifaceName, ctState: proc.state });
    this.logFw(res, pkt);
    if (res.verdict !== 'accept') {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: route.ifaceName,
        protocol: 'ipv4',
        action: 'drop',
        correlationId: correlationOf(pkt),
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        ttl: pkt.ttl,
        reason: `dropped by output firewall (${res.verdict})`,
      });
      return 'Operation not permitted';
    }

    if (proc.dir === 'none' && proc.state === 'new') {
      const origTuple = tupleOf(pkt);
      const nr = this.fw.evalNat('postrouting', pkt, { oif: route.ifaceName, ctState: 'new' });
      if (nr) pkt = this.applySnat(pkt, nr.action, iface);
      const trans = tupleOf(pkt);
      if (origTuple && trans) this.ct.confirm(origTuple, trans, now);
    }
    this.routePacket(pkt, route);
    return null;
  }

  private sendOspf(iface: NetInterface, src: U32, ospf: OspfIpv4Packet['ospf']): void {
    const pkt: OspfIpv4Packet = { kind: 'ipv4', src, dst: OSPF_ALL_ROUTERS, ttl: 1, protocol: 89, ospf };
    const result = this.fw.evaluate('output', pkt, { oif: iface.name, ctState: 'new' });
    this.logFw(result, pkt);
    if (result.verdict !== 'accept') return;
    if (ospf.kind === 'ospf-hello') {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iface.name,
        protocol: 'ospf',
        action: 'ospf-hello',
        srcIp: ipToString(src),
        dstIp: ipToString(pkt.dst),
        srcMac: iface.mac,
        dstMac: OSPF_ALL_ROUTERS_MAC,
        ipProtocol: pkt.protocol,
        ttl: pkt.ttl,
        reason: `OSPF Hello looks for routers in area ${ospf.area} on this link.`,
      });
    }
    iface.send({ srcMac: iface.mac, dstMac: OSPF_ALL_ROUTERS_MAC, payload: pkt });
  }

  private sendLanUdp(
    iface: NetInterface, srcIp: U32, srcPort: number, dstPort: number, app: AppData,
    dst = BROADCAST_IP, dstMac = BROADCAST_MAC, ttl = DEFAULT_TTL,
  ): boolean {
    if (!iface.operationalUp) return false;
    const pkt: Ipv4Packet = {
      kind: 'ipv4',
      src: srcIp,
      dst,
      ttl,
      l4: { kind: 'udp', srcPort, dstPort, app },
    };
    const res = this.fw.evaluate('output', pkt, { oif: iface.name, ctState: 'new' });
    this.logFw(res, pkt);
    if (res.verdict !== 'accept') return false;
    iface.send({ srcMac: iface.mac, dstMac, payload: pkt });
    return true;
  }

  sendDhcpClient(iface: NetInterface, app: DhcpApp): boolean {
    return this.sendLanUdp(iface, 0, 68, 67, app);
  }

  tcpListening(port: number): boolean {
    return (
      this.services.tcp.has(port) ||
      this.ncTcp.has(port) ||
      (this.httpServer?.enabled === true && this.httpServer.port === port)
    );
  }

  udpListening(port: number): boolean {
    return (
      this.services.udp.has(port) ||
      this.ncUdp.has(port) ||
      (port === 53 && this.dnsServer?.enabled === true) ||
      (port === 520 && this.ripEnabled)
    );
  }

  openTcp(
    dst: U32,
    port: number,
    onEvent: (ev: TcpSessionEvent) => void,
  ): { srcPort: number; close: () => void; error: string | null } {
    const srcPort = ++this.ephemeralPort;
    const key = `${srcPort}|${dst}|${port}`;
    this.tcpSessions.set(key, onEvent);
    const close = () => this.tcpSessions.delete(key);
    const err = this.sendL4(dst, {
      kind: 'tcp',
      srcPort,
      dstPort: port,
      syn: true,
      ack: false,
      rst: false,
      fin: false,
    });
    if (err) {
      close();
      return { srcPort, close, error: err };
    }
    return { srcPort, close, error: null };
  }

  connectTcp(dst: U32, port: number, timeoutMs: number, cb: (r: SocketResult) => void): string | null {
    let finished = false;
    const finish = (r: SocketResult) => {
      if (finished) return;
      finished = true;
      conn.close();
      cb(r);
    };
    const conn = this.openTcp(dst, port, (ev) => {
      if (ev.type === 'open') finish('open');
      else if (ev.type === 'refused') finish('refused');
      else if (ev.type === 'unreachable') finish('unreachable');
    });
    if (conn.error) return conn.error;
    this.network.scheduler.schedule(timeoutMs, () => finish('timeout'));
    return null;
  }

  probeUdp(dst: U32, port: number, timeoutMs: number, cb: (r: SocketResult) => void): string | null {
    const srcPort = ++this.ephemeralPort;
    const key = `${srcPort}|${dst}|${port}`;
    let finished = false;
    const finish = (r: SocketResult) => {
      if (finished) return;
      finished = true;
      this.udpSessions.delete(key);
      cb(r);
    };
    this.udpSessions.set(key, finish);
    const err = this.sendL4(dst, { kind: 'udp', srcPort, dstPort: port });
    if (err) {
      this.udpSessions.delete(key);
      return err;
    }
    this.network.scheduler.schedule(timeoutMs, () => finish('open'));
    return null;
  }

  httpGet(
    dst: U32,
    port: number,
    path: string,
    host: string,
    timeoutMs: number,
    cb: (
      res:
        | { ok: true; status: number; reason: string; body: string }
        | { ok: false; error: 'refused' | 'timeout' | 'unreachable' | 'empty' | string },
    ) => void,
    onConnect?: () => void,
  ): string | null {
    let finished = false;
    let connected = false;
    const finish = (res: Parameters<typeof cb>[0]) => {
      if (finished) return;
      finished = true;
      conn.close();
      cb(res);
    };
    const conn = this.openTcp(dst, port, (ev) => {
      if (ev.type === 'open') {
        connected = true;
        onConnect?.();
        this.sendL4(dst, {
          kind: 'tcp',
          srcPort: conn.srcPort,
          dstPort: port,
          syn: false,
          ack: true,
          rst: false,
          fin: false,
          app: { kind: 'http-request', method: 'GET', path, host },
        });
      } else if (ev.type === 'data' && ev.app.kind === 'http-response') {
        finish({ ok: true, status: ev.app.status, reason: ev.app.reason, body: ev.app.body });
      } else if (ev.type === 'refused') {
        finish({ ok: false, error: 'refused' });
      } else if (ev.type === 'unreachable') {
        finish({ ok: false, error: 'unreachable' });
      }
    });
    if (conn.error) return conn.error;
    this.network.scheduler.schedule(timeoutMs, () =>
      finish({ ok: false, error: connected ? 'empty' : 'timeout' }),
    );
    return null;
  }

  resolveDns(name: string, server: U32, cb: (r: DnsResult) => void): void {
    const qid = ++this.dnsQidSeq;
    const srcPort = ++this.ephemeralPort;
    const sessKey = `${srcPort}|${server}|53`;
    let finished = false;
    const finish = (r: DnsResult) => {
      if (finished) return;
      finished = true;
      this.dnsPending.delete(qid);
      this.udpSessions.delete(sessKey);
      cb(r);
    };
    this.dnsPending.set(qid, { finish });
    this.udpSessions.set(sessKey, (r) => finish(r === 'refused' ? 'refused' : 'timeout'));
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      protocol: 'dns',
      action: 'dns-query',
      dstIp: ipToString(server),
      reason: `query A ${normalizeName(name)} -> ${ipToString(server)}`,
    });
    const err = this.sendL4(server, {
      kind: 'udp',
      srcPort,
      dstPort: 53,
      app: { kind: 'dns-query', qid, qname: normalizeName(name) },
    });
    if (err) {
      finish('timeout');
      return;
    }
    this.network.scheduler.schedule(DNS_TIMEOUT_MS, () => finish('timeout'));
  }

  receiveFrame(iface: NetInterface, frame: EthernetFrame): void {
    if (!iface.up) return;
    if (frame.payload.kind === 'bpdu') return;
    let targetIface = iface;
    if (frame.vlanTag !== undefined) {
      const sub = this.interfaces.find((i) => i.parent === iface && i.vlanId === frame.vlanTag);
      if (!sub || !sub.up) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'ethernet',
          action: 'drop',
          srcMac: frame.srcMac,
          dstMac: frame.dstMac,
          vlan: frame.vlanTag,
          reason: `no active 802.1Q subinterface for VLAN ${frame.vlanTag} on ${iface.name}`,
        });
        return;
      }
      targetIface = sub;
    }
    if (frame.payload.kind === 'arp') {
      this.handleArp(targetIface, frame.payload);
      return;
    }
    if (frame.payload.kind === 'ipv6') {
      const pkt = frame.payload;
      const accepted = isIpv6Multicast(pkt.dst)
        ? pkt.icmpv6.type === 'ndp-ns' &&
          pkt.dst === solicitedNodeMulticast(pkt.icmpv6.target) &&
          frame.dstMac === ipv6MulticastMac(pkt.dst)
        : frame.dstMac === targetIface.mac;
      if (accepted) this.handleIpv6(pkt, targetIface);
      return;
    }
    if ('ospf' in frame.payload) {
      const pkt = frame.payload;
      if (!this.ospfEnabled || !targetIface.ip || pkt.protocol !== 89 ||
        pkt.ttl !== 1 || pkt.dst !== OSPF_ALL_ROUTERS || frame.dstMac !== OSPF_ALL_ROUTERS_MAC ||
        networkOf(pkt.src, targetIface.ip.prefix) !== networkOf(targetIface.ip.addr, targetIface.ip.prefix)) return;
      const result = this.fw.evaluate('input', pkt, { iif: targetIface.name, ctState: 'new' });
      this.logFw(result, pkt);
      if (result.verdict !== 'accept') return;
      if (pkt.ospf.kind === 'ospf-hello') this.handleOspfHello(pkt.ospf, targetIface.name, pkt.src);
      else this.handleOspfLsa(pkt.ospf, targetIface.name);
      return;
    }
    if (frame.dstMac === RIP_MULTICAST_MAC && frame.payload.dst === RIP_MULTICAST_IP) {
      const pkt = frame.payload;
      const udp = pkt.l4;
      if (!this.ripEnabled || !targetIface.ip || udp.kind !== 'udp' || udp.srcPort !== 520 ||
        udp.dstPort !== 520 || udp.app?.kind !== 'rip' ||
        networkOf(pkt.src, targetIface.ip.prefix) !== networkOf(targetIface.ip.addr, targetIface.ip.prefix)) return;
      const result = this.fw.evaluate('input', pkt, { iif: targetIface.name, ctState: 'new' });
      this.logFw(result, pkt);
      if (result.verdict === 'accept') this.handleRip(udp.app, targetIface.name, pkt.src);
      return;
    }
    if (frame.dstMac !== targetIface.mac && frame.dstMac !== BROADCAST_MAC) return;
    this.handleIp(frame.payload, targetIface.name);
  }

  private handleIp(pktIn: Ipv4Packet, iif: string): void {
    if (pktIn.dst === BROADCAST_IP) {
      const res = this.fw.evaluate('input', pktIn, { iif, ctState: 'new' });
      this.logFw(res, pktIn);
      if (res.verdict !== 'accept') return;
      this.deliverBroadcast(pktIn, iif);
      return;
    }

    const now = this.network.now;
    const proc = this.ct.process(pktIn, now);
    let pkt = proc.pkt;
    const ctState = proc.state;
    const origTuple = proc.dir === 'none' ? tupleOf(pkt) : null;
    if (
      proc.dir === 'reply' &&
      proc.entry &&
      (proc.entry.orig.srcIp !== proc.entry.trans.srcIp ||
        proc.entry.orig.srcPort !== proc.entry.trans.srcPort)
    ) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'nat',
        action: 'nat-reply',
        correlationId: correlationOf(pkt),
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        reason: `NAT/PAT reverse-translated reply to ${ipToString(pkt.dst)}`,
      });
    }

    if (proc.dir === 'none' && ctState === 'new') {
      const nr = this.fw.evalNat('prerouting', pkt, { iif, ctState });
      if (nr && nr.action.type === 'dnat') pkt = this.applyDnat(pkt, nr.action.addr, nr.action.port);
    }

    if (this.hasIp(pkt.dst)) {
      const res = this.fw.evaluate('input', pkt, { iif, ctState });
      this.logFw(res, pkt);
      if (res.verdict === 'drop') return;
      if (res.verdict === 'reject') {
        this.rejectPacket(pkt);
        return;
      }
      if (origTuple) {
        const t = tupleOf(pkt);
        if (t) this.ct.confirm(origTuple, t, now);
      }
      if (pkt.l4.kind === 'udp' && pkt.l4.dstPort === 67 && pkt.l4.app?.kind === 'dhcp' &&
        pkt.l4.app.op === 'release' && pkt.l4.app.yourIp === pkt.src) {
        this.handleDhcpServer(pkt.l4.app, iif);
      } else {
        this.deliverLocal(pkt);
      }
      return;
    }

    if (!this.forwarding) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'ipv4',
        action: 'drop',
        correlationId: correlationOf(pkt),
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        ttl: pkt.ttl,
        reason: 'IP forwarding disabled on non-router device',
      });
      return;
    }

    const ttl = pkt.ttl - 1;
    if (ttl <= 0) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'icmp',
        action: 'ttl-exceeded',
        correlationId: correlationOf(pkt),
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        ttl: 0,
        reason: 'TTL expired at router',
      });
      if (!isIcmpError(pkt)) this.sendIcmp(pkt.src, { type: 'time-exceeded', original: refOf(pkt) });
      return;
    }

    pkt = { ...pkt, ttl };
    const route = this.lookupRoute(pkt.dst);
    if (!route) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'ipv4',
        action: 'route-miss',
        correlationId: correlationOf(pkt),
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        ttl: pkt.ttl,
        reason: `no usable route to ${ipToString(pkt.dst)}`,
      });
      if (!isIcmpError(pkt)) {
        this.sendIcmp(pkt.src, { type: 'dest-unreachable', code: 'net', original: refOf(pkt) });
      }
      return;
    }

    const res = this.fw.evaluate('forward', pkt, { iif, oif: route.ifaceName, ctState });
    this.logFw(res, pkt);
    if (res.verdict === 'drop') return;
    if (res.verdict === 'reject') {
      this.rejectPacket(pkt);
      return;
    }
    if (proc.dir === 'none' && ctState === 'new') {
      const nr = this.fw.evalNat('postrouting', pkt, { iif, oif: route.ifaceName, ctState });
      if (nr) pkt = this.applySnat(pkt, nr.action, this.getInterface(route.ifaceName)!);
      const trans = tupleOf(pkt);
      if (origTuple && trans) this.ct.confirm(origTuple, trans, now);
    }

    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: route.ifaceName,
      protocol: 'ipv4',
      action: 'forward',
      correlationId: correlationOf(pkt),
      srcIp: ipToString(pkt.src),
      dstIp: ipToString(pkt.dst),
      ttl: pkt.ttl,
      reason: `forwarded via ${route.ifaceName} (${route.kind}/${route.prefix})`,
    });
    this.routePacket(pkt, route);
  }

  private deliverBroadcast(pkt: Ipv4Packet, iif: string): void {
    const l4 = pkt.l4;
    if (l4.kind !== 'udp' || !l4.app) return;
    if (l4.app.kind === 'dhcp') {
      if (l4.dstPort === 67) this.handleDhcpServer(l4.app, iif);
      else if (l4.dstPort === 68) for (const h of [...this.dhcpListeners]) h(l4.app);
      return;
    }
    if (l4.app.kind === 'rip' && l4.dstPort === 520 && this.ripEnabled) {
      this.handleRip(l4.app, iif, pkt.src);
      return;
    }
  }

  private handleDhcpServer(app: DhcpApp, iif: string): void {
    const cfg = this.dhcpServer;
    if (!cfg?.enabled) return;
    const iface = this.getInterface(iif);
    if (!iface?.ip) return;
    if (app.op === 'release') {
      if (app.serverIp !== iface.ip.addr || cfg.leases.get(app.clientMac) !== app.yourIp) return;
      cfg.leases.delete(app.clientMac);
      this.network.emitTrace({
        deviceId: this.id, deviceName: this.name, iface: iif, protocol: 'dhcp', action: 'dhcp-release',
        srcMac: app.clientMac, srcPort: 68, dstPort: 67, reason: 'DHCP server returned the released address to the pool.',
      });
    } else if (app.op === 'discover') {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'dhcp',
        action: 'dhcp-discover',
        srcMac: app.clientMac,
        reason: `DHCPDISCOVER from ${app.clientMac}`,
      });
      const lease = this.allocLease(cfg, app.clientMac);
      if (lease === null) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iif,
          protocol: 'dhcp',
          action: 'drop',
          dstMac: app.clientMac,
          reason: 'DHCP pool exhausted',
        });
        return;
      }
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'dhcp',
        action: 'dhcp-offer',
        dstIp: ipToString(lease),
        dstMac: app.clientMac,
        reason: `DHCPOFFER ${ipToString(lease)}/${iface.ip.prefix} to ${app.clientMac}`,
      });
      this.sendLanUdp(iface, iface.ip.addr, 67, 68, {
        kind: 'dhcp',
        op: 'offer',
        xid: app.xid,
        clientMac: app.clientMac,
        yourIp: lease,
        prefix: iface.ip.prefix,
        router: cfg.router,
        dns: cfg.dns,
        serverIp: iface.ip.addr,
      });
    } else if (app.op === 'request' && app.yourIp !== undefined) {
      const requested = app.yourIp >>> 0;
      if (app.serverIp !== iface.ip.addr) return;
      const inRange = requested >= (cfg.rangeStart >>> 0) && requested <= (cfg.rangeEnd >>> 0);
      const isServerIp = this.myIps().some((m) => (m >>> 0) === requested);
      const leasedToOther = [...cfg.leases.entries()].some(
        ([mac, ipVal]) => (ipVal >>> 0) === requested && mac !== app.clientMac,
      );
      if (!inRange || isServerIp || leasedToOther) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iif,
          protocol: 'dhcp',
          action: 'drop',
          srcMac: app.clientMac,
          dstIp: ipToString(requested),
          reason: `DHCPREQUEST rejected for unavailable IP ${ipToString(requested)}`,
        });
        return;
      }
      cfg.leases.set(app.clientMac, requested);
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iif,
        protocol: 'dhcp',
        action: 'dhcp-ack',
        dstIp: ipToString(requested),
        dstMac: app.clientMac,
        reason: `DHCPACK ${ipToString(requested)}/${iface.ip.prefix} leased to ${app.clientMac}`,
      });
      this.sendLanUdp(iface, iface.ip.addr, 67, 68, {
        kind: 'dhcp',
        op: 'ack',
        xid: app.xid,
        clientMac: app.clientMac,
        yourIp: requested,
        prefix: iface.ip.prefix,
        router: cfg.router,
        dns: cfg.dns,
        serverIp: iface.ip.addr,
      });
    }
  }

  private allocLease(cfg: DhcpServerConfig, mac: string): U32 | null {
    const existing = cfg.leases.get(mac);
    if (existing !== undefined) return existing;
    const taken = new Set([...cfg.leases.values(), ...this.myIps()]);
    for (let ip = cfg.rangeStart; ip <= cfg.rangeEnd; ip++) {
      if (!taken.has(ip >>> 0)) return ip >>> 0;
    }
    return null;
  }

  private applyDnat(pkt: Ipv4Packet, addr: U32, port?: number): Ipv4Packet {
    const l4 = pkt.l4;
    if ((l4.kind === 'tcp' || l4.kind === 'udp') && port !== undefined) {
      return { ...pkt, dst: addr, l4: { ...l4, dstPort: port } };
    }
    return { ...pkt, dst: addr };
  }

  private applySnat(
    pkt: Ipv4Packet,
    action: { type: 'masquerade' } | { type: 'snat'; addr: U32 } | { type: 'dnat'; addr: U32; port?: number },
    oiface: NetInterface,
  ): Ipv4Packet {
    if (action.type === 'dnat') return pkt;
    const newSrc = action.type === 'masquerade' ? oiface.ip?.addr : action.addr;
    if (newSrc === undefined) return pkt;
    let outPkt: Ipv4Packet = { ...pkt, src: newSrc };
    if (newSrc !== pkt.src && (outPkt.l4.kind === 'tcp' || outPkt.l4.kind === 'udp')) {
      const l4 = outPkt.l4;
      const conflict = this.ct
        .list(this.network.now)
        .some(
          (e) =>
            e.trans.proto === l4.kind &&
            e.trans.srcIp === newSrc &&
            e.trans.srcPort === l4.srcPort &&
            e.trans.dstIp === outPkt.dst &&
            e.trans.dstPort === l4.dstPort,
        );
      if (conflict) {
        const mappedPort = 50000 + (++this.natPortSeq % 14000);
        outPkt = { ...outPkt, l4: { ...l4, srcPort: mappedPort } };
      }
    }
    const l4Proto =
      pkt.l4.kind === 'icmp' ? 1 : pkt.l4.kind === 'tcp' ? 6 : pkt.l4.kind === 'udp' ? 17 : undefined;
    const srcPort = pkt.l4.kind === 'tcp' || pkt.l4.kind === 'udp' ? pkt.l4.srcPort : undefined;
    const dstPort = pkt.l4.kind === 'tcp' || pkt.l4.kind === 'udp' ? pkt.l4.dstPort : undefined;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: oiface.name,
      protocol: 'nat',
      action: 'nat-snat',
      correlationId: correlationOf(pkt),
      srcIp: ipToString(pkt.src),
      translatedSrcIp: ipToString(newSrc),
      dstIp: ipToString(outPkt.dst),
      ...(l4Proto !== undefined ? { ipProtocol: l4Proto } : {}),
      ...(srcPort !== undefined ? { srcPort } : {}),
      ...(dstPort !== undefined ? { dstPort } : {}),
      reason: `NAT/PAT translated ${ipToString(pkt.src)} -> ${ipToString(newSrc)} on ${oiface.name}`,
    });
    return outPkt;
  }

  addAclRule(opts: {
    verdict: 'accept' | 'drop';
    proto?: 'icmp' | 'tcp' | 'udp';
    srcNet?: { addr: U32; prefix: number };
    dstNet?: { addr: U32; prefix: number };
    dport?: number;
    iif?: string;
    oif?: string;
  }): number {
    this.fw.tables.filter = true;
    const curPolicy = this.fw.filter.forward.declared ? this.fw.filter.forward.policy : 'accept';
    this.fw.declareFilter('forward', 'forward', curPolicy);
    const match: RuleMatch = {
      ...(opts.proto ? { proto: opts.proto } : {}),
      ...(opts.srcNet ? { srcNet: opts.srcNet } : {}),
      ...(opts.dstNet ? { dstNet: opts.dstNet } : {}),
      ...(opts.dport !== undefined ? { dport: { from: opts.dport, to: opts.dport } } : {}),
      ...(opts.iif ? { iif: opts.iif } : {}),
      ...(opts.oif ? { oif: opts.oif } : {}),
    };
    return this.fw.addFilterRule('forward', match, opts.verdict);
  }

  enableNatOverload(outIfaceName: string, srcNet?: { addr: U32; prefix: number }): string | null {
    if (!this.getInterface(outIfaceName)) {
      return `Invalid outside interface "${outIfaceName}"`;
    }
    this.fw.tables.nat = true;
    this.fw.declareNat('postrouting', 'postrouting');
    const dup = this.fw.nat.postrouting.rules.some(
      (r) =>
        r.action.type === 'masquerade' &&
        r.match.oif === outIfaceName &&
        r.match.srcNet?.addr === srcNet?.addr &&
        r.match.srcNet?.prefix === srcNet?.prefix,
    );
    if (!dup) {
      this.fw.addNatRule(
        'postrouting',
        { oif: outIfaceName, ...(srcNet ? { srcNet } : {}) },
        { type: 'masquerade' },
      );
    }
    return null;
  }

  disableNatOverload(outIfaceName: string): void {
    this.fw.nat.postrouting.rules = this.fw.nat.postrouting.rules.filter(
      (r) => !(r.action.type === 'masquerade' && r.match.oif === outIfaceName),
    );
  }

  getNatTranslations(): CtEntry[] {
    return this.ct
      .list(this.network.now)
      .filter(
        (e) =>
          e.orig.srcIp !== e.trans.srcIp ||
          e.orig.dstIp !== e.trans.dstIp ||
          e.orig.srcPort !== e.trans.srcPort,
      );
  }

  private rejectPacket(pkt: Ipv4Packet): void {
    if (isIcmpError(pkt)) return;
    this.sendIcmp(pkt.src, { type: 'dest-unreachable', code: 'port', original: refOf(pkt) });
  }

  private logFw(res: EvalResult, pkt: Ipv4Packet | OspfIpv4Packet): void {
    if (!res.filtered) return;
    const ruleDesc = res.rule ? filterRuleText(res.rule) : `policy ${res.verdict}`;
    this.fwLog.unshift({
      t: this.network.now,
      hook: res.hook,
      verdict: res.verdict,
      rule: ruleDesc,
      pkt: summarizePacket(pkt),
    });
    if (this.fwLog.length > FW_LOG_MAX) this.fwLog.length = FW_LOG_MAX;
    if (res.verdict !== 'accept') {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'firewall',
        action: 'acl-deny',
        ...('l4' in pkt
          ? {
              correlationId: correlationOf(pkt),
              ...(pkt.l4.kind !== 'icmp' ? { srcPort: pkt.l4.srcPort, dstPort: pkt.l4.dstPort } : {}),
            }
          : { ipProtocol: pkt.protocol }),
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        ttl: pkt.ttl,
        reason: `Firewall ${res.verdict} (${res.hook}): ${ruleDesc}`,
      });
      this.network.onFwDrop?.(this.id);
    }
  }

  private routePacket(pkt: Ipv4Packet, route: Route): void {
    const iface = this.getInterface(route.ifaceName)!;
    const nextHop = route.via ?? pkt.dst;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iface.name,
      protocol: 'ipv4',
      action: 'route-match',
      correlationId: correlationOf(pkt),
      srcIp: ipToString(pkt.src),
      dstIp: ipToString(pkt.dst),
      ttl: pkt.ttl,
      reason: `selected ${route.kind} /${route.prefix} via ${ipToString(nextHop)} on ${iface.name}`,
    });
    this.resolveAndSend(iface, nextHop, pkt);
  }

  private resolveAndSend(iface: NetInterface, nextHop: U32, pkt: Ipv4Packet): void {
    const cached = this.arpTable.get(nextHop);
    if (cached && cached.ifaceName === iface.name) {
      if (this.network.now - cached.at < this.arpTimeoutMs) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'arp',
          action: 'arp-hit',
          correlationId: correlationOf(pkt),
          dstIp: ipToString(nextHop),
          srcMac: iface.mac,
          dstMac: cached.mac,
          reason: `ARP cache hit for ${ipToString(nextHop)} -> ${cached.mac}`,
        });
        iface.send({ srcMac: iface.mac, dstMac: cached.mac, payload: pkt });
        return;
      }
      this.arpTable.delete(nextHop);
    }

    const pending = this.pendingArp.get(nextHop);
    if (pending) {
      pending.queue.push(pkt);
      return;
    }
    const entry: PendingArp = { iface, queue: [pkt], tries: 1, timer: null };
    this.pendingArp.set(nextHop, entry);
    this.sendArpRequest(iface, nextHop, correlationOf(pkt));
    entry.timer = this.network.scheduler.schedule(ARP_RETRY_MS, () => this.arpRetry(nextHop, entry));
  }

  private arpRetry(nextHop: U32, entry: PendingArp): void {
    if (entry.tries >= ARP_MAX_TRIES) {
      this.pendingArp.delete(nextHop);
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: entry.iface.name,
        protocol: 'arp',
        action: 'arp-timeout',
        dstIp: ipToString(nextHop),
        reason: `ARP failed after ${ARP_MAX_TRIES} tries for ${ipToString(nextHop)}`,
      });
      for (const pkt of entry.queue) this.failDelivery(pkt);
      return;
    }
    entry.tries++;
    this.sendArpRequest(entry.iface, nextHop);
    entry.timer = this.network.scheduler.schedule(ARP_RETRY_MS, () => this.arpRetry(nextHop, entry));
  }

  private failDelivery(pkt: Ipv4Packet): void {
    if (this.hasIp(pkt.src)) {
      const ref = refOf(pkt);
      if (ref.icmpId !== null) {
        this.icmpListeners.get(ref.icmpId)?.({
          type: 'send-error',
          seq: ref.icmpSeq,
          message: 'Destination Host Unreachable',
        });
      } else if (ref.proto === 'tcp' || ref.proto === 'udp') {
        this.notifySocket(ref, 'unreachable');
      }
    } else if (!isIcmpError(pkt)) {
      this.sendIcmp(pkt.src, { type: 'dest-unreachable', code: 'host', original: refOf(pkt) });
    }
  }

  private sendArpRequest(iface: NetInterface, targetIp: U32, correlationId?: string): void {
    if (!iface.ip) return;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iface.name,
      protocol: 'arp',
      action: 'arp-request',
      correlationId,
      srcIp: ipToString(iface.ip.addr),
      dstIp: ipToString(targetIp),
      srcMac: iface.mac,
      dstMac: BROADCAST_MAC,
      reason: `who-has ${ipToString(targetIp)} tell ${ipToString(iface.ip.addr)}`,
    });
    iface.send({
      srcMac: iface.mac,
      dstMac: BROADCAST_MAC,
      payload: {
        kind: 'arp',
        op: 'request',
        senderIp: iface.ip.addr,
        senderMac: iface.mac,
        targetIp,
        targetMac: null,
      },
    });
  }

  private handleArp(iface: NetInterface, arp: ArpPayload): void {
    if (arp.op === 'request') {
      if (iface.ip && arp.targetIp === iface.ip.addr) {
        this.arpTable.set(arp.senderIp, { mac: arp.senderMac, ifaceName: iface.name, at: this.network.now });
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'arp',
          action: 'arp-reply',
          srcIp: ipToString(iface.ip.addr),
          dstIp: ipToString(arp.senderIp),
          srcMac: iface.mac,
          dstMac: arp.senderMac,
          reason: `${ipToString(iface.ip.addr)} is-at ${iface.mac}`,
        });
        iface.send({
          srcMac: iface.mac,
          dstMac: arp.senderMac,
          payload: {
            kind: 'arp',
            op: 'reply',
            senderIp: iface.ip.addr,
            senderMac: iface.mac,
            targetIp: arp.senderIp,
            targetMac: arp.senderMac,
          },
        });
      }
      return;
    }
    this.arpTable.set(arp.senderIp, { mac: arp.senderMac, ifaceName: iface.name, at: this.network.now });
    const pending = this.pendingArp.get(arp.senderIp);
    if (pending) {
      if (pending.timer) this.network.scheduler.cancel(pending.timer);
      this.pendingArp.delete(arp.senderIp);
      for (const pkt of pending.queue) {
        pending.iface.send({ srcMac: pending.iface.mac, dstMac: arp.senderMac, payload: pkt });
      }
    }
  }

  private deliverLocal(pkt: Ipv4Packet): void {
    const l4 = pkt.l4;
    if (l4.kind === 'tcp') {
      this.handleTcp(pkt, l4);
      return;
    }
    if (l4.kind === 'udp') {
      this.handleUdp(pkt, l4);
      return;
    }
    const msg = l4.msg;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      protocol: 'icmp',
      action: `deliver-${msg.type}`,
      correlationId: correlationOf(pkt),
      srcIp: ipToString(pkt.src),
      dstIp: ipToString(pkt.dst),
      ttl: pkt.ttl,
      reason: `local delivery of ICMP ${msg.type} from ${ipToString(pkt.src)}`,
    });
    switch (msg.type) {
      case 'echo-request':
        this.sendIcmp(
          pkt.src,
          { type: 'echo-reply', id: msg.id, seq: msg.seq },
          { srcOverride: this.hasIp(pkt.dst) ? pkt.dst : undefined },
        );
        break;
      case 'echo-reply':
        this.icmpListeners.get(msg.id)?.({ type: 'reply', from: pkt.src, seq: msg.seq, ttl: pkt.ttl });
        break;
      case 'time-exceeded':
        if (msg.original.icmpId !== null) {
          this.icmpListeners.get(msg.original.icmpId)?.({
            type: 'time-exceeded',
            from: pkt.src,
            seq: msg.original.icmpSeq,
          });
        }
        break;
      case 'dest-unreachable':
        if (msg.original.proto === 'icmp' && msg.original.icmpId !== null) {
          this.icmpListeners.get(msg.original.icmpId)?.({
            type: 'unreachable',
            from: pkt.src,
            seq: msg.original.icmpSeq,
            code: msg.code,
          });
        } else if (msg.original.proto === 'tcp' || msg.original.proto === 'udp') {
          this.notifySocket(msg.original, msg.code === 'port' ? 'refused' : 'unreachable');
        }
        break;
    }
  }

  private handleUdp(pkt: Ipv4Packet, dgram: UdpDatagram): void {
    const app = dgram.app;
    if (app?.kind === 'dns-query' && dgram.dstPort === 53 && this.dnsServer?.enabled) {
      const addr = this.dnsServer.records.get(normalizeName(app.qname)) ?? null;
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'dns',
        action: addr !== null ? 'dns-answer' : 'dns-nxdomain',
        srcIp: ipToString(pkt.src),
        dstIp: addr !== null ? ipToString(addr) : undefined,
        reason:
          addr !== null
            ? `${app.qname} resolved to ${ipToString(addr)}`
            : `NXDOMAIN for ${app.qname}`,
      });
      this.sendL4(
        pkt.src,
        {
          kind: 'udp',
          srcPort: 53,
          dstPort: dgram.srcPort,
          app: { kind: 'dns-answer', qid: app.qid, qname: app.qname, addr },
        },
        { srcOverride: this.hasIp(pkt.dst) ? pkt.dst : undefined },
      );
      return;
    }
    if (app?.kind === 'dns-answer') {
      const pending = this.dnsPending.get(app.qid);
      if (pending) {
        pending.finish(app.addr);
        return;
      }
    }
    if (this.udpListening(dgram.dstPort)) {
      this.ncUdp.get(dgram.dstPort)?.(
        `Received UDP datagram from ${ipToString(pkt.src)}:${dgram.srcPort}`,
      );
      return;
    }
    this.sendIcmp(pkt.src, { type: 'dest-unreachable', code: 'port', original: refOf(pkt) });
  }

  private handleTcp(pkt: Ipv4Packet, seg: TcpSegment): void {
    const sessionKey = `${seg.dstPort}|${pkt.src}|${seg.srcPort}`;
    if (seg.app) {
      const session = this.tcpSessions.get(sessionKey);
      if (session) {
        session({ type: 'data', app: seg.app });
        return;
      }
      this.handleServerTcpData(pkt, seg);
      return;
    }

    const reply = (flags: Partial<Pick<TcpSegment, 'syn' | 'ack' | 'rst'>>) => {
      this.sendL4(
        pkt.src,
        {
          kind: 'tcp',
          srcPort: seg.dstPort,
          dstPort: seg.srcPort,
          syn: false,
          ack: false,
          rst: false,
          fin: false,
          ...flags,
        },
        { srcOverride: this.hasIp(pkt.dst) ? pkt.dst : undefined },
      );
    };

    if (seg.syn && !seg.ack) {
      if (this.tcpListening(seg.dstPort)) {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          protocol: 'tcp',
          action: 'tcp-syn-ack',
          srcIp: ipToString(pkt.src),
          dstIp: ipToString(pkt.dst),
          reason: `TCP :${seg.dstPort} accepted SYN from ${ipToString(pkt.src)}:${seg.srcPort}`,
        });
        this.ncTcp.get(seg.dstPort)?.(
          `Connection received from ${ipToString(pkt.src)}:${seg.srcPort}`,
        );
        reply({ syn: true, ack: true });
      } else {
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          protocol: 'tcp',
          action: 'tcp-rst',
          srcIp: ipToString(pkt.src),
          dstIp: ipToString(pkt.dst),
          reason: `TCP :${seg.dstPort} closed — sent RST to ${ipToString(pkt.src)}:${seg.srcPort}`,
        });
        reply({ rst: true, ack: true });
      }
      return;
    }
    if (seg.syn && seg.ack) {
      reply({ ack: true });
      this.tcpSessions.get(sessionKey)?.({ type: 'open' });
      return;
    }
    if (seg.rst) {
      this.tcpSessions.get(sessionKey)?.({ type: 'refused' });
    }
  }

  private handleServerTcpData(pkt: Ipv4Packet, seg: TcpSegment): void {
    const app = seg.app!;
    if (app.kind === 'http-request' && this.httpServer?.enabled && seg.dstPort === this.httpServer.port) {
      const known = app.path === '/' || app.path === '/index.html';
      const status = known ? 200 : 404;
      const reason = known ? 'OK' : 'Not Found';
      const body = known ? this.httpServer.body : '404 Not Found';
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'http',
        action: known ? 'http-200' : 'http-404',
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        reason: `HTTP GET ${app.path} -> ${status} ${reason}`,
      });
      this.sendL4(
        pkt.src,
        {
          kind: 'tcp',
          srcPort: seg.dstPort,
          dstPort: seg.srcPort,
          syn: false,
          ack: true,
          rst: false,
          fin: false,
          app: { kind: 'http-response', status, reason, body },
        },
        { srcOverride: this.hasIp(pkt.dst) ? pkt.dst : undefined },
      );
    }
  }

  private notifySocket(ref: OriginalRef, result: SocketResult): void {
    if (ref.srcPort === null || ref.dstPort === null) return;
    const key = `${ref.srcPort}|${ref.dst}|${ref.dstPort}`;
    if (ref.proto === 'tcp') {
      this.tcpSessions.get(key)?.(result === 'refused' ? { type: 'refused' } : { type: 'unreachable' });
    } else {
      this.udpSessions.get(key)?.(result);
    }
  }

  onIcmp6(id: number, fn: (ev: Icmpv6Event) => void): void {
    this.icmpv6Listeners.set(id, fn);
  }

  offIcmp6(id: number): void {
    this.icmpv6Listeners.delete(id);
  }

  hasIpv6(addr: U128): boolean {
    return this.interfaces.some(
      (i) => (i.ipv6 && i.ipv6.addr === addr) || (!i.parent && linkLocalFromMac(i.mac) === addr),
    );
  }

  setIpv6(ifaceName: string, addr: U128 | null, prefix = 64): string | null {
    const iface = this.getInterface(ifaceName);
    if (!iface) return `Cannot find device "${ifaceName}"`;
    if (addr === null) {
      iface.ipv6 = null;
      return null;
    }
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) {
      return `Invalid IPv6 prefix length /${prefix}`;
    }
    if (addr === 0n || addr === 1n || isIpv6Multicast(addr) || addr >> 32n === 0xffffn) {
      return 'Use a unicast IPv6 address for this port, such as 2001:db8:1::10/64.';
    }
    iface.ipv6 = { addr, prefix };
    return null;
  }

  routes6(): Route6[] {
    const rs: Route6[] = [];
    for (const i of this.interfaces) {
      if (i.operationalUp && i.ipv6) {
        rs.push({
          dest: ipv6NetworkOf(i.ipv6.addr, i.ipv6.prefix),
          prefix: i.ipv6.prefix,
          via: null,
          ifaceName: i.name,
          kind: 'connected',
        });
      }
    }
    rs.push(...this.ipv6StaticRoutes);
    return rs;
  }

  lookupRoute6(dst: U128): Route6 | null {
    let best: Route6 | null = null;
    for (const r of this.routes6()) {
      if (ipv6NetworkOf(dst, r.prefix) !== r.dest) continue;
      const iface = this.getInterface(r.ifaceName);
      if (!iface || !iface.operationalUp) continue;
      if (!best || r.prefix > best.prefix) best = r;
    }
    return best;
  }

  addIpv6Route(dest: U128, prefix: number, via: U128 | null, dev?: string): string | null {
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) return 'IPv6 prefix length must be 0–128.';
    if (via !== null && (via <= 1n || isIpv6Multicast(via) || via >> 32n === 0xffffn)) {
      return 'Enter the unicast IPv6 address of a router as the next hop.';
    }
    let ifaceName = dev ?? null;
    if (ifaceName && !this.getInterface(ifaceName)) return `Cannot find device "${ifaceName}"`;
    if (!ifaceName) {
      if (via === null) return 'Error: either next-hop or interface is required.';
      const r = this.lookupRoute6(via);
      if (r && r.kind === 'connected') {
        ifaceName = r.ifaceName;
      } else {
        const up6 = this.interfaces.find((i) => i.operationalUp && i.ipv6);
        if (!up6) return 'Error: IPv6 next-hop is unreachable.';
        ifaceName = up6.name;
      }
    }
    const netDest = ipv6NetworkOf(dest, prefix);
    if (this.ipv6StaticRoutes.some((r) => r.dest === netDest && r.prefix === prefix)) {
      return 'Route already exists';
    }
    this.ipv6StaticRoutes.push({ dest: netDest, prefix, via, ifaceName, kind: 'static' });
    return null;
  }

  delIpv6Route(dest: U128, prefix: number): string | null {
    const netDest = ipv6NetworkOf(dest, prefix);
    const i = this.ipv6StaticRoutes.findIndex((r) => r.dest === netDest && r.prefix === prefix);
    if (i < 0) return 'No matching IPv6 route found';
    this.ipv6StaticRoutes.splice(i, 1);
    return null;
  }

  freshNdpEntries(): Map<U128, NdpEntry> {
    const now = this.network.now;
    for (const [addr, entry] of this.ndpTable.entries()) {
      if (now - entry.at >= this.arpTimeoutMs) {
        this.ndpTable.delete(addr);
      }
    }
    return this.ndpTable;
  }

  sendEcho6(dst: U128, id: number, seq: number, hopLimit = DEFAULT_TTL): string | null {
    if (this.hasIpv6(dst)) {
      const pkt: Ipv6Packet = {
        kind: 'ipv6',
        src: dst,
        dst,
        hopLimit,
        icmpv6: { type: 'echo-request', id, seq },
      };
      this.network.scheduler.schedule(1, () => this.deliverLocal6(pkt));
      return null;
    }
    const route = this.lookupRoute6(dst);
    if (!route) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        protocol: 'ipv6',
        action: 'route-miss',
        dstIp: ipv6ToString(dst),
        reason: `no IPv6 route to ${ipv6ToString(dst)}`,
      });
      return 'Network is unreachable';
    }
    const iface = this.getInterface(route.ifaceName)!;
    const src = iface.ipv6?.addr ?? linkLocalFromMac(iface.mac);
    const pkt: Ipv6Packet = {
      kind: 'ipv6',
      src,
      dst,
      hopLimit,
      icmpv6: { type: 'echo-request', id, seq },
    };
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iface.name,
      protocol: 'icmpv6',
      action: 'echo-request',
      srcIp: ipv6ToString(src),
      dstIp: ipv6ToString(dst),
      hopLimit,
      reason: `ICMPv6 echo request id=${id} seq=${seq}`,
    });
    const nextHop = route.via ?? dst;
    this.resolveAndSend6(iface, nextHop, pkt);
    return null;
  }

  private sendIcmpv6Control(
    dst: U128,
    msg: Extract<Ipv6Packet['icmpv6'], { origDst: U128 } | { type: 'echo-reply' }>,
    srcOverride?: U128,
  ): void {
    const route = this.lookupRoute6(dst);
    if (!route) return;
    const iface = this.getInterface(route.ifaceName)!;
    const src = srcOverride ?? iface.ipv6?.addr ?? linkLocalFromMac(iface.mac);
    const pkt: Ipv6Packet = {
      kind: 'ipv6',
      src,
      dst,
      hopLimit: DEFAULT_TTL,
      icmpv6: msg,
    };
    const nextHop = route.via ?? dst;
    this.resolveAndSend6(iface, nextHop, pkt);
  }

  private handleIpv6(pkt: Ipv6Packet, iface: NetInterface): void {
    const msg = pkt.icmpv6;
    if (msg.type === 'ndp-ns') {
      const targetHere = iface.ipv6?.addr === msg.target || linkLocalFromMac(iface.mac) === msg.target;
      if (pkt.hopLimit === 255 && msg.code === 0 && targetHere && pkt.src !== 0n &&
        !isIpv6Multicast(pkt.src) && (pkt.dst === msg.target || pkt.dst === solicitedNodeMulticast(msg.target))) {
        this.ndpTable.set(pkt.src, { mac: msg.senderMac, ifaceName: iface.name, at: this.network.now });
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: iface.name,
          protocol: 'ndp',
          action: 'ndp-na',
          srcIp: ipv6ToString(msg.target),
          dstIp: ipv6ToString(pkt.src),
          srcMac: iface.mac,
          dstMac: msg.senderMac,
          hopLimit: 255,
          ipProtocol: 58,
          icmpv6Type: 136,
          reason: `Neighbor Advertisement: ${ipv6ToString(msg.target)} uses MAC address ${iface.mac}.`,
        });
        iface.send({
          srcMac: iface.mac,
          dstMac: msg.senderMac,
          payload: {
            kind: 'ipv6',
            src: msg.target,
            dst: pkt.src,
            hopLimit: 255,
            icmpv6: {
              type: 'ndp-na', code: 0, target: msg.target, targetMac: iface.mac,
              solicited: true, router: this.ipv6UnicastRouting, override: true,
            },
          },
        });
      }
      return;
    }

    if (msg.type === 'ndp-na') {
      const key = `${iface.name}|${msg.target}`;
      const pending = this.pendingNdp.get(key);
      const dstHere = iface.ipv6?.addr === pkt.dst || linkLocalFromMac(iface.mac) === pkt.dst;
      if (pkt.hopLimit !== 255 || msg.code !== 0 || msg.target === 0n ||
        isIpv6Multicast(msg.target) || pkt.src !== msg.target || !dstHere ||
        pending?.iface !== iface) return;
      this.ndpTable.set(msg.target, { mac: msg.targetMac, ifaceName: iface.name, at: this.network.now });
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iface.name,
        protocol: 'ndp',
        action: 'ndp-learned',
        srcIp: ipv6ToString(msg.target),
        srcMac: msg.targetMac,
        dstIp: ipv6ToString(pkt.dst),
        hopLimit: pkt.hopLimit,
        ipProtocol: 58,
        icmpv6Type: 136,
        reason: `Neighbor Discovery saved the local MAC address for ${ipv6ToString(msg.target)}.`,
      });
      if (pending.timer) this.network.scheduler.cancel(pending.timer);
      this.pendingNdp.delete(key);
      for (const q of pending.queue) {
        pending.iface.send({ srcMac: pending.iface.mac, dstMac: msg.targetMac, payload: q });
      }
      return;
    }

    if (this.hasIpv6(pkt.dst)) {
      this.deliverLocal6(pkt);
      return;
    }

    if (!this.ipv6UnicastRouting) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iface.name,
        protocol: 'ipv6',
        action: 'drop',
        srcIp: ipv6ToString(pkt.src),
        dstIp: ipv6ToString(pkt.dst),
        hopLimit: pkt.hopLimit,
        reason: 'IPv6 unicast routing disabled on device',
      });
      return;
    }

    const hopLimit = pkt.hopLimit - 1;
    if (hopLimit <= 0) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iface.name,
        protocol: 'icmpv6',
        action: 'time-exceeded',
        srcIp: ipv6ToString(pkt.src),
        dstIp: ipv6ToString(pkt.dst),
        hopLimit: 0,
        reason: 'IPv6 Hop Limit expired at router',
      });
      if (msg.type === 'echo-request') {
        this.sendIcmpv6Control(pkt.src, {
          type: 'time-exceeded',
          origDst: pkt.dst,
          id: msg.id,
          seq: msg.seq,
        });
      }
      return;
    }

    const fwdPkt: Ipv6Packet = { ...pkt, hopLimit };
    const route = this.lookupRoute6(fwdPkt.dst);
    if (!route) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: iface.name,
        protocol: 'ipv6',
        action: 'route-miss',
        srcIp: ipv6ToString(fwdPkt.src),
        dstIp: ipv6ToString(fwdPkt.dst),
        hopLimit: fwdPkt.hopLimit,
        reason: `no usable IPv6 route to ${ipv6ToString(fwdPkt.dst)}`,
      });
      if (msg.type === 'echo-request') {
        this.sendIcmpv6Control(pkt.src, {
          type: 'dest-unreachable',
          code: 'net',
          origDst: pkt.dst,
          id: msg.id,
          seq: msg.seq,
        });
      }
      return;
    }

    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: route.ifaceName,
      protocol: 'ipv6',
      action: 'forward',
      srcIp: ipv6ToString(fwdPkt.src),
      dstIp: ipv6ToString(fwdPkt.dst),
      hopLimit: fwdPkt.hopLimit,
      reason: `IPv6 forwarded via ${route.ifaceName} (${route.kind}/${route.prefix})`,
    });
    const outIface = this.getInterface(route.ifaceName)!;
    const nextHop = route.via ?? fwdPkt.dst;
    this.resolveAndSend6(outIface, nextHop, fwdPkt);
  }

  private deliverLocal6(pkt: Ipv6Packet): void {
    const msg = pkt.icmpv6;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      protocol: 'icmpv6',
      action: `deliver-${msg.type}`,
      srcIp: ipv6ToString(pkt.src),
      dstIp: ipv6ToString(pkt.dst),
      hopLimit: pkt.hopLimit,
      reason: `local ICMPv6 ${msg.type} from ${ipv6ToString(pkt.src)}`,
    });
    switch (msg.type) {
      case 'echo-request':
        this.sendIcmpv6Control(pkt.src, { type: 'echo-reply', id: msg.id, seq: msg.seq }, pkt.dst);
        break;
      case 'echo-reply':
        this.icmpv6Listeners.get(msg.id)?.({
          type: 'reply',
          from: pkt.src,
          seq: msg.seq,
          hopLimit: pkt.hopLimit,
        });
        break;
      case 'time-exceeded':
        this.icmpv6Listeners.get(msg.id)?.({
          type: 'time-exceeded',
          from: pkt.src,
          seq: msg.seq,
        });
        break;
      case 'dest-unreachable':
        this.icmpv6Listeners.get(msg.id)?.({
          type: 'unreachable',
          from: pkt.src,
          seq: msg.seq,
          code: msg.code,
        });
        break;
    }
  }

  private resolveAndSend6(iface: NetInterface, nextHop: U128, pkt: Ipv6Packet): void {
    const cached = this.ndpTable.get(nextHop);
    if (cached && cached.ifaceName === iface.name) {
      if (this.network.now - cached.at < this.arpTimeoutMs) {
        iface.send({ srcMac: iface.mac, dstMac: cached.mac, payload: pkt });
        return;
      }
      this.ndpTable.delete(nextHop);
    }

    const key = `${iface.name}|${nextHop}`;
    const pending = this.pendingNdp.get(key);
    if (pending) {
      pending.queue.push(pkt);
      return;
    }
    const entry: PendingNdp = { iface, queue: [pkt], tries: 1, timer: null };
    this.pendingNdp.set(key, entry);
    this.sendNdpNs(iface, nextHop);
    entry.timer = this.network.scheduler.schedule(ARP_RETRY_MS, () => this.ndpRetry(nextHop, entry));
  }

  private ndpRetry(nextHop: U128, entry: PendingNdp): void {
    if (entry.tries >= ARP_MAX_TRIES) {
      this.pendingNdp.delete(`${entry.iface.name}|${nextHop}`);
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: entry.iface.name,
        protocol: 'ndp',
        action: 'ndp-timeout',
        dstIp: ipv6ToString(nextHop),
        reason: `NDP failed after ${ARP_MAX_TRIES} tries for ${ipv6ToString(nextHop)}`,
      });
      for (const pkt of entry.queue) {
        if (pkt.icmpv6.type === 'echo-request') {
          this.icmpv6Listeners.get(pkt.icmpv6.id)?.({
            type: 'send-error',
            seq: pkt.icmpv6.seq,
            message: 'Destination Host Unreachable',
          });
        }
      }
      return;
    }
    entry.tries++;
    this.sendNdpNs(entry.iface, nextHop);
    entry.timer = this.network.scheduler.schedule(ARP_RETRY_MS, () => this.ndpRetry(nextHop, entry));
  }

  private sendNdpNs(iface: NetInterface, target: U128): void {
    const src = iface.ipv6?.addr ?? linkLocalFromMac(iface.mac);
    const dst = solicitedNodeMulticast(target);
    const dstMac = ipv6MulticastMac(dst);
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: iface.name,
      protocol: 'ndp',
      action: 'ndp-ns',
      srcIp: ipv6ToString(src),
      dstIp: ipv6ToString(dst),
      srcMac: iface.mac,
      dstMac,
      hopLimit: 255,
      ipProtocol: 58,
      icmpv6Type: 135,
      reason: `Neighbor Solicitation: asking the local multicast group who has ${ipv6ToString(target)}.`,
    });
    iface.send({
      srcMac: iface.mac,
      dstMac,
      payload: {
        kind: 'ipv6',
        src,
        dst,
        hopLimit: 255,
        icmpv6: { type: 'ndp-ns', code: 0, target, senderMac: iface.mac },
      },
    });
  }
}

export class Host extends IpDevice {
  readonly kind = 'host' as const;

  constructor(network: Network, id: string, name: string) {
    super(network, id, name);
    this.addInterfaces('eth', 1, 0, 'ethernet');
    this.addInterfaces('wlan', 1, 0, 'wifi');
  }
}

export class ServerDevice extends IpDevice {
  readonly kind = 'server' as const;

  constructor(network: Network, id: string, name: string) {
    super(network, id, name);
    this.addInterfaces('eth', 1);
  }
}

export class RouterDevice extends IpDevice {
  readonly kind = 'router' as const;

  constructor(network: Network, id: string, name: string) {
    super(network, id, name);
    this.forwarding = true;
    this.addInterfaces('g0/', 4);
  }
}

export class FirewallDevice extends IpDevice {
  readonly kind = 'firewall' as const;

  constructor(network: Network, id: string, name: string) {
    super(network, id, name);
    this.forwarding = true;
    this.addInterfaces('g0/', 4);
    this.fw.tables.filter = true;
    this.fw.declareFilter('input', 'input', 'accept');
    this.fw.declareFilter('forward', 'forward', 'accept');
    this.fw.declareFilter('output', 'output', 'accept');
  }
}
