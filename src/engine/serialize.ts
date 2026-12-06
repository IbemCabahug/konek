import { Network } from './network';
import { createDevice } from './factory';
import { IpDevice } from './ipdevice';
import { ApDevice, SwitchDevice, isValidStpPriority, isValidVlanId } from './switch';
import { L3SwitchDevice } from './l3switch';
import type { DeviceKind } from './device';
import { cidrToString, ipToString, networkOf, parseCidr, parseIp } from './ip';
import { ipv6CidrToString, ipv6NetworkOf, ipv6ToString, parseIpv6, parseIpv6Cidr } from './ipv6';
import { firewallFromJSON, firewallToJSON, type FirewallJSON } from './firewall';

const MAX_IMPORT_BYTES = 1_048_576; // 1 MB safety cap
const MAX_IMPORT_DEVICES = 200;
const MAX_IMPORT_LINKS = 500;
const MAX_HTTP_BODY_CHARS = 32_768;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SAFE_ID_RE = /^[A-Za-z0-9_.:-]{1,48}$/;
const VALID_KINDS = new Set<DeviceKind>(['host', 'switch', 'l3switch', 'router', 'firewall', 'server', 'ap']);

export interface SavedIface {
  name: string;
  ip: string | null;
  ipv6?: string | null;
  up: boolean;
  vlanId?: number | null;
  dhcp?: true;
}

export interface SavedRoute {
  dest: string;
  via: string | null;
  dev: string;
}

export interface SavedTrunk {
  nativeVlan: number;
  allowedVlans: number[] | 'all';
}

export interface SavedDevice {
  id: string;
  kind: DeviceKind;
  name: string;
  x: number;
  y: number;
  forwarding: boolean;
  ifaces: SavedIface[];
  routes: SavedRoute[];
  ipv6UnicastRouting?: boolean;
  ipv6Routes?: SavedRoute[];
  startupConfig?: string | null;
  services?: { tcp: number[]; udp: number[] };
  firewall?: FirewallJSON;
  nameserver?: string | null;
  dhcpServer?: {
    enabled: boolean;
    rangeStart: string;
    rangeEnd: string;
    router: string | null;
    dns: string | null;
  };
  dnsServer?: { enabled: boolean; records: [string, string][] };
  httpServer?: { enabled: boolean; port: number; body: string };
  ripEnabled?: boolean;
  ospf?: { enabled: boolean; area: number; routerId?: string | null };
  vlans?: Record<string, number>;
  trunks?: Record<string, SavedTrunk>;
  createdVlans?: number[];
  stp?: { enabled: boolean; priority: number };
  portSecurity?: Record<
    string,
    { enabled: boolean; maxMacs: number; violation: 'restrict' | 'shutdown'; errDisabled?: boolean }
  >;
  ssid?: string;
  wifiSecurity?: 'open' | 'wpa2';
  wifiPassphrase?: string;
  wifiChannel?: number;
  wifiEnabled?: boolean;
  wifiClient?: { ssid: string; passphrase: string };
  ipRoutingEnabled?: boolean;
  svis?: Array<{ vlanId: number; ip: string | null; up: boolean }>;
}

export interface SavedLink {
  id: string;
  a: [deviceId: string, ifaceName: string];
  b: [deviceId: string, ifaceName: string];
}

export interface SaveFile {
  app: 'konek';
  schemaVersion: 1;
  devices: SavedDevice[];
  links: SavedLink[];
}

export function serializeNetwork(
  net: Network,
  positions: Record<string, { x: number; y: number }> = {},
  { includeRuntime = false }: { includeRuntime?: boolean } = {},
): SaveFile {
  const devices: SavedDevice[] = [...net.devices.values()].map((d) => {
    const l3 = d instanceof L3SwitchDevice ? d : null;
    const pos = positions[d.id] ?? { x: 0, y: 0 };
    const ipd = d instanceof IpDevice ? d : null;
    const saved: SavedDevice = {
      id: d.id,
      kind: d.kind,
      name: d.name,
      x: pos.x,
      y: pos.y,
      forwarding: ipd?.forwarding ?? false,
      ifaces: d.interfaces.map((i) => {
        const usesDhcp = !includeRuntime && ipd?.dhcpClientPort === i.name;
        return {
          name: i.name,
          ip: !usesDhcp && i.ip ? cidrToString(i.ip.addr, i.ip.prefix) : null,
          ...(i.ipv6 ? { ipv6: ipv6CidrToString(i.ipv6.addr, i.ipv6.prefix) } : {}),
          up: i.up,
          ...(usesDhcp ? { dhcp: true as const } : {}),
          ...(i.parent !== null ? { vlanId: i.vlanId } : {}),
        };
      }),
      routes: ipd
        ? ipd.staticRoutes.filter((r) => includeRuntime || r !== ipd.dhcpBinding?.defaultRoute).map((r) => ({
            dest: cidrToString(r.dest, r.prefix),
            via: r.via !== null ? ipToString(r.via) : null,
            dev: r.ifaceName,
          }))
        : l3
          ? l3.staticRoutes.map((r) => ({
              dest: cidrToString(r.dest, r.prefix),
              via: ipToString(r.via),
              dev: '',
            }))
          : [],
      ...(ipd?.ipv6UnicastRouting ? { ipv6UnicastRouting: true } : {}),
      ...(ipd && ipd.ipv6StaticRoutes.length
        ? {
            ipv6Routes: ipd.ipv6StaticRoutes.map((r) => ({
              dest: ipv6CidrToString(r.dest, r.prefix),
              via: r.via !== null ? ipv6ToString(r.via) : null,
              dev: r.ifaceName,
            })),
          }
        : {}),
      ...(d.startupConfig !== null ? { startupConfig: d.startupConfig } : {}),
    };
    if (ipd) {
      if (ipd.services.tcp.size || ipd.services.udp.size) {
        saved.services = { tcp: [...ipd.services.tcp], udp: [...ipd.services.udp] };
      }
      const fwj = firewallToJSON(ipd.fw);
      if (fwj) saved.firewall = fwj;
      if (ipd.nameserver !== null && (includeRuntime || ipd.nameserver !== ipd.dhcpBinding?.dns)) {
        saved.nameserver = ipToString(ipd.nameserver);
      }
      if (ipd.dhcpServer) {
        saved.dhcpServer = {
          enabled: ipd.dhcpServer.enabled,
          rangeStart: ipToString(ipd.dhcpServer.rangeStart),
          rangeEnd: ipToString(ipd.dhcpServer.rangeEnd),
          router: ipd.dhcpServer.router !== null ? ipToString(ipd.dhcpServer.router) : null,
          dns: ipd.dhcpServer.dns !== null ? ipToString(ipd.dhcpServer.dns) : null,
        };
      }
      if (ipd.dnsServer) {
        saved.dnsServer = {
          enabled: ipd.dnsServer.enabled,
          records: [...ipd.dnsServer.records.entries()].map(([n, a]) => [n, ipToString(a)]),
        };
      }
      if (ipd.httpServer) {
        saved.httpServer = { ...ipd.httpServer };
      }
      if (ipd.ripEnabled) saved.ripEnabled = true;
      if (ipd.ospfEnabled || ipd.ospfRouterId !== null) {
        saved.ospf = {
          enabled: ipd.ospfEnabled,
          area: ipd.ospfArea,
          ...(ipd.ospfRouterId !== null ? { routerId: ipd.ospfRouterId } : {}),
        };
      }
      if (ipd.kind === 'host') {
        saved.wifiClient = { ...ipd.wifiClient };
      }
    }
    if (d instanceof SwitchDevice) {
      const vlans: Record<string, number> = {};
      const trunks: Record<string, SavedTrunk> = {};
      for (const iface of d.interfaces) {
        const cfg = d.getPortConfig(iface.name);
        if (cfg.mode === 'trunk') {
          trunks[iface.name] = {
            nativeVlan: cfg.nativeVlan,
            allowedVlans: cfg.allowedVlans === 'all' ? 'all' : [...cfg.allowedVlans],
          };
        } else if (cfg.accessVlan !== 1) {
          vlans[iface.name] = cfg.accessVlan;
        }
      }
      if (Object.keys(vlans).length) saved.vlans = vlans;
      if (Object.keys(trunks).length) saved.trunks = trunks;
      const customVlans = [...d.createdVlans].filter((v) => v !== 1).sort((a, b) => a - b);
      if (customVlans.length) saved.createdVlans = customVlans;
      if (d.stpEnabled || d.stpPriority !== 32768) {
        saved.stp = { enabled: d.stpEnabled, priority: d.stpPriority };
      }
      const psec: NonNullable<SavedDevice['portSecurity']> = {};
      for (const ps of d.getPortSecuritySummary()) {
        psec[ps.port] = {
          enabled: ps.enabled,
          maxMacs: ps.maxMacs,
          violation: ps.violation,
          ...(includeRuntime && ps.errDisabled ? { errDisabled: true } : {}),
        };
      }
      if (Object.keys(psec).length) saved.portSecurity = psec;
      if (d instanceof ApDevice) {
        saved.ssid = d.ssid;
        saved.wifiSecurity = d.wifiSecurity;
        saved.wifiPassphrase = d.wifiPassphrase;
        saved.wifiChannel = d.wifiChannel;
        saved.wifiEnabled = d.wifiEnabled;
      }
      if (d instanceof L3SwitchDevice) {
        if (d.ipRoutingEnabled) saved.ipRoutingEnabled = true;
        if (d.svis.size > 0) {
          saved.svis = [...d.svis.values()]
            .sort((a, b) => a.vlanId - b.vlanId)
            .map((s) => ({
              vlanId: s.vlanId,
              ip: s.ip ? cidrToString(s.ip.addr, s.ip.prefix) : null,
              up: s.up,
            }));
        }
      }
    }
    return saved;
  });

  const links: SavedLink[] = [...net.links.values()].map((l) => ({
    id: l.id,
    a: [l.a.device.id, l.a.name],
    b: [l.b.device.id, l.b.name],
  }));

  return { app: 'konek', schemaVersion: 1, devices, links };
}

export function restoreNetwork(data: SaveFile): {
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  if (!data || typeof data !== 'object') {
    throw new Error('Project data must be an object');
  }
  if (data.app !== 'konek' || data.schemaVersion !== 1) {
    throw new Error('Unsupported project header or schemaVersion');
  }
  if (!Array.isArray(data.devices) || !Array.isArray(data.links)) {
    throw new Error('Project must contain devices and links arrays');
  }
  if (data.devices.length > MAX_IMPORT_DEVICES) {
    throw new Error(`Project exceeds maximum ${MAX_IMPORT_DEVICES} devices`);
  }
  if (data.links.length > MAX_IMPORT_LINKS) {
    throw new Error(`Project exceeds maximum ${MAX_IMPORT_LINKS} links`);
  }

  const net = new Network();
  const positions = Object.create(null) as Record<string, { x: number; y: number }>;

  for (const sd of data.devices) {
    if (
      !sd ||
      typeof sd.id !== 'string' ||
      RESERVED_KEYS.has(sd.id) ||
      !SAFE_ID_RE.test(sd.id) ||
      typeof sd.name !== 'string' ||
      sd.name.length < 1 ||
      sd.name.length > 64 ||
      !VALID_KINDS.has(sd.kind)
    ) {
      throw new Error('Invalid device entry in project file');
    }
    if (typeof sd.x !== 'number' || typeof sd.y !== 'number' || !Number.isFinite(sd.x) || !Number.isFinite(sd.y)) {
      throw new Error(`Invalid coordinates for device ${sd.id}`);
    }
    if (!Array.isArray(sd.ifaces) || !Array.isArray(sd.routes)) {
      throw new Error(`Invalid interfaces or routes for device ${sd.id}`);
    }
    if (net.devices.has(sd.id)) {
      throw new Error(`Duplicate device id ${sd.id}`);
    }

    const d = createDevice(net, sd.kind, { id: sd.id, name: sd.name });
    positions[sd.id] = { x: sd.x, y: sd.y };
    if (typeof sd.startupConfig === 'string') {
      d.startupConfig = sd.startupConfig;
    }

    if (d instanceof IpDevice) {
      d.forwarding = Boolean(sd.forwarding);
    }

    for (const si of sd.ifaces) {
      if (!si || typeof si.name !== 'string' || typeof si.up !== 'boolean') {
        throw new Error(`Invalid interface entry on ${sd.id}`);
      }
      let iface = d.getInterface(si.name);
      if (!iface && si.name.includes('.') && d instanceof IpDevice && d.forwarding) {
        const res = d.ensureSubinterface(si.name);
        if (res.error || !res.iface) {
          throw new Error(res.error ?? `Invalid subinterface ${si.name} on ${sd.id}`);
        }
        iface = res.iface;
        if (si.vlanId !== undefined && si.vlanId !== null) {
          const vErr = d.setSubinterfaceVlan(iface.name, si.vlanId);
          if (vErr) throw new Error(vErr);
        }
      }
      if (!iface) {
        throw new Error(`Unknown interface ${si.name} on ${sd.id}`);
      }
      iface.up = si.up;
      if (si.dhcp !== undefined) {
        if (si.dhcp !== true || !(d instanceof IpDevice) || iface.parent || si.ip !== null || d.dhcpClientPort) {
          throw new Error(`Invalid DHCP client interface on ${sd.id}:${si.name}`);
        }
        d.dhcpClientPort = iface.name;
      }
      if (si.ip !== null) {
        if (typeof si.ip !== 'string') throw new Error(`Invalid IP string on ${sd.id}:${si.name}`);
        const cidr = parseCidr(si.ip);
        if (!cidr) throw new Error(`Invalid CIDR "${si.ip}" on ${sd.id}:${si.name}`);
        iface.ip = cidr;
      }
      if (typeof si.ipv6 === 'string') {
        const cidr6 = parseIpv6Cidr(si.ipv6);
        if (!cidr6) throw new Error(`Invalid IPv6 CIDR "${si.ipv6}" on ${sd.id}:${si.name}`);
        iface.ipv6 = cidr6;
      }
    }

    if (d instanceof IpDevice) {
      if (sd.services !== undefined) {
        if (
          !sd.services ||
          typeof sd.services !== 'object' ||
          !Array.isArray(sd.services.tcp) ||
          !Array.isArray(sd.services.udp)
        ) {
          throw new Error(`Invalid services entry on ${sd.id}`);
        }
        const validPort = (p: unknown) => typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= 65535;
        if (!sd.services.tcp.every(validPort) || !sd.services.udp.every(validPort)) {
          throw new Error(`Invalid service port on ${sd.id}`);
        }
        d.services.tcp = new Set(sd.services.tcp);
        d.services.udp = new Set(sd.services.udp);
      }
      if (sd.firewall) firewallFromJSON(d.fw, sd.firewall);
      if (sd.nameserver) {
        const ns = parseIp(sd.nameserver);
        if (ns === null) throw new Error(`Invalid nameserver on ${sd.id}`);
        d.nameserver = ns;
      }
      if (sd.dhcpServer) {
        const start = parseIp(sd.dhcpServer.rangeStart);
        const end = parseIp(sd.dhcpServer.rangeEnd);
        if (start === null || end === null) throw new Error(`Invalid DHCP range on ${sd.id}`);
        d.dhcpServer = {
          enabled: sd.dhcpServer.enabled,
          rangeStart: start,
          rangeEnd: end,
          router: sd.dhcpServer.router !== null ? parseIp(sd.dhcpServer.router) : null,
          dns: sd.dhcpServer.dns !== null ? parseIp(sd.dhcpServer.dns) : null,
          leases: new Map(),
        };
      }
      if (sd.dnsServer !== undefined) {
        if (
          !sd.dnsServer ||
          typeof sd.dnsServer !== 'object' ||
          typeof sd.dnsServer.enabled !== 'boolean' ||
          !Array.isArray(sd.dnsServer.records) ||
          sd.dnsServer.records.length > 128
        ) {
          throw new Error(`Invalid DNS server config on ${sd.id}`);
        }
        const records = new Map<string, number>();
        for (const rec of sd.dnsServer.records) {
          if (!Array.isArray(rec) || rec.length !== 2 || typeof rec[0] !== 'string' || typeof rec[1] !== 'string') {
            throw new Error(`Invalid DNS record entry on ${sd.id}`);
          }
          const [name, addr] = rec;
          const ip = parseIp(addr);
          if (ip === null) throw new Error(`Invalid DNS record IP on ${sd.id}`);
          records.set(name.toLowerCase(), ip);
        }
        d.dnsServer = { enabled: sd.dnsServer.enabled, records };
      }
      if (sd.httpServer !== undefined) {
        if (
          !sd.httpServer ||
          typeof sd.httpServer !== 'object' ||
          typeof sd.httpServer.enabled !== 'boolean' ||
          typeof sd.httpServer.port !== 'number' ||
          !Number.isInteger(sd.httpServer.port) ||
          sd.httpServer.port < 1 ||
          sd.httpServer.port > 65535 ||
          typeof sd.httpServer.body !== 'string' ||
          sd.httpServer.body.length > MAX_HTTP_BODY_CHARS
        ) {
          throw new Error(`Invalid HTTP server config on ${sd.id}`);
        }
        d.httpServer = { ...sd.httpServer };
      }
      if (sd.ospf) {
        if (typeof sd.ospf.area === 'number') d.ospfArea = sd.ospf.area;
        if (typeof sd.ospf.routerId === 'string') d.ospfRouterId = sd.ospf.routerId;
      }
      if (sd.wifiClient && typeof sd.wifiClient.ssid === 'string') {
        d.wifiClient = {
          ssid: sd.wifiClient.ssid,
          passphrase: typeof sd.wifiClient.passphrase === 'string' ? sd.wifiClient.passphrase : '',
        };
      }
      for (const sr of sd.routes) {
        const dest = parseCidr(sr.dest);
        const via = sr.via !== null ? parseIp(sr.via) : null;
        if (!dest || (sr.via !== null && via === null) || !d.getInterface(sr.dev)) {
          throw new Error(`Invalid route on ${sd.id}`);
        }
        d.staticRoutes.push({
          dest: networkOf(dest.addr, dest.prefix),
          prefix: dest.prefix,
          via,
          ifaceName: sr.dev,
          kind: 'static',
        });
      }
      if (sd.ipv6UnicastRouting) d.ipv6UnicastRouting = true;
      if (Array.isArray(sd.ipv6Routes)) {
        for (const sr6 of sd.ipv6Routes) {
          const dest6 = parseIpv6Cidr(sr6.dest);
          const via6 = sr6.via !== null ? parseIpv6(sr6.via) : null;
          if (!dest6 || (sr6.via !== null && via6 === null) || !d.getInterface(sr6.dev)) {
            throw new Error(`Invalid IPv6 route on ${sd.id}`);
          }
          d.ipv6StaticRoutes.push({
            dest: ipv6NetworkOf(dest6.addr, dest6.prefix),
            prefix: dest6.prefix,
            via: via6,
            ifaceName: sr6.dev,
            kind: 'static',
          });
        }
      }
    }

    if (d instanceof SwitchDevice) {
      if (Array.isArray(sd.createdVlans)) {
        for (const v of sd.createdVlans) {
          if (!isValidVlanId(v)) throw new Error(`Invalid VLAN ${v} on ${sd.id}`);
          d.createdVlans.add(v);
        }
      }
      if (sd.vlans !== undefined) {
        if (!sd.vlans || typeof sd.vlans !== 'object' || Array.isArray(sd.vlans)) {
          throw new Error(`Invalid vlans map on ${sd.id}`);
        }
        for (const [port, vlan] of Object.entries(sd.vlans)) {
          if (RESERVED_KEYS.has(port)) continue;
          const err = d.setAccessVlan(port, vlan);
          if (err) throw new Error(err);
        }
      }
      if (sd.trunks !== undefined) {
        if (!sd.trunks || typeof sd.trunks !== 'object' || Array.isArray(sd.trunks)) {
          throw new Error(`Invalid trunks map on ${sd.id}`);
        }
        for (const [port, tr] of Object.entries(sd.trunks)) {
          if (RESERVED_KEYS.has(port) || !tr || typeof tr !== 'object') {
            throw new Error(`Invalid trunk entry on ${sd.id}`);
          }
          const mErr = d.setPortMode(port, 'trunk');
          if (mErr) throw new Error(mErr);
          const nErr = d.setTrunkNativeVlan(port, tr.nativeVlan);
          if (nErr) throw new Error(nErr);
          const aErr = d.setTrunkAllowedVlans(port, tr.allowedVlans);
          if (aErr) throw new Error(aErr);
        }
      }
      if (sd.stp) {
        if (!isValidStpPriority(sd.stp.priority)) {
          throw new Error(`Invalid STP priority on ${sd.id}`);
        }
        d.stpPriority = sd.stp.priority;
        d.stpRootPriority = sd.stp.priority;
        if (sd.stp.enabled) {
          d.stpEnabled = true; // pre-mark so cycle check passes while connecting links
        }
      }
      if (sd.portSecurity !== undefined) {
        if (!sd.portSecurity || typeof sd.portSecurity !== 'object' || Array.isArray(sd.portSecurity)) {
          throw new Error(`Invalid portSecurity map on ${sd.id}`);
        }
        for (const [port, ps] of Object.entries(sd.portSecurity)) {
          if (RESERVED_KEYS.has(port) || !ps || typeof ps !== 'object') {
            throw new Error(`Invalid portSecurity entry on ${sd.id}`);
          }
          if (typeof ps.enabled !== 'boolean') {
            throw new Error(`Invalid portSecurity enabled flag on ${sd.id}:${port}`);
          }
          if (ps.violation !== 'restrict' && ps.violation !== 'shutdown') {
            throw new Error(`Invalid portSecurity violation mode on ${sd.id}:${port}`);
          }
          const mErr = d.setPortSecurityMax(port, ps.maxMacs);
          if (mErr) throw new Error(mErr);
          const vErr = d.setPortSecurityViolation(port, ps.violation);
          if (vErr) throw new Error(vErr);
          const eErr = d.enablePortSecurity(port, ps.enabled);
          if (eErr) throw new Error(eErr);
          if (ps.errDisabled) d.getPortSecurity(port).errDisabled = true;
        }
      }
      if (d instanceof ApDevice) {
        if (sd.ssid) d.ssid = sd.ssid;
        if (sd.wifiSecurity === 'open' || sd.wifiSecurity === 'wpa2') d.wifiSecurity = sd.wifiSecurity;
        if (typeof sd.wifiPassphrase === 'string') d.wifiPassphrase = sd.wifiPassphrase;
        if (typeof sd.wifiChannel === 'number' && Number.isInteger(sd.wifiChannel)) {
          d.wifiChannel = sd.wifiChannel;
        }
        if (typeof sd.wifiEnabled === 'boolean') d.wifiEnabled = sd.wifiEnabled;
      }
      if (d instanceof L3SwitchDevice) {
        d.ipRoutingEnabled = Boolean(sd.ipRoutingEnabled);
        if (sd.svis !== undefined) {
          if (!Array.isArray(sd.svis)) {
            throw new Error(`Invalid SVIs array on ${sd.id}`);
          }
          for (const svi of sd.svis) {
            if (
              !svi ||
              typeof svi !== 'object' ||
              !isValidVlanId(svi.vlanId) ||
              typeof svi.up !== 'boolean'
            ) {
              throw new Error(`Invalid SVI entry on ${sd.id}`);
            }
            const parsedIp = svi.ip === null ? null : parseCidr(svi.ip);
            if (svi.ip !== null && !parsedIp) {
              throw new Error(`Invalid SVI CIDR "${String(svi.ip)}" on ${sd.id}`);
            }
            const err = d.setSvi(svi.vlanId, parsedIp, svi.up);
            if (err) throw new Error(err);
          }
        }
        for (const sr of sd.routes) {
          const dest = parseCidr(sr.dest);
          const via = sr.via !== null ? parseIp(sr.via) : null;
          if (!dest || via === null) {
            throw new Error(`Invalid L3 switch route on ${sd.id}`);
          }
          d.addStaticRoute(networkOf(dest.addr, dest.prefix), dest.prefix, via);
        }
      }
    }
  }

  for (const sl of data.links) {
    if (
      !sl ||
      typeof sl.id !== 'string' ||
      sl.id.length < 1 ||
      sl.id.length > 96 ||
      !Array.isArray(sl.a) ||
      !Array.isArray(sl.b) ||
      sl.a.length !== 2 ||
      sl.b.length !== 2 ||
      typeof sl.a[0] !== 'string' ||
      typeof sl.a[1] !== 'string' ||
      typeof sl.b[0] !== 'string' ||
      typeof sl.b[1] !== 'string'
    ) {
      throw new Error('Invalid link entry in project file');
    }
    net.connect(sl.a[0], sl.b[0], { id: sl.id, aIface: sl.a[1], bIface: sl.b[1] });
  }

  for (const d of net.devices.values()) {
    if (d instanceof SwitchDevice && d.stpEnabled) {
      d.clearDynamicState();
    }
  }

  for (const sd of data.devices) {
    const d = net.devices.get(sd.id);
    if (!(d instanceof IpDevice)) continue;
    if (sd.ripEnabled) d.enableRip(true);
    if (sd.ospf?.enabled) d.enableOspf(true, sd.ospf.area ?? 0);
  }
  net.reacquireDhcp();

  return { network: net, positions };
}

export function parseAndRestoreProject(jsonText: string): {
  save: SaveFile;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  if (typeof jsonText !== 'string' || jsonText.length > MAX_IMPORT_BYTES) {
    throw new Error(`Project file exceeds ${MAX_IMPORT_BYTES} byte limit`);
  }
  if (typeof TextEncoder !== 'undefined' && new TextEncoder().encode(jsonText).byteLength > MAX_IMPORT_BYTES) {
    throw new Error(`Project file exceeds ${MAX_IMPORT_BYTES} byte limit`);
  }
  const parsed: unknown = JSON.parse(jsonText);
  const result = restoreNetwork(parsed as SaveFile);
  return { save: parsed as SaveFile, ...result };
}
