import { ipToString, networkOf, type U32 } from './ip';
import { ipv6ToString, type U128 } from './ipv6';
import type { NetInterface } from './device';
import { IpDevice } from './ipdevice';
import { L3SwitchDevice } from './l3switch';
import type { Network } from './network';
import type { ScheduledEvent } from './scheduler';
import type { TraceEvent } from './trace';

export interface PduResult {
  ok: boolean;
  protocol: 'ICMP' | 'ICMPv6';
  srcName: string;
  dstName: string;
  targetIp: string;
  rttMs?: number;
  dropDeviceId?: string;
  dropDeviceName?: string;
  reason?: string;
  summary: string;
}

export interface PduHandle {
  cancel: () => void;
}

const PDU_TIMEOUT_MS = 3000;

const PROBE_DROP_ACTIONS = new Set(['acl-deny', 'drop', 'route-miss', 'ttl-exceeded']);

function findProbeDrop(
  traces: TraceEvent[],
  afterId: number,
  correlationId: string,
  sourceIps: ReadonlySet<string>,
  targetIp: string,
): TraceEvent | undefined {
  // Echo IDs are local to a device. Confirm only a correlated outgoing probe
  // with both addresses so another sender or a reverse probe cannot match.
  return traces.find((event) =>
    event.id > afterId &&
    event.correlationId === correlationId &&
    event.dstIp === targetIp &&
    event.srcIp !== undefined &&
    sourceIps.has(event.srcIp) &&
    PROBE_DROP_ACTIONS.has(event.action),
  );
}

function describeDownPort(iface: NetInterface): string {
  const physical = iface.parent ?? iface;
  const port = `${iface.device.name} ${physical.name}`;
  if (!iface.up || !physical.up) {
    const disabled = `${iface.device.name} ${iface.up ? physical.name : iface.name}`;
    return `${disabled} is disabled. Enable that interface in Configure.`;
  }
  if (physical.errDisabled) {
    return `${port} is error-disabled. Resolve the port security violation, then enable the port again.`;
  }
  if (!physical.link) {
    return physical.medium === 'wifi'
      ? `${port} has no Wi-Fi link. Link it to an access point and check association.`
      : `${port} has no cable. Connect it to an available Ethernet port.`;
  }
  const peer = physical.link.other(physical);
  if (!peer.up || peer.errDisabled) {
    return `${peer.device.name} ${peer.name} is ${peer.errDisabled ? 'error-disabled' : 'disabled'}. Inspect that port in Configure.`;
  }
  if (!physical.link.associationStatus.ok) {
    return `${port} is not associated. Check the Wi-Fi network name, passphrase, and access point radio.`;
  }
  return `${iface.device.name} ${iface.name} is down. Check its parent link and VLAN settings.`;
}

function dropHint(drop: TraceEvent): string {
  switch (drop.action) {
    case 'acl-deny': return 'Check the firewall access rule and its order.';
    case 'route-miss': return 'Check the routing table and the next hop for the destination network.';
    case 'ttl-exceeded': return 'Check the routing tables for a loop.';
    default: return `Inspect ${drop.iface ? `interface ${drop.iface} and ` : ''}the packet details in Packets.`;
  }
}

type ProbeFailure = 'local-route' | 'local-error' | 'neighbor' | 'unreachable' | 'hop-limit' | 'timeout';

function pickIpv4Target(src: IpDevice, dst: IpDevice | L3SwitchDevice): { dstIp: U32 } | null {
  const srcV4 = src.interfaces.filter((i) => i.ip);
  const dstV4 =
    dst instanceof L3SwitchDevice
      ? [...dst.svis.values()]
          .filter((s) => s.ip)
          .map((s) => ({ ip: s.ip!, operationalUp: dst.isSviOperational(s.vlanId) }))
      : dst.interfaces
          .filter((i) => i.ip)
          .map((i) => ({ ip: i.ip!, operationalUp: i.operationalUp }));
  if (srcV4.length === 0 || dstV4.length === 0) return null;

  for (const sIface of srcV4) {
    const sIp = sIface.ip!;
    const sNet = networkOf(sIp.addr, sIp.prefix);
    const sameSubnet = dstV4.find(
      (dIface) =>
        dIface.ip.prefix === sIp.prefix &&
        networkOf(dIface.ip.addr, dIface.ip.prefix) === sNet,
    );
    if (sameSubnet) return { dstIp: sameSubnet.ip.addr };
  }

  const dstUp = dstV4.find((i) => i.operationalUp) ?? dstV4[0];
  return { dstIp: dstUp.ip.addr };
}

function pickIpv6Target(src: IpDevice, dst: IpDevice): { dstIp6: U128 } | null {
  const srcV6 = src.interfaces.filter((i) => i.ipv6);
  const dstV6 = dst.interfaces.filter((i) => i.ipv6);
  if (srcV6.length === 0 || dstV6.length === 0) return null;
  const dstUp = dstV6.find((i) => i.operationalUp) ?? dstV6[0];
  return { dstIp6: dstUp.ipv6!.addr };
}

/**
 * Send an echo probe. Prefer IPv4 unless the caller requests a particular family.
 * It uses the discrete-event engine so forwarding, ACLs, port security, Wi-Fi
 * associations, NAT, and wire transfers run identically to Terminal `ping`.
 */
export function sendSimplePdu(
  net: Network,
  srcId: string,
  dstId: string,
  onDone: (result: PduResult) => void,
  family?: 4 | 6,
): PduHandle {
  const noop: PduHandle = { cancel: () => {} };

  if (srcId === dstId) {
    onDone({
      ok: false,
      protocol: 'ICMP',
      srcName: srcId,
      dstName: dstId,
      targetIp: '',
      reason: 'Pick two different devices to send a packet.',
      summary: 'Pick two different devices to send a packet.',
    });
    return noop;
  }

  const src = net.devices.get(srcId);
  const dst = net.devices.get(dstId);
  if (!src || !dst) {
    const reason = 'Source or destination device is no longer on the canvas.';
    onDone({
      ok: false,
      protocol: 'ICMP',
      srcName: src?.name ?? srcId,
      dstName: dst?.name ?? dstId,
      targetIp: '',
      reason,
      summary: reason,
    });
    return noop;
  }

  if (!(src instanceof IpDevice)) {
    const msg = `${src.name} (${src.kind}) is Layer-2 only — pick a PC, Server, Router, or Firewall as sender.`;
    onDone({
      ok: false,
      protocol: 'ICMP',
      srcName: src.name,
      dstName: dst.name,
      targetIp: '',
      reason: msg,
      summary: msg,
    });
    return noop;
  }

  if (!(dst instanceof IpDevice || dst instanceof L3SwitchDevice)) {
    const msg = `${dst.name} (${dst.kind}) has no IP address — pick a PC, Server, Router, Firewall, or L3 Switch as destination.`;
    onDone({
      ok: false,
      protocol: 'ICMP',
      srcName: src.name,
      dstName: dst.name,
      targetIp: '',
      reason: msg,
      summary: msg,
    });
    return noop;
  }

  // A family-specific test must never silently succeed on the other stack.
  const v4Target = family === 6 ? null : pickIpv4Target(src, dst);
  const v6Target = family === 4 || v4Target || dst instanceof L3SwitchDevice ? null : pickIpv6Target(src, dst);
  if (!v4Target && !v6Target) {
    const msg = family
      ? `Both devices need an IPv${family} address for this test.`
      : `${src.name} and ${dst.name} need addresses in the same IP version. Set IPv4 on both devices or IPv6 on both in Configure.`;
    onDone({
      ok: false,
      protocol: family === 6 ? 'ICMPv6' : 'ICMP',
      srcName: src.name,
      dstName: dst.name,
      targetIp: '',
      reason: msg,
      summary: msg,
    });
    return noop;
  }

  const protocol: 'ICMP' | 'ICMPv6' = v4Target ? 'ICMP' : 'ICMPv6';
  const targetIp = v4Target ? ipToString(v4Target.dstIp) : ipv6ToString(v6Target!.dstIp6);
  if (v4Target ? src.hasIp(v4Target.dstIp) : src.hasIpv6(v6Target!.dstIp6)) {
    const reason = `${src.name} and ${dst.name} both use ${targetIp}. Set a unique IP address on each device before testing.`;
    onDone({ ok: false, protocol, srcName: src.name, dstName: dst.name, targetIp, reason, summary: reason });
    return noop;
  }

  const srcPorts = src.interfaces.filter((iface) => v4Target ? iface.ip : iface.ipv6);
  const sourceIps = new Set(src.myIps().map(ipToString));
  const dstPort = dst instanceof IpDevice ? dst.interfaces.find((iface) =>
    v4Target ? iface.ip?.addr === v4Target.dstIp : iface.ipv6?.addr === v6Target!.dstIp6,
  ) : undefined;
  const traceStartId = net.traceLog[net.traceLog.length - 1]?.id ?? 0;
  const sentAt = net.now;
  const id = src.allocIcmpId();
  const seq = 1;

  let settled = false;
  let timer: ScheduledEvent | null = null;

  const cleanup = () => {
    if (protocol === 'ICMP') src.offIcmp(id);
    else src.offIcmp6(id);
    if (timer) {
      net.scheduler.cancel(timer);
      timer = null;
    }
  };

  const finishSuccess = () => {
    if (settled) return;
    settled = true;
    cleanup();
    const rttMs = Math.max(1, net.now - sentAt);
    onDone({
      ok: true,
      protocol,
      srcName: src.name,
      dstName: dst.name,
      targetIp,
      rttMs,
      summary: `✓ Delivered: ${src.name} → ${dst.name} (${targetIp}, ${rttMs}ms)`,
    });
  };

  const finishFailure = (failure: ProbeFailure, fallbackReason: string) => {
    if (settled) return;
    settled = true;
    cleanup();
    const drop = v4Target
      ? findProbeDrop(net.traceLog, traceStartId, `icmp:${id}:${seq}`, sourceIps, targetIp)
      : undefined;
    const reason = drop?.reason ?? fallbackReason;
    const dropDeviceId = drop?.deviceId;
    const dropDeviceName = drop?.deviceName;
    let hint: string;
    if (drop) {
      hint = dropHint(drop);
    } else if (failure === 'local-route') {
      if (srcPorts.length > 0 && srcPorts.every((iface) => !iface.operationalUp)) {
        hint = describeDownPort(srcPorts[0]);
      } else {
        hint = 'Check the source IP address and prefix, the default gateway, and any routes to the destination network.';
      }
    } else if (dstPort && !dstPort.operationalUp) {
      hint = describeDownPort(dstPort);
    } else if (failure === 'neighbor') {
      hint = 'Check the next hop’s IP address, the link, and whether both ports are in the same VLAN.';
    } else if (failure === 'unreachable') {
      hint = 'Check the routing table and the link to the next device.';
    } else if (failure === 'hop-limit') {
      hint = 'Check the routing tables for a loop.';
    } else {
      hint = 'Check both directions. Start with the links, then check IP settings, routes, and firewall rules.';
    }
    const summary = dropDeviceName
      ? `✗ Dropped at ${dropDeviceName}: ${reason}. ${hint}`
      : `✗ Delivery failed (${src.name} → ${dst.name}): ${reason}. ${hint}`;
    onDone({
      ok: false,
      protocol,
      srcName: src.name,
      dstName: dst.name,
      targetIp,
      dropDeviceId,
      dropDeviceName,
      reason,
      summary,
    });
  };

  if (v4Target) {
    src.onIcmp(id, (ev) => {
      if (ev.seq !== seq) return;
      if (ev.type === 'reply') {
        finishSuccess();
      } else if (ev.type === 'unreachable') {
        const destination = ev.code === 'net' ? 'network' : ev.code;
        finishFailure('unreachable', `${ipToString(ev.from)} reported that the destination ${destination} is unreachable`);
      } else if (ev.type === 'time-exceeded') {
        finishFailure('hop-limit', `IPv4 Time to Live expired at ${ipToString(ev.from)}`);
      } else if (ev.type === 'send-error') {
        finishFailure('neighbor', ev.message);
      }
    });
    timer = net.scheduler.schedule(PDU_TIMEOUT_MS, () => {
      finishFailure('timeout', `No echo reply from ${targetIp} before timeout`);
    });
    const sendErr = src.sendEcho(v4Target.dstIp, id, seq);
    if (sendErr) {
      if (sendErr === 'Network is unreachable') {
        finishFailure('local-route', `${src.name} has no usable route to ${targetIp}`);
      } else {
        finishFailure('local-error', sendErr);
      }
    }
  } else if (v6Target) {
    src.onIcmp6(id, (ev) => {
      if (ev.seq !== seq) return;
      if (ev.type === 'reply') {
        finishSuccess();
      } else if (ev.type === 'unreachable') {
        const destination = ev.code === 'net' ? 'network' : 'host';
        finishFailure('unreachable', `${ipv6ToString(ev.from)} reported that the destination ${destination} is unreachable`);
      } else if (ev.type === 'time-exceeded') {
        finishFailure('hop-limit', `IPv6 Hop Limit expired at ${ipv6ToString(ev.from)}`);
      } else if (ev.type === 'send-error') {
        finishFailure('neighbor', ev.message);
      }
    });
    timer = net.scheduler.schedule(PDU_TIMEOUT_MS, () => {
      finishFailure('timeout', `No echo reply from ${targetIp} before timeout`);
    });
    const sendErr = src.sendEcho6(v6Target.dstIp6, id, seq);
    if (sendErr) finishFailure('local-route', `${src.name} has no usable IPv6 route to ${targetIp}`);
  }

  return {
    cancel: () => {
      if (settled) return;
      settled = true;
      cleanup();
    },
  };
}
