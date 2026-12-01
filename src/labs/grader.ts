import {
  IpDevice,
  Network,
  SwitchDevice,
  ipToString,
  networkOf,
  parseIp,
  restoreNetwork,
  serializeNetwork,
  type IcmpEvent,
} from '../engine';
import type { LabCheck, LabCheckResult, LabDefinition, LabGradeReport } from './types';

function findByIdOrName(net: Network, idOrName: string) {
  return (
    net.devices.get(idOrName) ??
    [...net.devices.values()].find((d) => d.name === idOrName) ??
    null
  );
}

function convergeIfStp(net: Network): void {
  const hasStp = [...net.devices.values()].some(
    (d) => d instanceof SwitchDevice && d.stpEnabled,
  );
  if (hasStp) {
    net.scheduler.advanceTo(net.scheduler.now + 10_000);
  }
}

function runIsolatedPing(
  sourceNet: Network,
  srcIdOrName: string,
  dstIdOrName: string,
): { ok: boolean; arpCount: number; reason: string } {
  const clone = restoreNetwork(serializeNetwork(sourceNet, {})).network;
  clone.resetDynamicState();
  convergeIfStp(clone);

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

function runIsolatedTraceroute(
  sourceNet: Network,
  srcIdOrName: string,
  dstIdOrName: string,
  maxHops = 10,
): { hops: string[]; reached: boolean; reason: string } {
  const clone = restoreNetwork(serializeNetwork(sourceNet, {})).network;
  clone.resetDynamicState();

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
