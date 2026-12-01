import type { Device } from '../engine/device';
import { IpDevice } from '../engine/ipdevice';
import { SwitchDevice } from '../engine/switch';
import {
  ipToString,
  isValidHostAddress,
  networkOf,
  parseIp,
  parseMask,
  prefixToMaskString,
} from '../engine/ip';
import { runPingCommand } from './ping-runner';
import type { CliMode, CliSession, Running, TermIO } from './types';

const HOSTNAME_RE = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

export class IosCliSession implements CliSession {
  private mode: Exclude<CliMode, 'pc'> = 'user';
  private selectedIface: string | null = null;

  constructor(private device: Device) {}

  getMode(): CliMode {
    return this.mode;
  }

  getPrompt(): string {
    switch (this.mode) {
      case 'user':
        return `${this.device.name}> `;
      case 'privileged':
        return `${this.device.name}# `;
      case 'config':
        return `${this.device.name}(config)# `;
      case 'config-if':
        return `${this.device.name}(config-if)# `;
    }
  }

  exec(line: string, io: TermIO, done: () => void): Running | null {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      done();
      return null;
    }

    const [cmd, ...args] = tokens;
    if (cmd === '?' || cmd === 'help') {
      if (args.length > 0) {
        io.write(`% Invalid arguments for "${cmd}"\n`);
      } else {
        io.write(this.helpForMode());
      }
      done();
      return null;
    }

    switch (this.mode) {
      case 'user':
        return this.execUser(cmd, args, io, done);
      case 'privileged':
        return this.execPrivileged(cmd, args, io, done);
      case 'config':
        this.execConfig(cmd, args, io);
        done();
        return null;
      case 'config-if':
        this.execConfigIf(cmd, args, io);
        done();
        return null;
    }
  }

  private execUser(cmd: string, args: string[], io: TermIO, done: () => void): Running | null {
    if (cmd === 'enable' && args.length === 0) {
      this.mode = 'privileged';
      done();
      return null;
    }
    if (cmd === 'ping') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% ping is only supported on Layer 3 devices\n');
        done();
        return null;
      }
      return runPingCommand(this.device, args, (s) => io.write(s), done);
    }
    io.write(`% Invalid command "${cmd}" in user EXEC mode (try "enable" or "?")\n`);
    done();
    return null;
  }

  private execPrivileged(cmd: string, args: string[], io: TermIO, done: () => void): Running | null {
    if (
      (cmd === 'configure' && args.length === 1 && args[0] === 'terminal') ||
      (cmd === 'conf' && args.length === 1 && args[0] === 't')
    ) {
      this.mode = 'config';
      done();
      return null;
    }
    if (cmd === 'disable' && args.length === 0) {
      this.mode = 'user';
      done();
      return null;
    }
    if (cmd === 'exit' && args.length === 0) {
      this.mode = 'user';
      done();
      return null;
    }
    if (cmd === 'ping') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% ping is only supported on Layer 3 devices\n');
        done();
        return null;
      }
      return runPingCommand(this.device, args, (s) => io.write(s), done);
    }
    if (cmd === 'show') {
      this.execShow(args, io);
      done();
      return null;
    }
    if (
      cmd === 'copy' &&
      args.length === 2 &&
      args[0] === 'running-config' &&
      args[1] === 'startup-config'
    ) {
      this.device.startupConfig = this.renderRunningConfig();
      io.write('[OK]\n');
      done();
      return null;
    }

    io.write(`% Invalid command "${[cmd, ...args].join(' ')}" in privileged EXEC mode\n`);
    done();
    return null;
  }

  private execShow(args: string[], io: TermIO): void {
    const sub = args.join(' ');
    if (sub === 'ip interface brief') {
      io.write(this.formatIpInterfaceBrief());
      return;
    }
    if (sub === 'ip route') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ip route is not supported on Layer 2 switches\n');
        return;
      }
      io.write(this.formatIpRoute(this.device));
      return;
    }
    if (sub === 'running-config') {
      io.write(this.renderRunningConfig());
      return;
    }
    if (sub === 'mac address-table') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% show mac address-table is only supported on switches\n');
        return;
      }
      io.write(this.formatMacTable(this.device));
      return;
    }
    io.write(`% Unsupported show command: "show ${sub}"\n`);
  }

  private execConfig(cmd: string, args: string[], io: TermIO): void {
    if ((cmd === 'exit' || cmd === 'end') && args.length === 0) {
      this.mode = 'privileged';
      this.selectedIface = null;
      return;
    }
    if (cmd === 'hostname') {
      if (args.length !== 1 || !HOSTNAME_RE.test(args[0])) {
        io.write('% Invalid hostname (use 1-32 letters, digits, "-" or "_", starting with a letter)\n');
        return;
      }
      this.device.name = args[0];
      return;
    }
    if (cmd === 'interface') {
      if (args.length !== 1) {
        io.write('% Usage: interface <port-name>\n');
        return;
      }
      const iface = this.device.getInterface(args[0]);
      if (!iface) {
        io.write(`% Invalid interface "${args[0]}"\n`);
        return;
      }
      this.selectedIface = iface.name;
      this.mode = 'config-if';
      return;
    }
    if (cmd === 'ip' && args[0] === 'route') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% Static routes are not supported on Layer 2 switches\n');
        return;
      }
      this.handleIpRoute(args.slice(1), false, io);
      return;
    }
    if (cmd === 'no' && args[0] === 'ip' && args[1] === 'route') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% Static routes are not supported on Layer 2 switches\n');
        return;
      }
      this.handleIpRoute(args.slice(2), true, io);
      return;
    }

    io.write(`% Invalid command "${[cmd, ...args].join(' ')}" in global config mode\n`);
  }

  private execConfigIf(cmd: string, args: string[], io: TermIO): void {
    if (cmd === 'exit' && args.length === 0) {
      this.selectedIface = null;
      this.mode = 'config';
      return;
    }
    if (cmd === 'end' && args.length === 0) {
      this.selectedIface = null;
      this.mode = 'privileged';
      return;
    }
    const iface = this.selectedIface ? this.device.getInterface(this.selectedIface) : null;
    if (!iface) {
      this.mode = 'config';
      io.write('% No active interface selected\n');
      return;
    }
    if (cmd === 'shutdown' && args.length === 0) {
      iface.up = false;
      return;
    }
    if (cmd === 'no' && args.length === 1 && args[0] === 'shutdown') {
      iface.up = true;
      return;
    }
    if (cmd === 'ip' && args[0] === 'address') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% ip address is not supported on Layer 2 switch interfaces\n');
        return;
      }
      if (args.length !== 3) {
        io.write('% Usage: ip address <IPv4> <mask>\n');
        return;
      }
      const addr = parseIp(args[1]);
      const prefix = parseMask(args[2]);
      if (addr === null) {
        io.write(`% Invalid IPv4 address "${args[1]}"\n`);
        return;
      }
      if (prefix === null) {
        io.write(`% Invalid or noncontiguous subnet mask "${args[2]}"\n`);
        return;
      }
      if (!isValidHostAddress(addr, prefix)) {
        io.write(`% Bad address ${args[1]}/${prefix} (network or broadcast address)\n`);
        return;
      }
      const err = this.device.setIp(iface.name, addr, prefix);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'no' && args.length === 2 && args[0] === 'ip' && args[1] === 'address') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% ip address is not supported on Layer 2 switch interfaces\n');
        return;
      }
      this.device.setIp(iface.name, null);
      return;
    }

    io.write(`% Invalid command "${[cmd, ...args].join(' ')}" in interface config mode\n`);
  }

  private handleIpRoute(args: string[], remove: boolean, io: TermIO): void {
    const dev = this.device as IpDevice;
    if (remove) {
      if (args.length < 2 || args.length > 3) {
        io.write('% Usage: no ip route <network> <mask> [<next-hop>]\n');
        return;
      }
      const net = parseIp(args[0]);
      const prefix = parseMask(args[1]);
      if (net === null || prefix === null) {
        io.write('% Invalid network or subnet mask\n');
        return;
      }
      const err = dev.delRoute(net, prefix);
      if (err) io.write(`% ${err}\n`);
      return;
    }

    if (args.length !== 3) {
      io.write('% Usage: ip route <network> <mask> <next-hop>\n');
      return;
    }
    const net = parseIp(args[0]);
    const prefix = parseMask(args[1]);
    const via = parseIp(args[2]);
    if (net === null) {
      io.write(`% Invalid network address "${args[0]}"\n`);
      return;
    }
    if (prefix === null) {
      io.write(`% Invalid or noncontiguous subnet mask "${args[1]}"\n`);
      return;
    }
    if (networkOf(net, prefix) !== net) {
      io.write(`% Inconsistent address and mask (${args[0]} has host bits set for /${prefix})\n`);
      return;
    }
    if (via === null) {
      io.write(`% Invalid next-hop address "${args[2]}"\n`);
      return;
    }
    const err = dev.addRoute(net, prefix, via);
    if (err) io.write(`% ${err}\n`);
  }

  private formatIpInterfaceBrief(): string {
    const lines = ['Interface              IP-Address      Status                Protocol'];
    for (const iface of this.device.interfaces) {
      const ipStr = iface.ip ? ipToString(iface.ip.addr) : 'unassigned';
      const status = iface.up ? 'up' : 'administratively down';
      const proto = iface.operationalUp ? 'up' : 'down';
      lines.push(`${iface.name.padEnd(23)}${ipStr.padEnd(16)}${status.padEnd(22)}${proto}`);
    }
    return lines.join('\n') + '\n';
  }

  private formatIpRoute(dev: IpDevice): string {
    const rs = dev.routes();
    if (rs.length === 0) return 'Routing table is empty.\n';
    const lines: string[] = [];
    for (const r of rs) {
      const dest = `${ipToString(r.dest)}/${r.prefix}`;
      if (r.kind === 'connected') {
        lines.push(`C    ${dest} is directly connected, ${r.ifaceName}`);
      } else {
        const code = r.prefix === 0 ? 'S*' : 'S';
        const via = r.via !== null ? `via ${ipToString(r.via)}, ` : '';
        lines.push(`${code}    ${dest} ${via}${r.ifaceName}`);
      }
    }
    return lines.join('\n') + '\n';
  }

  private formatMacTable(sw: SwitchDevice): string {
    const entries = sw.getMacEntries();
    if (entries.length === 0) return 'MAC address table is empty.\n';
    const lines = ['Vlan    Mac Address          Type       Port'];
    for (const e of entries) {
      lines.push(
        `${String(e.vlan).padEnd(8)}${e.mac.padEnd(21)}DYNAMIC    ${e.iface.name}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private renderRunningConfig(): string {
    const lines: string[] = [
      '!',
      `hostname ${this.device.name}`,
      '!',
    ];
    for (const iface of this.device.interfaces) {
      lines.push(`interface ${iface.name}`);
      if (iface.ip) {
        lines.push(
          ` ip address ${ipToString(iface.ip.addr)} ${prefixToMaskString(iface.ip.prefix)}`,
        );
      } else {
        lines.push(' no ip address');
      }
      lines.push(iface.up ? ' no shutdown' : ' shutdown');
      lines.push('!');
    }
    if (this.device instanceof IpDevice) {
      for (const r of this.device.staticRoutes) {
        if (r.via !== null) {
          lines.push(
            `ip route ${ipToString(r.dest)} ${prefixToMaskString(r.prefix)} ${ipToString(r.via)}`,
          );
        }
      }
      if (this.device.staticRoutes.length) lines.push('!');
    }
    lines.push('end');
    return lines.join('\n') + '\n';
  }

  private helpForMode(): string {
    switch (this.mode) {
      case 'user':
        return 'User EXEC commands:\n  enable\n  ping [-c N] [-t TTL] <IPv4>\n  ?\n';
      case 'privileged':
        return (
          'Privileged EXEC commands:\n' +
          '  configure terminal | conf t\n' +
          '  show ip interface brief\n' +
          '  show ip route\n' +
          '  show running-config\n' +
          '  show mac address-table\n' +
          '  ping [-c N] [-t TTL] <IPv4>\n' +
          '  copy running-config startup-config\n' +
          '  disable | exit | ?\n'
        );
      case 'config':
        return (
          'Global config commands:\n' +
          '  hostname <name>\n' +
          '  interface <port>\n' +
          '  ip route <network> <mask> <next-hop>\n' +
          '  no ip route <network> <mask> [<next-hop>]\n' +
          '  exit | end | ?\n'
        );
      case 'config-if':
        return (
          'Interface config commands:\n' +
          '  ip address <IPv4> <mask>\n' +
          '  no ip address\n' +
          '  shutdown | no shutdown\n' +
          '  exit | end | ?\n'
        );
    }
  }
}
