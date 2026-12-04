import type { IpDevice } from '../engine/ipdevice';
import { ipToString, prefixToMaskString } from '../engine/ip';
import { ipv6CidrToString, ipv6ToString } from '../engine/ipv6';
import { runPingCommand } from './ping-runner';
import { runTracerouteCommand } from './traceroute-runner';
import { runDhcpRenew, runHttpCurl, runNslookup } from './service-runners';
import type { CliMode, CliSession, Running, TermIO } from './types';

const PC_HELP = `Supported PC commands:
  ipconfig                  Show interface IPv4, IPv6, gateway, DNS, and Wi-Fi state
  ipconfig /renew           Request an IPv4 lease via simulated DHCP
  ipconfig /release         Release DHCP lease, gateway, and DNS server
  wifi status               Show wlan0 SSID, passphrase mode, and AP association
  wifi connect <ssid> [pw]  Set Wi-Fi SSID and optional WPA2 passphrase on wlan0
  ping [-c N] [-t TTL] <IP> Send simulated ICMP / ICMPv6 echo probes (<IPv4|IPv6>)
  tracert [-m N] <IP>       Trace hops (<IPv4|IPv6>)
  nslookup <host> [<dns>]   Query local simulated DNS server (A record)
  curl <url>                Fetch a virtual HTTP resource (http://host[:port]/path)
  arp -a                    Show live simulated ARP cache entries
  ndp -a                    Show live simulated IPv6 NDP neighbor entries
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
          io.write(this.device.releaseDhcp()
            ? 'Released DHCP configuration.\n'
            : 'No DHCP configuration to release.\n');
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

      case 'ndp':
        if (args.length === 1 && args[0] === '-a') {
          io.write(this.formatNdp());
        } else {
          io.write('% Unsupported ndp syntax (use "ndp -a")\n');
        }
        break;

      case 'wifi':
        io.write(this.execWifi(args));
        break;

      default:
        io.write(`% Unknown command "${cmd}" (type "help")\n`);
        break;
    }

    done();
    return null;
  }

  private execWifi(args: string[]): string {
    const wlan = this.device.getInterface('wlan0');
    if (!wlan) return '% Device has no Wi-Fi interface (wlan0)\n';
    const sub = args[0]?.toLowerCase();
    if (!sub || (sub === 'status' && args.length === 1)) {
      const linkState = !wlan.link
        ? 'not linked to an AP'
        : wlan.link.associationStatus.reason;
      return (
        `Interface: wlan0 (${wlan.operationalUp ? 'up' : 'down'})\n` +
        `Configured SSID : ${this.device.wifiClient.ssid || '(none)'}\n` +
        `WPA2 Passphrase : ${this.device.wifiClient.passphrase ? '(set)' : '(open)'}\n` +
        `Status          : ${linkState}\n`
      );
    }
    if (sub === 'connect' && args.length >= 2) {
      const ssid = args[1];
      const passphrase = args.slice(2).join(' ');
      this.device.wifiClient = { ssid, passphrase };
      const status = wlan.link ? wlan.link.associationStatus : { ok: false, reason: 'not linked to an AP' };
      if (wlan.link) {
        this.device.network.emitTrace({
          deviceId: this.device.id,
          deviceName: this.device.name,
          iface: 'wlan0',
          protocol: 'wifi',
          action: status.ok ? 'associate' : 'auth-fail',
          medium: 'wifi',
          ssid,
          reason: status.reason,
        });
      }
      return `Wi-Fi configured for SSID "${ssid}": ${status.reason}\n`;
    }
    return '% Usage: wifi status | wifi connect <ssid> [passphrase]\n';
  }

  private formatIpconfig(): string {
    const lines: string[] = [`Host: ${this.device.name}`];
    const defRoute = this.device.staticRoutes.find((r) => r.prefix === 0);
    const defRoute6 = this.device.ipv6StaticRoutes.find((r) => r.prefix === 0);
    for (const iface of this.device.interfaces) {
      const linkReason =
        iface.medium === 'wifi' && iface.link && !iface.link.associationStatus.ok
          ? `down (${iface.link.associationStatus.reason})`
          : !iface.up
            ? 'admin-down'
            : iface.operationalUp
              ? 'up'
              : 'down (no link)';
      const medLabel = iface.medium === 'wifi' ? 'Wi-Fi' : 'Ethernet';
      lines.push(`Interface ${iface.name} (${medLabel}) [${linkReason}]`);
      lines.push(`  MAC Address . . . : ${iface.mac}`);
      if (iface.medium === 'wifi') {
        lines.push(`  Wi-Fi SSID  . . . : ${this.device.wifiClient.ssid || '(none)'}`);
      }
      if (iface.ip) {
        lines.push(`  IPv4 Address. . . : ${ipToString(iface.ip.addr)}/${iface.ip.prefix}`);
        lines.push(`  Subnet Mask . . . : ${prefixToMaskString(iface.ip.prefix)}`);
      } else {
        lines.push('  IPv4 Address. . . : (unconfigured)');
      }
      if (iface.ipv6) {
        lines.push(`  IPv6 Address. . . : ${ipv6CidrToString(iface.ipv6.addr, iface.ipv6.prefix)}`);
      }
      lines.push(
        `  Default Gateway . : ${defRoute && defRoute.via !== null ? ipToString(defRoute.via) : '(none)'}`,
      );
      if (defRoute6 && defRoute6.via !== null) {
        lines.push(`  IPv6 Gateway  . . : ${ipv6ToString(defRoute6.via)}`);
      }
      lines.push(
        `  DNS Server  . . . : ${this.device.nameserver !== null ? ipToString(this.device.nameserver) : '(none)'}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private formatNdp(): string {
    const entries = this.device.freshNdpEntries();
    if (entries.size === 0) {
      return 'No NDP neighbor entries found.\n';
    }
    const lines = ['IPv6 Address                  Link-layer Address     Interface'];
    for (const [addr, entry] of entries.entries()) {
      lines.push(
        `${ipv6ToString(addr).padEnd(30)}${entry.mac.padEnd(23)}${entry.ifaceName}`,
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
