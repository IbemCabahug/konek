import { DEFAULT_TTL, IpDevice } from '../engine/ipdevice';
import { ipToString, parseIp } from '../engine/ip';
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
    write('usage: ping [-c count] [-t ttl] <IPv4>\n');
    done();
    return null;
  }

  const dstIp = parseIp(target);
  if (dstIp === null) {
    write(`ping: invalid IPv4 address "${target}"\n`);
    done();
    return null;
  }

  const sched = device.network.scheduler;
  const id = device.allocIcmpId();
  const startedAt = sched.now;
  const sendTimes = new Map<number, number>();
  const answered = new Set<number>();
  const rtts: number[] = [];
  let sent = 0;
  let received = 0;
  let finished = false;

  write(`Pinging ${ipToString(dstIp)} with TTL=${ttl}:\n`);

  const finish = () => {
    if (finished) return;
    finished = true;
    device.offIcmp(id);
    const loss = sent ? Math.round(((sent - received) / sent) * 100) : 100;
    write(`\n--- ${ipToString(dstIp)} ping statistics ---\n`);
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

  device.onIcmp(id, (ev) => {
    if (finished) return;
    switch (ev.type) {
      case 'reply': {
        if (answered.has(ev.seq)) break;
        answered.add(ev.seq);
        received++;
        const rtt = sched.now - (sendTimes.get(ev.seq) ?? sched.now);
        rtts.push(rtt);
        write(
          `Reply from ${ipToString(ev.from)}: seq=${ev.seq} ttl=${ev.ttl} time=${rtt.toFixed(1)} ms\n`,
        );
        maybeFinish(ev.seq);
        break;
      }
      case 'time-exceeded': {
        const seq = ev.seq ?? sent;
        answered.add(seq);
        write(`From ${ipToString(ev.from)} seq=${seq}: Time to live exceeded\n`);
        maybeFinish(seq);
        break;
      }
      case 'unreachable': {
        const seq = ev.seq ?? sent;
        answered.add(seq);
        const label = ev.code === 'net' ? 'Net' : ev.code === 'host' ? 'Host' : 'Port';
        write(`From ${ipToString(ev.from)} seq=${seq}: Destination ${label} Unreachable\n`);
        maybeFinish(seq);
        break;
      }
      case 'send-error': {
        const seq = ev.seq ?? sent;
        answered.add(seq);
        write(`From ${device.name} seq=${seq}: ${ev.message}\n`);
        maybeFinish(seq);
        break;
      }
    }
  });

  const sendOne = () => {
    if (finished) return;
    const seq = ++sent;
    sendTimes.set(seq, sched.now);
    const err = device.sendEcho(dstIp, id, seq, ttl);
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
