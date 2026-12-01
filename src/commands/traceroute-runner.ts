import { IpDevice } from '../engine/ipdevice';
import { ipToString, parseIp } from '../engine/ip';
import { ipv6ToString, parseIpv6 } from '../engine/ipv6';
import type { Running } from './types';

const HOP_TIMEOUT_MS = 2500;
const NEXT_HOP_DELAY_MS = 80;

export function runTracerouteCommand(
  device: IpDevice,
  args: string[],
  write: (s: string) => void,
  done: () => void,
): Running | null {
  let maxHops = 10;
  let target: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-m') {
      const n = Number(args[++i]);
      if (!Number.isInteger(n) || n < 1 || n > 30) {
        write('traceroute: invalid max hops (expected integer 1..30)\n');
        done();
        return null;
      }
      maxHops = n;
    } else if (a.startsWith('-')) {
      write(`traceroute: unsupported flag "${a}" (supported: -m <max-hops>)\n`);
      done();
      return null;
    } else if (!target) {
      target = a;
    } else {
      write(`traceroute: unexpected argument "${a}"\n`);
      done();
      return null;
    }
  }

  if (!target) {
    write('usage: traceroute [-m max-hops] <IPv4|IPv6>\n');
    done();
    return null;
  }

  const isV6 = target.includes(':');
  const dstV4 = isV6 ? null : parseIp(target);
  const dstV6 = isV6 ? parseIpv6(target) : null;
  if ((!isV6 && dstV4 === null) || (isV6 && dstV6 === null)) {
    write(`traceroute: invalid ${isV6 ? 'IPv6' : 'IPv4'} address "${target}"\n`);
    done();
    return null;
  }

  const dstLabel = isV6 ? ipv6ToString(dstV6!) : ipToString(dstV4!);
  const sched = device.network.scheduler;
  const id = device.allocIcmpId();
  let currentTtl = 0;
  let sentAt = 0;
  let awaiting = false;
  let finished = false;
  let timer: ReturnType<typeof sched.schedule> | null = null;

  write(`Tracing route to ${dstLabel} over a maximum of ${maxHops} hops:\n`);

  const finish = (note?: string) => {
    if (finished) return;
    finished = true;
    awaiting = false;
    if (timer) {
      sched.cancel(timer);
      timer = null;
    }
    if (isV6) device.offIcmp6(id);
    else device.offIcmp(id);
    if (note) write(note);
    done();
  };

  const scheduleNext = () => {
    if (finished) return;
    if (currentTtl >= maxHops) {
      finish('Trace stopped: max hops reached.\n');
      return;
    }
    sched.schedule(NEXT_HOP_DELAY_MS, sendHop);
  };

  const handleHopEvent = (
    type: 'reply' | 'time-exceeded' | 'unreachable' | 'send-error',
    fromStr: string,
    seqVal: number | null,
    code?: string,
    msg?: string,
  ) => {
    if (finished || !awaiting) return;
    const seq = type === 'reply' ? seqVal : (seqVal ?? currentTtl);
    if (seq !== currentTtl) return;

    awaiting = false;
    if (timer) {
      sched.cancel(timer);
      timer = null;
    }
    const rtt = (sched.now - sentAt).toFixed(1);
    const hopCol = String(currentTtl).padStart(2);

    switch (type) {
      case 'time-exceeded':
        write(` ${hopCol}   ${fromStr.padEnd(16)} ${rtt} ms\n`);
        scheduleNext();
        break;
      case 'reply':
        write(` ${hopCol}   ${fromStr.padEnd(16)} ${rtt} ms\n`);
        finish('Trace complete.\n');
        break;
      case 'unreachable': {
        const tag = code === 'net' ? '!N' : code === 'host' ? '!H' : '!P';
        write(` ${hopCol}   ${fromStr.padEnd(16)} ${rtt} ms  (${tag} unreachable)\n`);
        finish('Trace stopped: destination unreachable.\n');
        break;
      }
      case 'send-error':
        write(` ${hopCol}   *   ${msg ?? 'Send error'}\n`);
        finish('Trace stopped.\n');
        break;
    }
  };

  if (isV6) {
    device.onIcmp6(id, (ev) => {
      handleHopEvent(
        ev.type,
        'from' in ev ? ipv6ToString(ev.from) : device.name,
        ev.seq,
        ev.type === 'unreachable' ? ev.code : undefined,
        ev.type === 'send-error' ? ev.message : undefined,
      );
    });
  } else {
    device.onIcmp(id, (ev) => {
      handleHopEvent(
        ev.type,
        'from' in ev ? ipToString(ev.from) : device.name,
        ev.seq,
        ev.type === 'unreachable' ? ev.code : undefined,
        ev.type === 'send-error' ? ev.message : undefined,
      );
    });
  }

  const sendHop = () => {
    if (finished) return;
    currentTtl += 1;
    sentAt = sched.now;
    awaiting = true;

    const err = isV6
      ? device.sendEcho6(dstV6!, id, currentTtl, currentTtl)
      : device.sendEcho(dstV4!, id, currentTtl, currentTtl);
    if (err) {
      awaiting = false;
      write(` ${String(currentTtl).padStart(2)}   *   ${err}\n`);
      finish('Trace stopped.\n');
      return;
    }

    const expectedTtl = currentTtl;
    timer = sched.schedule(HOP_TIMEOUT_MS, () => {
      if (finished || !awaiting || currentTtl !== expectedTtl) return;
      awaiting = false;
      timer = null;
      write(` ${String(expectedTtl).padStart(2)}   *   Request timed out.\n`);
      scheduleNext();
    });
  };

  sendHop();
  return { cancel: () => finish('^C\n') };
}
