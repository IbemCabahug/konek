import type { DhcpApp } from '../engine/types';
import type { IpDevice } from '../engine/ipdevice';
import { ipToString, parseIp } from '../engine/ip';
import type { Running } from './types';

const DHCP_TIMEOUT_MS = 2500;
const HTTP_TIMEOUT_MS = 3000;

export function parseHttpTarget(raw: string): { host: string; port: number; path: string } | null {
  let clean = raw.trim();
  if (!clean) return null;
  if (/^https:\/\//i.test(clean)) return null; // TLS not supported in educational subset
  clean = clean.replace(/^http:\/\//i, '');
  const slash = clean.indexOf('/');
  const authority = slash >= 0 ? clean.slice(0, slash) : clean;
  const path = slash >= 0 ? clean.slice(slash) || '/' : '/';
  if (!authority) return null;
  const colon = authority.indexOf(':');
  const host = colon >= 0 ? authority.slice(0, colon) : authority;
  if (!host) return null;
  let port = 80;
  if (colon >= 0) {
    const parsedPort = Number(authority.slice(colon + 1));
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) return null;
    port = parsedPort;
  }
  return { host, port, path };
}

export function runDhcpRenew(
  device: IpDevice,
  write: (s: string) => void,
  done: () => void,
): Running | null {
  const iface = device.interfaces.find((i) => !i.parent && i.operationalUp) ?? null;
  if (!iface) {
    write('DHCP failed: no operational physical interface connected.\n');
    done();
    return null;
  }

  const sched = device.network.scheduler;
  const xid = device.nextDhcpXid();
  let stage: 'discover' | 'request' | 'done' = 'discover';
  let timer: ReturnType<typeof sched.schedule> | null = null;

  const cleanup = () => {
    device.dhcpListeners.delete(listener);
    if (timer) {
      sched.cancel(timer);
      timer = null;
    }
  };

  const finish = (msg?: string) => {
    if (stage === 'done') return;
    stage = 'done';
    cleanup();
    if (msg) write(msg);
    done();
  };

  const listener = (app: DhcpApp) => {
    if (stage === 'done' || app.xid !== xid || app.clientMac !== iface.mac) return;
    if (app.op === 'offer' && stage === 'discover' && app.yourIp !== undefined) {
      stage = 'request';
      const prefix = app.prefix ?? 24;
      write(
        `DHCPOFFER: ${ipToString(app.yourIp)}/${prefix} from ${app.serverIp !== undefined ? ipToString(app.serverIp) : 'server'}\n`,
      );
      device.sendDhcpClient(iface, {
        kind: 'dhcp',
        op: 'request',
        xid,
        clientMac: iface.mac,
        yourIp: app.yourIp,
        prefix,
        serverIp: app.serverIp,
      });
      return;
    }
    if (app.op === 'ack' && stage === 'request' && app.yourIp !== undefined) {
      const prefix = app.prefix ?? 24;
      device.setIp(iface.name, app.yourIp, prefix);
      device.delRoute(0, 0);
      if (app.router !== undefined && app.router !== null) {
        device.addRoute(0, 0, app.router, iface.name);
      }
      if (app.dns !== undefined) {
        device.nameserver = app.dns;
      }
      write(
        `DHCPACK: bound ${ipToString(app.yourIp)}/${prefix}` +
          (app.router != null ? ` gw=${ipToString(app.router)}` : '') +
          (app.dns != null ? ` dns=${ipToString(app.dns)}` : '') +
          '\n',
      );
      finish();
    }
  };

  device.dhcpListeners.add(listener);
  write(`DHCPDISCOVER on ${iface.name} (${iface.mac})...\n`);
  const sent = device.sendDhcpClient(iface, {
    kind: 'dhcp',
    op: 'discover',
    xid,
    clientMac: iface.mac,
  });
  if (!sent) {
    finish('DHCP failed: unable to transmit broadcast frame.\n');
    return null;
  }

  timer = sched.schedule(DHCP_TIMEOUT_MS, () => {
    finish('DHCP timed out: no DHCP server responded on this LAN.\n');
  });

  return { cancel: () => finish('^C\n') };
}

export function runNslookup(
  device: IpDevice,
  args: string[],
  write: (s: string) => void,
  done: () => void,
): Running | null {
  if (args.length < 1 || args.length > 2) {
    write('usage: nslookup <hostname> [<dns-server-ip>]\n');
    done();
    return null;
  }
  const hostname = args[0];
  let server = device.nameserver;
  if (args[1]) {
    const parsed = parseIp(args[1]);
    if (parsed === null) {
      write(`nslookup: invalid DNS server IP "${args[1]}"\n`);
      done();
      return null;
    }
    server = parsed;
  }
  if (server === null) {
    write('nslookup: no DNS server configured (set DNS in Configure or pass <dns-server-ip>)\n');
    done();
    return null;
  }

  let finished = false;
  write(`Server:  ${ipToString(server)}\n`);
  device.resolveDns(hostname, server, (res) => {
    if (finished) return;
    finished = true;
    if (res === 'timeout') {
      write(`** DNS request to ${ipToString(server!)} timed out.\n`);
    } else if (res === 'refused') {
      write(`** DNS query refused by ${ipToString(server!)} (service off).\n`);
    } else if (res === null) {
      write(`** ${ipToString(server!)} cannot find ${hostname}: Non-existent domain (NXDOMAIN)\n`);
    } else {
      write(`Name:    ${hostname}\nAddress: ${ipToString(res)}\n`);
    }
    done();
  });

  return {
    cancel: () => {
      if (!finished) {
        finished = true;
        write('^C\n');
        done();
      }
    },
  };
}

export function runHttpCurl(
  device: IpDevice,
  args: string[],
  write: (s: string) => void,
  done: () => void,
): Running | null {
  if (args.length !== 1) {
    write('usage: curl [http://]<host>[:port][/path]\n');
    done();
    return null;
  }
  const parsed = parseHttpTarget(args[0]);
  if (!parsed) {
    write(`curl: invalid HTTP URL "${args[0]}" (HTTPS is not modeled)\n`);
    done();
    return null;
  }

  let finished = false;
  const finish = (msg?: string) => {
    if (finished) return;
    finished = true;
    if (msg) write(msg);
    done();
  };

  const fetchIp = (dstIp: number) => {
    if (finished) return;
    const err = device.httpGet(dstIp, parsed.port, parsed.path, parsed.host, HTTP_TIMEOUT_MS, (res) => {
      if (res.ok) {
        finish(`HTTP/1.1 ${res.status} ${res.reason}\n\n${res.body}\n`);
      } else {
        finish(`curl: connection failed (${res.error})\n`);
      }
    });
    if (err) finish(`curl: ${err}\n`);
  };

  const literal = parseIp(parsed.host);
  if (literal !== null) {
    fetchIp(literal);
  } else {
    if (device.nameserver === null) {
      finish(`curl: could not resolve host "${parsed.host}" (no DNS server configured)\n`);
      return null;
    }
    device.resolveDns(parsed.host, device.nameserver, (res) => {
      if (finished) return;
      if (typeof res !== 'number') {
        finish(`curl: DNS lookup failed for "${parsed.host}" (${res === null ? 'NXDOMAIN' : res})\n`);
        return;
      }
      fetchIp(res);
    });
  }

  return { cancel: () => finish('^C\n') };
}
