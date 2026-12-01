import type { IpDevice } from '../engine/ipdevice';
import { ipToString, prefixToMaskString } from '../engine/ip';
import { runPingCommand } from './ping-runner';
import { runTracerouteCommand } from './traceroute-runner';
import { runDhcpRenew, runHttpCurl, runNslookup } from './service-runners';
import type { CliMode, CliSession, Running, TermIO } from './types';

const PC_HELP = `Supported PC commands:
  ipconfig                  Show interface IPv4, mask, gateway, and DNS server
  ipconfig /renew           Request an IPv4 lease via simulated DHCP
  ipconfig /release         Release DHCP lease, gateway, and DNS server
  ping [-c N] [-t TTL] <IP> Send simulated ICMP echo probes
  tracert [-m N] <IP>       Trace hops using incrementing IPv4 TTL probes
  nslookup <host> [<dns>]   Query local simulated DNS server (A record)
  curl <url>                Fetch a virtual HTTP resource (http://host[:port]/path)
  arp -a                    Show live simulated ARP cache entries
  help | ?                  Show this command list
`;

export class HostCliSession implements CliSession {
  constructor(private device: IpDevice) {}

  getMode(): CliMode {
    return 'pc';
  }

  getPrompt(): string {
    return `${this.device.name}> `;
  }

  exec(line: string, io: TermIO, done: () => void): Running | null {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      done();
      return null;
    }

    const [cmd, ...args] = tokens;
    switch (cmd) {
      case 'help':
      case '?':
        if (args.length > 0) {
          io.write(`% Invalid arguments for "${cmd}"\n`);
        } else {
          io.write(PC_HELP);
        }
        break;

      case 'ipconfig':
        if (args.length === 0) {
          io.write(this.formatIpconfig());
        } else if (args.length === 1 && args[0].toLowerCase() === '/renew') {
          return runDhcpRenew(this.device, (s) => io.write(s), done);
        } else if (args.length === 1 && args[0].toLowerCase() === '/release') {
          this.device.releaseDhcp();
          io.write('Released DHCP configuration.\n');
        } else {
          io.write('% Unsupported ipconfig option (use ipconfig, /renew, or /release)\n');
        }
        break;

      case 'ping':
        return runPingCommand(this.device, args, (s) => io.write(s), done);

      case 'tracert':
      case 'traceroute':
        return runTracerouteCommand(this.device, args, (s) => io.write(s), done);

      case 'nslookup':
        return runNslookup(this.device, args, (s) => io.write(s), done);

      case 'curl':
      case 'http':
        return runHttpCurl(this.device, args, (s) => io.write(s), done);

      case 'arp':
        if (args.length === 1 && args[0] === '-a') {
          io.write(this.formatArp());
        } else {
          io.write('% Unsupported arp syntax (use "arp -a")\n');
        }
        break;

      default:
        io.write(`% Unknown command "${cmd}" (type "help")\n`);
        break;
    }

    done();
    return null;
  }

  private formatIpconfig(): string {
    const lines: string[] = [`Host: ${this.device.name}`];
    const defRoute = this.device.staticRoutes.find((r) => r.prefix === 0);
    for (const iface of this.device.interfaces) {
      const state = !iface.up ? 'admin-down' : iface.operationalUp ? 'up' : 'down (no link)';
      lines.push(`Interface ${iface.name} [${state}]`);
      lines.push(`  MAC Address . . . : ${iface.mac}`);
      if (iface.ip) {
        lines.push(`  IPv4 Address. . . : ${ipToString(iface.ip.addr)}/${iface.ip.prefix}`);
        lines.push(`  Subnet Mask . . . : ${prefixToMaskString(iface.ip.prefix)}`);
      } else {
        lines.push('  IPv4 Address. . . : (unconfigured)');
      }
      lines.push(
        `  Default Gateway . : ${defRoute && defRoute.via !== null ? ipToString(defRoute.via) : '(none)'}`,
      );
      lines.push(
        `  DNS Server  . . . : ${this.device.nameserver !== null ? ipToString(this.device.nameserver) : '(none)'}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private formatArp(): string {
    const entries = this.device.freshArpEntries();
    if (entries.size === 0) {
      return 'No ARP entries found.\n';
    }
    const lines = ['Internet Address      Physical Address      Interface'];
    for (const [ipAddr, entry] of entries.entries()) {
      lines.push(
        `${ipToString(ipAddr).padEnd(22)}${entry.mac.padEnd(22)}${entry.ifaceName}`,
      );
    }
    return lines.join('\n') + '\n';
  }
}
