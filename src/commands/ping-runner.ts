import { DEFAULT_TTL, IpDevice } from '../engine/ipdevice';
import { ipToString, parseIp } from '../engine/ip';
import { ipv6ToString, parseIpv6 } from '../engine/ipv6';
import type { Running } from './types';

const INTERVAL_MS = 1000;
const TIMEOUT_MS = 2000;

export function runPingCommand(
  device: IpDevice,
  args: string[],
  write: (s: string) => void,
  done: () => void,
): Running | null {
  let count = 4;
  let ttl = DEFAULT_TTL;
  let target: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-c') {
      const n = Number(args[++i]);
      if (!Number.isInteger(n) || n <= 0 || n > 20) {
        write('ping: invalid count (expected integer 1..20)\n');
        done();
        return null;
      }
      count = n;
    } else if (a === '-t') {
      const n = Number(args[++i]);
      if (!Number.isInteger(n) || n <= 0 || n > 255) {
        write('ping: invalid TTL (expected integer 1..255)\n');
        done();
        return null;
      }
      ttl = n;
    } else if (a.startsWith('-')) {
      write(`ping: unsupported flag "${a}" (supported: -c <count> -t <ttl>)\n`);
      done();
      return null;
    } else if (!target) {
      target = a;
    } else {
      write(`ping: unexpected argument "${a}"\n`);
      done();
      return null;
    }
  }

  if (!target) {
    write('usage: ping [-c count] [-t ttl] <IPv4|IPv6>\n');
    done();
    return null;
  }

  const isV6 = target.includes(':');
  const dstV4 = isV6 ? null : parseIp(target);
  const dstV6 = isV6 ? parseIpv6(target) : null;
  if ((!isV6 && dstV4 === null) || (isV6 && dstV6 === null)) {
    write(`ping: invalid ${isV6 ? 'IPv6' : 'IPv4'} address "${target}"\n`);
    done();
    return null;
  }

  const dstLabel = isV6 ? ipv6ToString(dstV6!) : ipToString(dstV4!);
  const sched = device.network.scheduler;
  const id = device.allocIcmpId();
  const startedAt = sched.now;
  const sendTimes = new Map<number, number>();
  const answered = new Set<number>();
  const rtts: number[] = [];
  let sent = 0;
  let received = 0;
  let finished = false;

  write(`Pinging ${dstLabel} with TTL=${ttl}:\n`);

  const finish = () => {
    if (finished) return;
    finished = true;
    if (isV6) device.offIcmp6(id);
    else device.offIcmp(id);
    const loss = sent ? Math.round(((sent - received) / sent) * 100) : 100;
    write(`\n--- ${dstLabel} ping statistics ---\n`);
    write(
      `${sent} packets transmitted, ${received} received, ${loss}% packet loss, time ${Math.round(
        sched.now - startedAt,
      )}ms\n`,
    );
    if (rtts.length) {
      const min = Math.min(...rtts);
      const max = Math.max(...rtts);
      const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
      write(`rtt min/avg/max = ${min.toFixed(1)}/${avg.toFixed(1)}/${max.toFixed(1)} ms\n`);
    }
    done();
  };

  const maybeFinish = (seq: number) => {
    if (seq >= count) finish();
  };

  const handleEvent = (
    type: 'reply' | 'time-exceeded' | 'unreachable' | 'send-error',
    fromStr: string,
    seqVal: number | null,
    hopVal?: number,
    code?: string,
    msg?: string,
  ) => {
    if (finished) return;
    const seq = seqVal ?? sent;
    if (type === 'reply') {
      if (answered.has(seq)) return;
      answered.add(seq);
      received++;
      const rtt = sched.now - (sendTimes.get(seq) ?? sched.now);
      rtts.push(rtt);
      write(`Reply from ${fromStr}: seq=${seq} ttl=${hopVal ?? ttl} time=${rtt.toFixed(1)} ms\n`);
      maybeFinish(seq);
    } else if (type === 'time-exceeded') {
      answered.add(seq);
      write(`From ${fromStr} seq=${seq}: Time to live exceeded\n`);
      maybeFinish(seq);
    } else if (type === 'unreachable') {
      answered.add(seq);
      const label = code === 'net' ? 'Net' : code === 'host' ? 'Host' : 'Port';
      write(`From ${fromStr} seq=${seq}: Destination ${label} Unreachable\n`);
      maybeFinish(seq);
    } else {
      answered.add(seq);
      write(`From ${device.name} seq=${seq}: ${msg ?? 'Send error'}\n`);
      maybeFinish(seq);
    }
  };

  if (isV6) {
    device.onIcmp6(id, (ev) => {
      handleEvent(
        ev.type,
        'from' in ev ? ipv6ToString(ev.from) : device.name,
        ev.seq,
        ev.type === 'reply' ? ev.hopLimit : undefined,
        ev.type === 'unreachable' ? ev.code : undefined,
        ev.type === 'send-error' ? ev.message : undefined,
      );
    });
  } else {
    device.onIcmp(id, (ev) => {
      handleEvent(
        ev.type,
        'from' in ev ? ipToString(ev.from) : device.name,
        ev.seq,
        ev.type === 'reply' ? ev.ttl : undefined,
        ev.type === 'unreachable' ? ev.code : undefined,
        ev.type === 'send-error' ? ev.message : undefined,
      );
    });
  }

  const sendOne = () => {
    if (finished) return;
    const seq = ++sent;
    sendTimes.set(seq, sched.now);
    const err = isV6
      ? device.sendEcho6(dstV6!, id, seq, ttl)
      : device.sendEcho(dstV4!, id, seq, ttl);
    if (err) {
      write(`ping: ${err}\n`);
      finish();
      return;
    }
    sched.schedule(TIMEOUT_MS, () => {
      if (finished || answered.has(seq)) return;
      answered.add(seq);
      write(`Request timed out (seq=${seq})\n`);
      maybeFinish(seq);
    });
    if (sent < count) {
      sched.schedule(INTERVAL_MS, sendOne);
    }
  };

  sendOne();
  return { cancel: finish };
}
