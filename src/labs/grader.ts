import {
  ApDevice,
  BROADCAST_MAC,
  IpDevice,
  L3SwitchDevice,
  Network,
  SwitchDevice,
  ipToString,
  networkOf,
  parseIp,
  restoreNetwork,
  serializeNetwork,
  type DnsResult,
  type IcmpEvent,
  type Icmpv6Event,
} from '../engine';
import { parseHttpTarget } from '../commands/service-runners';
import type { LabCheck, LabCheckResult, LabDefinition, LabGradeReport } from './types';

function findByIdOrName(net: Network, idOrName: string) {
  return (
    net.devices.get(idOrName) ??
    [...net.devices.values()].find((d) => d.name === idOrName) ??
    null
  );
}

function convergeIfStp(net: Network): void {
  const hasControlPlane = [...net.devices.values()].some(
    (d) =>
      (d instanceof SwitchDevice && d.stpEnabled) ||
      (d instanceof IpDevice && (d.ripEnabled || d.ospfEnabled)),
  );
  if (hasControlPlane) {
    net.scheduler.advanceTo(net.scheduler.now + 10_000);
  }
}

function runIsolatedPing(
  sourceNet: Network,
  srcIdOrName: string,
  dstIdOrName: string,
): { ok: boolean; arpCount: number; reason: string } {
  return runPing(isolatedNetwork(sourceNet), srcIdOrName, dstIdOrName);
}

function isolatedNetwork(net: Network): Network {
  // Use current interface values for the probe. The clone gets no live
  // tables or DHCP lease provenance.
  const clone = restoreNetwork(serializeNetwork(net, {}, { includeRuntime: true })).network;
  clone.resetDynamicState();
  convergeIfStp(clone);
  return clone;
}

function runPing(
  clone: Network,
  srcIdOrName: string,
  dstIdOrName: string,
): { ok: boolean; arpCount: number; reason: string } {
  const src = findByIdOrName(clone, srcIdOrName);
  const dst = findByIdOrName(clone, dstIdOrName);
  if (!(src instanceof IpDevice) || !(dst instanceof IpDevice)) {
    return { ok: false, arpCount: 0, reason: 'missing source or destination IP device' };
  }
  const dstIp = dst.interfaces.find((i) => i.ip)?.ip?.addr;
  if (dstIp === undefined) {
    return { ok: false, arpCount: 0, reason: `${dst.name} has no IPv4 address` };
  }

  const evs: IcmpEvent[] = [];
  const id = src.allocIcmpId();
  src.onIcmp(id, (e) => evs.push(e));
  const err = src.sendEcho(dstIp, id, 1);
  if (err) {
    src.offIcmp(id);
    return { ok: false, arpCount: 0, reason: err };
  }
  clone.scheduler.advanceTo(clone.scheduler.now + 10_000);
  src.offIcmp(id);

  const arpCount = clone.traceLog.filter(
    (t) => t.protocol === 'arp' && (t.action === 'arp-request' || t.action === 'arp-reply'),
  ).length;
  const reply = evs.find((e) => e.type === 'reply');
  if (reply) {
    return { ok: true, arpCount, reason: `reply from ${ipToString(dstIp)}` };
  }
  const first = evs[0];
  if (first?.type === 'unreachable') {
    return { ok: false, arpCount, reason: `ICMP ${first.code} unreachable` };
  }
  if (first?.type === 'send-error') {
    return { ok: false, arpCount, reason: first.message };
  }
  return { ok: false, arpCount, reason: 'request timed out' };
}

function runIsolatedPing6(
  sourceNet: Network,
  srcIdOrName: string,
  dstIdOrName: string,
): { ok: boolean; ndpCount: number; reason: string } {
  const clone = isolatedNetwork(sourceNet);

  const src = findByIdOrName(clone, srcIdOrName);
  const dst = findByIdOrName(clone, dstIdOrName);
  if (!(src instanceof IpDevice) || !(dst instanceof IpDevice)) {
    return { ok: false, ndpCount: 0, reason: 'missing source or destination IPv6 device' };
  }
  const dstIp6 = dst.interfaces.find((i) => i.ipv6)?.ipv6?.addr;
  if (dstIp6 === undefined) {
    return { ok: false, ndpCount: 0, reason: `${dst.name} has no IPv6 address` };
  }

  const evs: Icmpv6Event[] = [];
  const id = src.allocIcmpId();
  src.onIcmp6(id, (e) => evs.push(e));
  const err = src.sendEcho6(dstIp6, id, 1);
  if (err) {
    src.offIcmp6(id);
    return { ok: false, ndpCount: 0, reason: err };
  }
  clone.scheduler.advanceTo(clone.scheduler.now + 10_000);
  src.offIcmp6(id);

  const ndpCount = clone.traceLog.filter(
    (t) => t.protocol === 'ndp' && (t.action === 'ndp-ns' || t.action === 'ndp-na'),
  ).length;
  const reply = evs.find((e) => e.type === 'reply');
  const firstFail = evs[0];
  const detail = reply
    ? 'reply received'
    : firstFail?.type === 'unreachable'
      ? `ICMPv6 ${firstFail.code} unreachable`
      : firstFail?.type === 'time-exceeded'
        ? 'hop limit exceeded'
        : firstFail?.type === 'send-error'
          ? firstFail.message
          : 'timed out';

  return {
    ok: Boolean(reply),
    ndpCount,
    reason: detail,
  };
}

function runIsolatedTraceroute(
  sourceNet: Network,
  srcIdOrName: string,
  dstIdOrName: string,
  maxHops = 10,
): { hops: string[]; reached: boolean; reason: string } {
  const clone = isolatedNetwork(sourceNet);

  const src = findByIdOrName(clone, srcIdOrName);
  const dst = findByIdOrName(clone, dstIdOrName);
  if (!(src instanceof IpDevice) || !(dst instanceof IpDevice)) {
    return { hops: [], reached: false, reason: 'missing source or destination IP device' };
  }
  const dstIp = dst.interfaces.find((i) => i.ip)?.ip?.addr;
  if (dstIp === undefined) {
    return { hops: [], reached: false, reason: `${dst.name} has no IPv4 address` };
  }

  const hops: string[] = [];
  for (let ttl = 1; ttl <= maxHops; ttl++) {
    const evs: IcmpEvent[] = [];
    const id = src.allocIcmpId();
    src.onIcmp(id, (e) => evs.push(e));
    const err = src.sendEcho(dstIp, id, ttl, ttl);
    if (err) {
      src.offIcmp(id);
      return { hops, reached: false, reason: err };
    }
    clone.scheduler.advanceTo(clone.scheduler.now + 5_000);
    src.offIcmp(id);

    const ev = evs[0];
    if (!ev) {
      return { hops, reached: false, reason: `hop ${ttl} timed out` };
    }
    if (ev.type === 'time-exceeded') {
      hops.push(ipToString(ev.from));
      continue;
    }
    if (ev.type === 'reply') {
      hops.push(ipToString(ev.from));
      return { hops, reached: true, reason: `reached ${ipToString(dstIp)} in ${hops.length} hops` };
    }
    return {
      hops,
      reached: false,
      reason: ev.type === 'unreachable' ? `ICMP ${ev.code} unreachable` : ev.message,
    };
  }
  return { hops, reached: false, reason: 'max hops reached' };
}

function checkOspfFailover(net: Network, check: Extract<LabCheck, { check: 'ospfFailover' }>) {
  const clone = isolatedNetwork(net);
  const router = findByIdOrName(clone, check.router);
  const dest = findByIdOrName(clone, check.destination);
  const target = dest?.interfaces.find((iface) => iface.ip)?.ip?.addr;
  if (!(router instanceof IpDevice) || target === undefined) {
    return { pass: false, detail: 'Set up the router and a destination IPv4 address first.' };
  }
  const primary = router.lookupRoute(target);
  const port = primary && router.getInterface(primary.ifaceName);
  const link = port?.link ?? port?.parent?.link;
  if (primary?.kind !== 'ospf' || !link) {
    return { pass: false, detail: 'The router needs an active OSPF route to the destination.' };
  }
  clone.disconnect(link.id);
  convergeIfStp(clone);
  const alternate = router.lookupRoute(target);
  if (alternate?.kind !== 'ospf' || alternate.ifaceName === primary.ifaceName) {
    return { pass: false, detail: `No backup OSPF route after a simulated failure on ${router.name} ${primary.ifaceName}.` };
  }
  const forward = runPing(clone, check.source, check.destination);
  const reverse = runPing(clone, check.destination, check.source);
  return {
    pass: forward.ok && reverse.ok,
    detail: forward.ok && reverse.ok
      ? `Simulated link failure: traffic moved from ${primary.ifaceName} to ${alternate.ifaceName}. Both pings replied.`
      : `The backup route uses ${alternate.ifaceName}, but a ping failed: ${forward.ok ? reverse.reason : forward.reason}.`,
  };
}

function checkSecurityViolation(
  net: Network,
  lab: LabDefinition,
  check: Extract<LabCheck, { check: 'portSecurity' }>,
) {
  const clone = isolatedNetwork(net);
  const sw = findByIdOrName(clone, check.device);
  const client = findByIdOrName(clone, check.authorized ?? '');
  const port = sw?.getInterface(check.port);
  if (!(sw instanceof SwitchDevice) || !client || !port?.link || !port.operationalUp) {
    return { pass: false, detail: 'Connect and enable the secured port and the authorized device.' };
  }
  const ping = lab.checks.find((c) => c.check === 'ping' && c.success && c.source === check.authorized);
  if (ping?.check !== 'ping') {
    return { pass: false, detail: 'The exercise needs a passing ping check from the authorized device.' };
  }
  if (!runPing(clone, ping.source, ping.destination).ok) {
    return { pass: false, detail: 'The authorized device could not reach its target.' };
  }
  const security = sw.getPortSecurity(port.name);
  if (!client.interfaces.some((i) => security.learnedMacs.includes(i.mac))) {
    return { pass: false, detail: `Traffic from ${client.name} did not enter ${sw.name}:${port.name}.` };
  }
  const extraMac = clone.nextMac();
  const before = security.violationCount;
  const peer = port.link.other(port);
  peer.send({
    srcMac: extraMac,
    dstMac: BROADCAST_MAC,
    payload: { kind: 'arp', op: 'request', senderMac: extraMac, senderIp: 0, targetIp: 0, targetMac: null },
  });
  clone.scheduler.advanceTo(clone.now + port.link.latency);
  const dropped = security.violationCount > before && !security.learnedMacs.includes(extraMac);
  const correctState = security.violation === 'shutdown'
    ? port.up && port.errDisabled && !port.operationalUp
    : port.operationalUp && !port.errDisabled;
  return {
    pass: dropped && correctState,
    detail: dropped && correctState
      ? `Test frame dropped. ${security.violation === 'shutdown' ? 'The port became error-disabled.' : 'The port stayed operational.'}`
      : 'The secured port did not enforce the selected violation mode during the test.',
  };
}

function resolveForCheck(net: Network, src: IpDevice, hostname: string, fallbackHostname?: string) {
  const server = src.nameserver;
  let answer: DnsResult = 'timeout';
  let name = hostname;
  if (server !== null) {
    const query = (host: string) => {
      src.resolveDns(host, server, (result) => { answer = result; });
      net.scheduler.advanceTo(net.now + 5000);
    };
    query(name);
    if (answer === null && fallbackHostname) {
      name = fallbackHostname;
      query(name);
    }
  }
  return { answer: answer as DnsResult, name };
}

function checkLabel(c: LabCheck): string {
  switch (c.check) {
    case 'interfaceIPv4':
      return `${c.device} ${c.port} = ${c.address}/${c.prefix}`;
    case 'interfaceUp':
      return `${c.device} ${c.port} operational UP`;
    case 'linkPresent':
      return `Link ${c.link.a.device}:${c.link.a.port} ↔ ${c.link.b.device}:${c.link.b.port}`;
    case 'gateway':
      return `${c.device} gateway ${c.address}`;
    case 'routePresent':
      return `${c.device} route ${c.network}/${c.prefix} via ${c.via}`;
    case 'ping':
      return `Ping ${c.source} → ${c.destination}`;
    case 'coldArpExchange':
      return `Cold ARP exchange ${c.source} → ${c.destination}`;
    case 'switchPortVlan':
      return c.mode === 'access'
        ? `${c.device} ${c.port} access VLAN ${c.accessVlan ?? 1}`
        : `${c.device} ${c.port} trunk${c.allowedVlan ? ` allowing VLAN ${c.allowedVlan}` : ''}`;
    case 'subinterface':
      return `${c.device} ${c.port} (dot1q ${c.vlanId}) = ${c.address}/${c.prefix}`;
    case 'tracerouteHops':
      return `Traceroute ${c.source} → ${c.destination}`;
    case 'stpRoot':
      return `${c.device} elected STP Root Bridge`;
    case 'stpConverged':
      return `STP loop blocked (>= ${c.blockedMin} alternate port)`;
    case 'dhcpEnabled':
      return `${c.device} DHCP server enabled`;
    case 'ipInRange':
      return `${c.device} ${c.port} ${c.leaseFrom ? `leases from ${c.leaseFrom}` : 'address'} in ${c.start}–${c.end}/${c.prefix}`;
    case 'dnsResolve':
      return `${c.source} resolves ${c.hostname} -> ${c.expectedIp}`;
    case 'httpGetCheck':
      return `HTTP GET ${c.url} -> ${c.expectedStatus}`;
    case 'wifiAssociated':
      return `${c.client} associated to ${c.ap} (${c.ssid})`;
    case 'dynamicRoute':
      return `${c.device} learns ${c.network}/${c.prefix} via ${c.protocol.toUpperCase()}`;
    case 'ospfNeighbors':
      return `${c.device} has >= ${c.minCount} FULL OSPF neighbor(s)`;
    case 'ospfFailover':
      return `OSPF restores connectivity through another link on ${c.router}`;
    case 'aclRulePresent':
      return `${c.device} ACL ${c.verdict === 'drop' ? 'deny' : 'permit'}${c.proto ? ` ${c.proto}` : ''}`;
    case 'natEnabled':
      return `${c.device} Overload NAT enabled on ${c.outIface}`;
    case 'ipv6RoutingEnabled':
      return `${c.device} IPv6 unicast routing enabled`;
    case 'ping6':
      return `IPv6 Ping ${c.source} → ${c.destination}`;
    case 'ndpExchange':
      return `NDP Neighbor Discovery ${c.source} → ${c.destination}`;
    case 'portSecurity':
      return `${c.device}:${c.port} port security ${c.requireViolation ? 'blocks an extra source MAC' : 'enabled'}${c.maxMacs ? ` (max ${c.maxMacs})` : ''}`;
    case 'l3RoutingEnabled':
      return `${c.device} Layer 3 IP routing enabled`;
    case 'sviIPv4':
      return `${c.device} Vlan${c.vlanId} = ${c.address}/${c.prefix}`;
  }
}

export function gradeLab(net: Network, lab: LabDefinition): LabGradeReport {
  const results: LabCheckResult[] = lab.checks.map((c, index) => {
    const label = checkLabel(c);
    switch (c.check) {
      case 'interfaceIPv4': {
        const dev = findByIdOrName(net, c.device);
        const iface = dev?.getInterface(c.port);
        if (!iface?.ip) return { index, label, pass: false, detail: 'no IPv4 configured' };
        const got = `${ipToString(iface.ip.addr)}/${iface.ip.prefix}`;
        const pass = ipToString(iface.ip.addr) === c.address && iface.ip.prefix === c.prefix;
        return { index, label, pass, detail: `current: ${got}` };
      }
      case 'interfaceUp': {
        const dev = findByIdOrName(net, c.device);
        const iface = dev?.getInterface(c.port);
        if (!iface) return { index, label, pass: false, detail: 'interface not found' };
        const pass = iface.operationalUp;
        const detail = !iface.up ? 'administratively down' : !iface.link ? 'no cable attached' : 'up/up';
        return { index, label, pass, detail };
      }
      case 'linkPresent': {
        const aDev = findByIdOrName(net, c.link.a.device);
        const bDev = findByIdOrName(net, c.link.b.device);
        const aIface = aDev?.getInterface(c.link.a.port);
        const bIface = bDev?.getInterface(c.link.b.port);
        const pass = Boolean(aIface?.link && bIface && aIface.link.other(aIface) === bIface);
        return { index, label, pass, detail: pass ? 'connected' : 'missing required link' };
      }
      case 'gateway': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const def = dev.staticRoutes.find((r) => r.prefix === 0);
        const got = def && def.via !== null ? ipToString(def.via) : 'none';
        return { index, label, pass: got === c.address, detail: `gateway: ${got}` };
      }
      case 'routePresent': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const netNum = parseIp(c.network);
        if (netNum === null) return { index, label, pass: false, detail: 'invalid check network' };
        const match = dev.staticRoutes.find(
          (r) =>
            r.dest === networkOf(netNum, c.prefix) &&
            r.prefix === c.prefix &&
            r.via !== null &&
            ipToString(r.via) === c.via,
        );
        return {
          index,
          label,
          pass: Boolean(match),
          detail: match ? 'present' : 'missing static route',
        };
      }
      case 'ping': {
        const probe = runIsolatedPing(net, c.source, c.destination);
        return {
          index,
          label,
          pass: probe.ok === c.success,
          detail: probe.reason,
        };
      }
      case 'coldArpExchange': {
        const probe = runIsolatedPing(net, c.source, c.destination);
        const pass = probe.ok && probe.arpCount >= 2;
        return {
          index,
          label,
          pass,
          detail: pass
            ? `${probe.arpCount} ARP frames observed`
            : `${probe.reason} (ARP frames: ${probe.arpCount})`,
        };
      }
      case 'switchPortVlan': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof SwitchDevice)) return { index, label, pass: false, detail: 'not a switch' };
        const cfg = dev.getPortConfig(c.port);
        if (cfg.mode !== c.mode) {
          return { index, label, pass: false, detail: `current mode: ${cfg.mode}` };
        }
        if (c.mode === 'access' && c.accessVlan !== undefined) {
          const pass = cfg.accessVlan === c.accessVlan;
          return { index, label, pass, detail: `access VLAN ${cfg.accessVlan}` };
        }
        if (c.mode === 'trunk' && c.allowedVlan !== undefined) {
          const pass = dev.isVlanAllowed(c.port, c.allowedVlan);
          return {
            index,
            label,
            pass,
            detail: `allowed: ${cfg.allowedVlans === 'all' ? 'all' : cfg.allowedVlans.join(',')}`,
          };
        }
        return { index, label, pass: true, detail: cfg.mode };
      }
      case 'subinterface': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const iface = dev.getInterface(c.port);
        if (!iface || !iface.parent) return { index, label, pass: false, detail: 'subinterface not found' };
        if (iface.vlanId !== c.vlanId) {
          return { index, label, pass: false, detail: `dot1q: ${iface.vlanId ?? 'unset'}` };
        }
        if (!iface.ip) return { index, label, pass: false, detail: 'no IPv4 configured' };
        const got = `${ipToString(iface.ip.addr)}/${iface.ip.prefix}`;
        const pass = ipToString(iface.ip.addr) === c.address && iface.ip.prefix === c.prefix && iface.up;
        return { index, label, pass, detail: `${got} (${iface.up ? 'up' : 'down'})` };
      }
      case 'tracerouteHops': {
        const tr = runIsolatedTraceroute(net, c.source, c.destination);
        const match =
          tr.reached &&
          tr.hops.length === c.expectedHops.length &&
          tr.hops.every((h, idx) => h === c.expectedHops[idx]);
        return {
          index,
          label,
          pass: match,
          detail: tr.hops.length ? `hops: ${tr.hops.join(' → ')} (${tr.reason})` : tr.reason,
        };
      }
      case 'stpRoot': {
        const clone = restoreNetwork(serializeNetwork(net, {})).network;
        clone.resetDynamicState();
        convergeIfStp(clone);
        const dev = findByIdOrName(clone, c.device);
        if (!(dev instanceof SwitchDevice)) {
          return { index, label, pass: false, detail: 'not a switch' };
        }
        if (!dev.stpEnabled) {
          return { index, label, pass: false, detail: 'STP disabled' };
        }
        const sum = dev.getStpSummary();
        return {
          index,
          label,
          pass: sum.isRoot,
          detail: sum.isRoot
            ? `root (prio ${sum.bridgePriority})`
            : `current root prio ${sum.rootPriority} (${sum.rootMac})`,
        };
      }
      case 'stpConverged': {
        const clone = restoreNetwork(serializeNetwork(net, {})).network;
        clone.resetDynamicState();
        convergeIfStp(clone);
        let blocked = 0;
        for (const d of clone.devices.values()) {
          if (d instanceof SwitchDevice && d.stpEnabled) {
            for (const p of d.getStpSummary().ports) {
              if (p.role === 'alternate' && p.state === 'blocking') blocked++;
            }
          }
        }
        const pass = blocked >= c.blockedMin;
        return {
          index,
          label,
          pass,
          detail: `${blocked} alternate blocking port(s)`,
        };
      }
      case 'dhcpEnabled': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const on = Boolean(dev.dhcpServer?.enabled);
        return { index, label, pass: on, detail: on ? 'enabled' : 'disabled' };
      }
      case 'ipInRange': {
        const dev = findByIdOrName(net, c.device);
        const iface = dev?.getInterface(c.port);
        if (!iface?.ip) return { index, label, pass: false, detail: 'unassigned' };
        const lo = parseIp(c.start);
        const hi = parseIp(c.end);
        if (lo === null || hi === null) return { index, label, pass: false, detail: 'invalid range' };
        const addr = iface.ip.addr >>> 0;
        if (c.leaseFrom) {
          const server = findByIdOrName(net, c.leaseFrom);
          const binding = dev instanceof IpDevice ? dev.dhcpBinding : null;
          const hasLease = binding?.port === iface.name && binding.address === addr &&
            binding.prefix === iface.ip.prefix && server instanceof IpDevice &&
            server.hasIp(binding.serverIp) && server.dhcpServer?.enabled &&
            server.dhcpServer.leases.get(iface.mac) === addr && iface.operationalUp;
          if (!hasLease) return {
            index, label, pass: false,
            detail: `Request a DHCP lease on ${iface.name} and check for DHCPACK from ${c.leaseFrom}.`,
          };
        }
        const pass = iface.ip.prefix === c.prefix && addr >= (lo >>> 0) && addr <= (hi >>> 0);
        return {
          index,
          label,
          pass,
          detail: `current: ${ipToString(addr)}/${iface.ip.prefix}`,
        };
      }
      case 'dnsResolve': {
        const clone = isolatedNetwork(net);
        const src = findByIdOrName(clone, c.source);
        if (!(src instanceof IpDevice)) return { index, label, pass: false, detail: 'missing source' };
        if (src.nameserver === null) return { index, label, pass: false, detail: 'no DNS server set' };
        const { answer } = resolveForCheck(clone, src, c.hostname, c.fallbackHostname);
        const got = typeof answer === 'number' ? ipToString(answer) : answer ?? 'name not found';
        return { index, label, pass: got === c.expectedIp, detail: `resolved: ${got}` };
      }
      case 'httpGetCheck': {
        const target = parseHttpTarget(c.url);
        if (!target) return { index, label, pass: false, detail: 'invalid URL' };
        const clone = isolatedNetwork(net);
        const src = findByIdOrName(clone, c.source);
        if (!(src instanceof IpDevice)) return { index, label, pass: false, detail: 'missing source' };
        let dstIp = parseIp(target.host);
        let host = target.host;
        if (dstIp === null) {
          if (src.nameserver === null) return { index, label, pass: false, detail: 'no DNS server set' };
          const { answer: dnsRes, name } = resolveForCheck(clone, src, host, c.fallbackHostname);
          if (typeof dnsRes !== 'number') {
            return { index, label, pass: false, detail: `DNS failed (${dnsRes ?? 'name not found'})` };
          }
          dstIp = dnsRes;
          host = name;
        }
        let status: number | null = null;
        let errDetail = 'timeout';
        const callErr = src.httpGet(dstIp, target.port, target.path, host, 4_000, (r) => {
          if (r.ok) status = r.status;
          else errDetail = r.error;
        });
        if (callErr) return { index, label, pass: false, detail: callErr };
        clone.scheduler.advanceTo(clone.scheduler.now + 8_000);
        return {
          index,
          label,
          pass: status === c.expectedStatus,
          detail: status !== null ? `HTTP ${status}` : `failed: ${errDetail}`,
        };
      }
      case 'wifiAssociated': {
        const client = findByIdOrName(net, c.client);
        const ap = findByIdOrName(net, c.ap);
        if (!client || !(ap instanceof ApDevice)) {
          return { index, label, pass: false, detail: 'client or AP not found' };
        }
        const link = [...net.links.values()].find(
          (l) =>
            l.medium === 'wifi' &&
            ((l.a.device === client && l.b.device === ap) || (l.b.device === client && l.a.device === ap)),
        );
        if (!link) return { index, label, pass: false, detail: 'no wireless link to AP' };
        const st = link.associationStatus;
        const pass = st.ok && ap.ssid === c.ssid;
        return {
          index,
          label,
          pass,
          detail: ap.ssid !== c.ssid ? `AP SSID is "${ap.ssid}" (expected "${c.ssid}")` : st.reason,
        };
      }
      case 'dynamicRoute': {
        const clone = restoreNetwork(serializeNetwork(net, {})).network;
        clone.resetDynamicState();
        convergeIfStp(clone);
        const dev = findByIdOrName(clone, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const netNum = parseIp(c.network);
        if (netNum === null) return { index, label, pass: false, detail: 'invalid network' };
        const match = dev.routes().find(
          (r) => r.kind === c.protocol && r.dest === networkOf(netNum, c.prefix) && r.prefix === c.prefix,
        );
        return {
          index,
          label,
          pass: Boolean(match),
          detail: match
            ? `via ${match.via !== null ? ipToString(match.via) : '?'} (${match.ifaceName})`
            : `no ${c.protocol.toUpperCase()} route for ${c.network}/${c.prefix}`,
        };
      }
      case 'ospfNeighbors': {
        const clone = restoreNetwork(serializeNetwork(net, {})).network;
        clone.resetDynamicState();
        convergeIfStp(clone);
        const dev = findByIdOrName(clone, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const fullCount = [...dev.ospfNeighbors.values()].filter((n) => n.state === 'FULL').length;
        return {
          index,
          label,
          pass: fullCount >= c.minCount,
          detail: `${fullCount} FULL neighbor(s)`,
        };
      }
      case 'ospfFailover':
        return { index, label, ...checkOspfFailover(net, c) };
      case 'aclRulePresent': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const fwd = dev.fw.filter.forward;
        const match = fwd.declared && fwd.rules.some((r) => r.verdict === c.verdict && (!c.proto || r.match.proto === c.proto));
        return {
          index,
          label,
          pass: Boolean(match),
          detail: match ? 'rule configured' : 'missing matching ACL rule',
        };
      }
      case 'natEnabled': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        const nat = dev.fw.nat.postrouting;
        const match = nat.declared && nat.rules.some((r) => r.action.type === 'masquerade' && r.match.oif === c.outIface);
        return {
          index,
          label,
          pass: Boolean(match),
          detail: match ? `masquerade active on ${c.outIface}` : `no NAT rule on ${c.outIface}`,
        };
      }
      case 'ipv6RoutingEnabled': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof IpDevice)) return { index, label, pass: false, detail: 'not an IP device' };
        return {
          index,
          label,
          pass: dev.ipv6UnicastRouting,
          detail: dev.ipv6UnicastRouting ? 'ipv6 unicast-routing enabled' : 'ipv6 unicast-routing disabled',
        };
      }
      case 'ping6': {
        const probe = runIsolatedPing6(net, c.source, c.destination);
        return { index, label, pass: probe.ok === c.success, detail: probe.reason };
      }
      case 'ndpExchange': {
        const probe = runIsolatedPing6(net, c.source, c.destination);
        const pass = probe.ok && probe.ndpCount >= 2;
        return {
          index,
          label,
          pass,
          detail: pass ? `${probe.ndpCount} NDP frames observed` : `${probe.reason} (NDP frames: ${probe.ndpCount})`,
        };
      }
      case 'portSecurity': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof SwitchDevice)) {
          return { index, label, pass: false, detail: 'not a switch' };
        }
        const st = dev.portSecurity.get(c.port);
        if (!st?.enabled) {
          return { index, label, pass: false, detail: `port-security disabled on ${c.port}` };
        }
        if (c.maxMacs !== undefined && st.maxMacs !== c.maxMacs) {
          return { index, label, pass: false, detail: `max MACs=${st.maxMacs} (expected ${c.maxMacs})` };
        }
        if (c.violation !== undefined && st.violation !== c.violation) {
          return { index, label, pass: false, detail: `violation=${st.violation} (expected ${c.violation})` };
        }
        if (c.requireViolation) return { index, label, ...checkSecurityViolation(net, lab, c) };
        return {
          index,
          label,
          pass: true,
          detail: `enabled (max ${st.maxMacs}, ${st.violation})`,
        };
      }
      case 'l3RoutingEnabled': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof L3SwitchDevice)) {
          return { index, label, pass: false, detail: 'not a Layer 3 switch' };
        }
        return {
          index,
          label,
          pass: dev.ipRoutingEnabled,
          detail: dev.ipRoutingEnabled ? 'ip routing enabled' : 'ip routing disabled',
        };
      }
      case 'sviIPv4': {
        const dev = findByIdOrName(net, c.device);
        if (!(dev instanceof L3SwitchDevice)) {
          return { index, label, pass: false, detail: 'not a Layer 3 switch' };
        }
        const svi = dev.getSvi(c.vlanId);
        if (!svi?.ip) {
          return { index, label, pass: false, detail: `Vlan${c.vlanId} has no IPv4 configured` };
        }
        const got = `${ipToString(svi.ip.addr)}/${svi.ip.prefix}`;
        const op = dev.isSviOperational(c.vlanId);
        const ipMatch = ipToString(svi.ip.addr) === c.address && svi.ip.prefix === c.prefix;
        return {
          index,
          label,
          pass: ipMatch && op,
          detail: `Vlan${c.vlanId} ${got} (${op ? 'up/up' : svi.up ? 'up/down' : 'admin down'})`,
        };
      }
    }
  });

  const passedCount = results.filter((r) => r.pass).length;
  return {
    labId: lab.id,
    passedCount,
    totalCount: results.length,
    allPassed: passedCount === results.length,
    results,
  };
}
