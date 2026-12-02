import { ipToString, networkOf, type U32 } from './ip';
import { ipv6ToString, type U128 } from './ipv6';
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

const DROP_ACTIONS = new Set([
  'drop',
  'acl-deny',
  'route-miss',
  'ttl-exceeded',
  'arp-timeout',
  'ndp-timeout',
  'auth-fail',
]);

function isDropTrace(ev: TraceEvent): boolean {
  if (DROP_ACTIONS.has(ev.action)) return true;
  return /drop|deny|fail|timeout/.test(ev.action);
}

function findDropTrace(traces: TraceEvent[], startIdx: number): TraceEvent | null {
  const slice = traces.slice(startIdx);
  const prioritized = slice.find(
    (ev) =>
      ev.action === 'acl-deny' ||
      ev.action === 'drop' ||
      ev.action === 'auth-fail' ||
      ev.action === 'route-miss' ||
      ev.action === 'ttl-exceeded',
  );
  if (prioritized) return prioritized;
  return slice.find(isDropTrace) ?? null;
}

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
 * Send one real ICMP (or ICMPv6 fallback) echo probe between two network devices
 * using the discrete-event engine so real forwarding, ACLs, port-security, Wi-Fi
 * associations, NAT, and wire transfers run identically to Terminal `ping`.
 */
export function sendSimplePdu(
  net: Network,
  srcId: string,
  dstId: string,
  onDone: (result: PduResult) => void,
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

  const v4Target = pickIpv4Target(src, dst);
  const v6Target = v4Target || dst instanceof L3SwitchDevice ? null : pickIpv6Target(src, dst);
  if (!v4Target && !v6Target) {
    const msg = `Both ${src.name} and ${dst.name} need a configured IPv4 or IPv6 address.`;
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

  const protocol: 'ICMP' | 'ICMPv6' = v4Target ? 'ICMP' : 'ICMPv6';
  const targetIp = v4Target ? ipToString(v4Target.dstIp) : ipv6ToString(v6Target!.dstIp6);
  const traceStartIdx = net.traceLog.length;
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

  const finishFailure = (fallbackReason: string) => {
    if (settled) return;
    settled = true;
    cleanup();
    const drop = findDropTrace(net.traceLog, traceStartIdx);
    const reason = drop?.reason ?? fallbackReason;
    const dropDeviceId = drop?.deviceId && drop.deviceId !== 'sim' ? drop.deviceId : undefined;
    const dropDeviceName = dropDeviceId ? drop?.deviceName : undefined;
    const summary = dropDeviceName
      ? `✗ Dropped at ${dropDeviceName}: ${reason}`
      : `✗ Delivery failed (${src.name} → ${dst.name}): ${reason}`;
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

  if (protocol === 'ICMP' && v4Target) {
    src.onIcmp(id, (ev) => {
      if (ev.type === 'reply' && ev.seq === seq) {
        finishSuccess();
      } else if (ev.type === 'unreachable') {
        finishFailure(`Destination ${ev.code} unreachable`);
      } else if (ev.type === 'time-exceeded') {
        finishFailure('TTL exceeded in transit');
      } else if (ev.type === 'send-error') {
        finishFailure(ev.message);
      }
    });
    timer = net.scheduler.schedule(PDU_TIMEOUT_MS, () => {
      finishFailure(`Request timed out (${targetIp})`);
    });
    const sendErr = src.sendEcho(v4Target.dstIp, id, seq);
    if (sendErr) finishFailure(sendErr);
  } else if (v6Target) {
    src.onIcmp6(id, (ev) => {
      if (ev.type === 'reply' && ev.seq === seq) {
        finishSuccess();
      } else if (ev.type === 'unreachable') {
        finishFailure(`Destination ${ev.code} unreachable`);
      } else if (ev.type === 'time-exceeded') {
        finishFailure('Hop limit exceeded in transit');
      } else if (ev.type === 'send-error') {
        finishFailure(ev.message);
      }
    });
    timer = net.scheduler.schedule(PDU_TIMEOUT_MS, () => {
      finishFailure(`Request timed out (${targetIp})`);
    });
    const sendErr = src.sendEcho6(v6Target.dstIp6, id, seq);
    if (sendErr) finishFailure(sendErr);
  }

  return {
    cancel: () => {
      if (settled) return;
      settled = true;
      cleanup();
    },
  };
}
