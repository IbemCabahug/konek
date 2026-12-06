import type { Device } from '../engine/device';
import { IpDevice } from '../engine/ipdevice';
import { L3SwitchDevice } from '../engine/l3switch';
import { ApDevice, SwitchDevice, isValidVlanId } from '../engine/switch';
import {
  cidrToString,
  ipToString,
  isValidHostAddress,
  networkOf,
  parseCidr,
  parseIp,
  parseMask,
  prefixToMaskString,
} from '../engine/ip';
import {
  ipv6CidrToString,
  ipv6NetworkOf,
  ipv6ToString,
  parseIpv6,
  parseIpv6Cidr,
} from '../engine/ipv6';
import { filterRuleText, natRuleText } from '../engine/firewall-fmt';
import { runPingCommand } from './ping-runner';
import { runTracerouteCommand } from './traceroute-runner';
import type { CliMode, CliSession, Running, TermIO } from './types';

const HOSTNAME_RE = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

function decimalInteger(raw: string): number {
  return /^\d+$/.test(raw) ? Number(raw) : NaN;
}

function interfaceName(parts: string[]): string | null {
  if (parts.length < 1 || parts.length > 2) return null;
  const name = parts.join('').toLowerCase();
  const gigabit = /^(?:gigabitethernet|gi|g)(\d+\/\d+(?:\.\d+)?)$/.exec(name);
  return gigabit ? `g${gigabit[1]}` : parts.length === 1 ? name : null;
}

function parseVlanList(spec: string): number[] | 'all' | null {
  if (spec.toLowerCase() === 'all') return 'all';
  const list: number[] = [];
  for (const part of spec.split(',')) {
    const clean = part.trim();
    if (!clean) return null;
    if (clean.includes('-')) {
      const bounds = clean.split('-');
      if (bounds.length !== 2) return null;
      const a = decimalInteger(bounds[0]);
      const b = decimalInteger(bounds[1]);
      if (!isValidVlanId(a) || !isValidVlanId(b) || b < a || b - a > 128) return null;
      for (let v = a; v <= b; v++) {
        if (!list.includes(v)) list.push(v);
      }
    } else {
      const v = decimalInteger(clean);
      if (!isValidVlanId(v)) return null;
      if (!list.includes(v)) list.push(v);
    }
  }
  return list.length > 0 ? list : null;
}

export class IosCliSession implements CliSession {
  private mode: Exclude<CliMode, 'pc'> = 'user';
  private selectedIface: string | null = null;
  private selectedSvi: number | null = null;
  private routingProtocol: 'rip' | 'ospf' | null = null;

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
      case 'config-router':
        return `${this.device.name}(config-router)# `;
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
      case 'config-router':
        this.execConfigRouter(cmd, args, io);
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
    if (cmd === 'show') {
      const sub = args.join(' ');
      if (sub === 'running-config' || sub === 'startup-config') {
        io.write(`% show ${sub} requires privileged EXEC mode (run "enable" first)\n`);
      } else {
        this.execShow(args, io);
      }
      done();
      return null;
    }
    if (cmd === 'ping' || cmd === 'traceroute') {
      if (!(this.device instanceof IpDevice)) {
        io.write(`% ${cmd} is only supported on Layer 3 devices\n`);
        done();
        return null;
      }
      return cmd === 'ping'
        ? runPingCommand(this.device, args, (s) => io.write(s), done)
        : runTracerouteCommand(this.device, args, (s) => io.write(s), done);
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
    if ((cmd === 'disable' || cmd === 'exit') && args.length === 0) {
      this.mode = 'user';
      done();
      return null;
    }
    if (cmd === 'ping' || cmd === 'traceroute') {
      if (!(this.device instanceof IpDevice)) {
        io.write(`% ${cmd} is only supported on Layer 3 devices\n`);
        done();
        return null;
      }
      return cmd === 'ping'
        ? runPingCommand(this.device, args, (s) => io.write(s), done)
        : runTracerouteCommand(this.device, args, (s) => io.write(s), done);
    }
    if (cmd === 'show') {
      this.execShow(args, io);
      done();
      return null;
    }
    if (
      (cmd === 'copy' &&
        args.length === 2 &&
        ((args[0] === 'running-config' && args[1] === 'startup-config') ||
          (args[0] === 'run' && args[1] === 'start'))) ||
      ((cmd === 'write' || cmd === 'wr') && (args.length === 0 || (args.length === 1 && args[0] === 'memory')))
    ) {
      this.device.startupConfig = this.renderRunningConfig();
      io.write('Building configuration...\n[OK]\n');
      done();
      return null;
    }
    if (cmd === 'reload' && args.length === 0) {
      this.reloadFromStartupConfig(io);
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
      if (this.device instanceof L3SwitchDevice) {
        io.write(this.formatL3SwitchIpRoute(this.device));
        return;
      }
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ip route is not supported on Layer 2 switches\n');
        return;
      }
      io.write(this.formatIpRoute(this.device));
      return;
    }
    if (sub === 'ip protocols') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ip protocols is only supported on Layer 3 devices\n');
        return;
      }
      io.write(this.formatIpProtocols(this.device));
      return;
    }
    if (sub === 'ip ospf neighbor') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ip ospf neighbor is only supported on routers\n');
        return;
      }
      io.write(this.formatOspfNeighbors(this.device));
      return;
    }
    if (sub === 'access-lists' || sub === 'ip access-lists') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show access-lists is only supported on Layer 3 devices\n');
        return;
      }
      io.write(this.formatAccessLists(this.device));
      return;
    }
    if (sub === 'ip nat translations') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ip nat translations is only supported on routers/firewalls\n');
        return;
      }
      io.write(this.formatNatTranslations(this.device));
      return;
    }
    if (sub === 'ipv6 interface brief') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ipv6 interface brief is only supported on Layer 3 devices\n');
        return;
      }
      io.write(this.formatIpv6InterfaceBrief(this.device));
      return;
    }
    if (sub === 'ipv6 route') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ipv6 route is only supported on Layer 3 devices\n');
        return;
      }
      io.write(this.formatIpv6Route(this.device));
      return;
    }
    if (sub === 'ipv6 neighbors') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% show ipv6 neighbors is only supported on Layer 3 devices\n');
        return;
      }
      io.write(this.formatIpv6Neighbors(this.device));
      return;
    }
    if (sub === 'running-config') {
      io.write(this.renderRunningConfig());
      return;
    }
    if (sub === 'startup-config') {
      if (!this.device.startupConfig) {
        io.write('% startup-config is not present (run "write memory" first)\n');
      } else {
        io.write(this.device.startupConfig);
      }
      return;
    }
    if (sub === 'cdp neighbors') {
      io.write(this.formatCdpNeighbors());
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
    if (sub === 'vlan brief') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% show vlan brief is only supported on switches\n');
        return;
      }
      io.write(this.formatVlanBrief(this.device));
      return;
    }
    if (sub === 'interfaces trunk') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% show interfaces trunk is only supported on switches\n');
        return;
      }
      io.write(this.formatTrunkTable(this.device));
      return;
    }
    if (sub === 'spanning-tree') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% show spanning-tree is only supported on switches\n');
        return;
      }
      io.write(this.formatSpanningTree(this.device));
      return;
    }
    if (args[0] === 'port-security') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% show port-security is only supported on switches\n');
        return;
      }
      if (args.length === 1) {
        io.write(this.formatPortSecurity(this.device));
        return;
      }
      const port = args[1] === 'interface' ? interfaceName(args.slice(2)) : null;
      if (port === null || !this.device.getInterface(port)) {
        io.write('% Usage: show port-security [interface <switch-port>]\n');
        return;
      }
      io.write(this.formatPortSecurity(this.device, port));
      return;
    }
    if (sub === 'wireless') {
      if (!(this.device instanceof ApDevice)) {
        io.write('% show wireless is only supported on Access Points\n');
        return;
      }
      io.write(this.formatWireless(this.device));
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
    if (cmd === 'do') {
      if (args[0] === 'show' && args.length >= 2) {
        this.execShow(args.slice(1), io);
      } else {
        io.write('% Usage: do show <command>\n');
      }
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
    if (cmd === 'vlan') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% vlan command is only supported on switches\n');
        return;
      }
      if (args.length !== 1) {
        io.write('% Usage: vlan <1-4094>\n');
        return;
      }
      const err = this.device.createVlan(decimalInteger(args[0]));
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'spanning-tree') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% spanning-tree is only supported on switches\n');
        return;
      }
      if (args.length === 0 || (args.length === 2 && args[0] === 'mode' && args[1] === 'stp')) {
        const err = this.device.enableStp(true);
        if (err) io.write(`% ${err}\n`);
        return;
      }
      if (args.length === 2 && args[0] === 'priority') {
        const err = this.device.setStpPriority(decimalInteger(args[1]));
        if (err) io.write(`% ${err}\n`);
        return;
      }
      io.write('% KONEK models single-tree STP. Use spanning-tree mode stp or spanning-tree priority <0-61440>.\n');
      return;
    }
    if (cmd === 'no' && args[0] === 'spanning-tree' && args.length === 1) {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% spanning-tree is only supported on switches\n');
        return;
      }
      const err = this.device.enableStp(false);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'ip' && args[0] === 'routing' && args.length === 1) {
      if (!(this.device instanceof L3SwitchDevice)) {
        io.write('% ip routing is only supported on Layer 3 switches\n');
        return;
      }
      this.device.ipRoutingEnabled = true;
      return;
    }
    if (cmd === 'no' && args[0] === 'ip' && args[1] === 'routing' && args.length === 2) {
      if (!(this.device instanceof L3SwitchDevice)) {
        io.write('% ip routing is only supported on Layer 3 switches\n');
        return;
      }
      this.device.ipRoutingEnabled = false;
      return;
    }
    if (cmd === 'interface') {
      if (
        (args.length === 2 && args[0].toLowerCase() === 'vlan') ||
        (args.length === 1 && /^vlan\d+$/i.test(args[0]))
      ) {
        if (!(this.device instanceof L3SwitchDevice)) {
          io.write('% interface vlan (SVI) is only supported on Layer 3 switches\n');
          return;
        }
        const vid = decimalInteger(args.length === 2 ? args[1] : args[0].slice(4));
        if (!isValidVlanId(vid)) {
          io.write(`% Invalid VLAN id "${args.length === 2 ? args[1] : args[0].slice(4)}" (expected 1-4094)\n`);
          return;
        }
        if (!this.device.getSvi(vid)) {
          this.device.setSvi(vid, null, true);
        }
        this.selectedIface = null;
        this.selectedSvi = vid;
        this.mode = 'config-if';
        return;
      }
      const target = interfaceName(args);
      if (target === null) {
        io.write('% Usage: interface <port-name | vlan <id>>\n');
        return;
      }
      let iface = this.device.getInterface(target);
      if (!iface && target.includes('.') && this.device instanceof IpDevice && this.device.forwarding) {
        const res = this.device.ensureSubinterface(target);
        if (res.error) {
          io.write(`% ${res.error}\n`);
          return;
        }
        iface = res.iface;
      }
      if (!iface) {
        io.write(`% Invalid interface "${target}"\n`);
        return;
      }
      this.selectedSvi = null;
      this.selectedIface = iface.name;
      this.mode = 'config-if';
      return;
    }
    if (cmd === 'no' && args[0] === 'interface') {
      if (
        (args.length === 3 && args[1].toLowerCase() === 'vlan') ||
        (args.length === 2 && /^vlan\d+$/i.test(args[1]))
      ) {
        if (!(this.device instanceof L3SwitchDevice)) {
          io.write('% interface vlan (SVI) is only supported on Layer 3 switches\n');
          return;
        }
        const vid = decimalInteger(args.length === 3 ? args[2] : args[1].slice(4));
        if (!isValidVlanId(vid) || !this.device.deleteSvi(vid)) {
          io.write(`% SVI Vlan${Number.isFinite(vid) ? vid : args[args.length - 1]} not found\n`);
          return;
        }
        if (this.selectedSvi === vid) this.selectedSvi = null;
        return;
      }
      const target = interfaceName(args.slice(1));
      if (target === null) {
        io.write('% Usage: no interface <port>.<sub-id>\n');
        return;
      }
      if (!(this.device instanceof IpDevice)) {
        io.write('% Removing subinterfaces is only supported on routers\n');
        return;
      }
      const err = this.device.removeSubinterface(target);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'ip' && args[0] === 'route') {
      if (!(this.device instanceof IpDevice || this.device instanceof L3SwitchDevice)) {
        io.write('% Static routes are not supported on Layer 2 switches\n');
        return;
      }
      this.handleIpRoute(args.slice(1), false, io);
      return;
    }
    if (cmd === 'no' && args[0] === 'ip' && args[1] === 'route') {
      if (!(this.device instanceof IpDevice || this.device instanceof L3SwitchDevice)) {
        io.write('% Static routes are not supported on Layer 2 switches\n');
        return;
      }
      this.handleIpRoute(args.slice(2), true, io);
      return;
    }
    if (cmd === 'router' || (cmd === 'no' && args[0] === 'router')) {
      this.configureRoutingProcess(cmd === 'no' ? args.slice(1) : args, cmd === 'router', io);
      return;
    }
    if (cmd === 'ospf' && args[0] === 'router-id' && args.length === 2) {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% OSPF is only supported on routers\n');
        return;
      }
      this.setOspfRouterId(this.device, args[1], io);
      return;
    }
    if (cmd === 'access-list') {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% access-list is only supported on routers and firewalls\n');
        return;
      }
      this.handleAccessList(args, io);
      return;
    }
    if (cmd === 'ip' && args[0] === 'access-list') {
      io.write('% KONEK uses a single forwarding ACL. Use access-list permit|deny ... (see "?").\n');
      return;
    }
    if (cmd === 'no' && args[0] === 'access-list') {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% access-list is only supported on routers and firewalls\n');
        return;
      }
      if (args.length !== 2) {
        io.write('% Usage: no access-list <handle | all>\n');
        return;
      }
      if (args[1] === 'all') {
        this.device.fw.filter.forward.rules = [];
        return;
      }
      const handle = decimalInteger(args[1]);
      if (!Number.isInteger(handle) || !this.device.fw.deleteHandle(handle)) {
        io.write(`% ACL handle "${args[1]}" not found\n`);
      }
      return;
    }
    if (
      cmd === 'ip' &&
      args[0] === 'nat' &&
      args[1] === 'inside' &&
      args[2] === 'source' &&
      args[3] === 'overload'
    ) {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% NAT overload is only supported on routers and firewalls\n');
        return;
      }
      if (args.length < 5 || args.length > 6) {
        io.write('% Usage: ip nat inside source overload <out-iface> [<src-cidr>]\n');
        return;
      }
      let srcNet: { addr: number; prefix: number } | undefined;
      if (args[5]) {
        const parsed = this.parseNetArg(args[5]);
        if (!parsed) {
          io.write(`% Invalid source CIDR "${args[5]}"\n`);
          return;
        }
        srcNet = parsed;
      }
      const err = this.device.enableNatOverload(interfaceName([args[4]]) ?? args[4], srcNet);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (
      cmd === 'no' &&
      args[0] === 'ip' &&
      args[1] === 'nat' &&
      args[2] === 'inside' &&
      args[3] === 'source' &&
      args[4] === 'overload'
    ) {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% NAT overload is only supported on routers and firewalls\n');
        return;
      }
      if (args.length !== 6) {
        io.write('% Usage: no ip nat inside source overload <out-iface>\n');
        return;
      }
      this.device.disableNatOverload(interfaceName([args[5]]) ?? args[5]);
      return;
    }
    if (cmd === 'ip' && args[0] === 'nat') {
      io.write('% KONEK uses ip nat inside source overload <out-iface> [<src-cidr>] (see "?").\n');
      return;
    }
    if (cmd === 'ipv6' && args[0] === 'unicast-routing' && args.length === 1) {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% ipv6 unicast-routing is only supported on routers\n');
        return;
      }
      this.device.ipv6UnicastRouting = true;
      return;
    }
    if (cmd === 'no' && args[0] === 'ipv6' && args[1] === 'unicast-routing' && args.length === 2) {
      if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
        io.write('% ipv6 unicast-routing is only supported on routers\n');
        return;
      }
      this.device.ipv6UnicastRouting = false;
      return;
    }
    if (cmd === 'ipv6' && args[0] === 'route') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% ipv6 route is not supported on switches\n');
        return;
      }
      if (args.length !== 3) {
        io.write('% Usage: ipv6 route <prefix>/<len> <next-hop>\n');
        return;
      }
      const cidr = parseIpv6Cidr(args[1]);
      const via = parseIpv6(args[2]);
      if (!cidr || via === null) {
        io.write('% Invalid IPv6 prefix or next-hop address\n');
        return;
      }
      const err = this.device.addIpv6Route(cidr.addr, cidr.prefix, via);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'no' && args[0] === 'ipv6' && args[1] === 'route') {
      if (!(this.device instanceof IpDevice)) return;
      if (args.length !== 3) {
        io.write('% Usage: no ipv6 route <prefix>/<len>\n');
        return;
      }
      const cidr = parseIpv6Cidr(args[2]);
      if (!cidr) {
        io.write('% Invalid IPv6 prefix\n');
        return;
      }
      const err = this.device.delIpv6Route(cidr.addr, cidr.prefix);
      if (err) io.write(`% ${err}\n`);
      return;
    }

    io.write(`% Invalid command "${[cmd, ...args].join(' ')}" in global config mode\n`);
  }

  private configureRoutingProcess(args: string[], enabled: boolean, io: TermIO): void {
    if (!(this.device instanceof IpDevice) || !this.device.forwarding) {
      io.write('% Dynamic routing is supported on simulated routers and firewalls.\n');
      return;
    }
    const [protocol, processId] = args;
    if ((protocol !== 'rip' && protocol !== 'ospf') || args.length > (protocol === 'ospf' ? 2 : 1)) {
      io.write('% Usage: [no] router rip | [no] router ospf 1\n');
      return;
    }
    if (protocol === 'ospf' && processId !== undefined && decimalInteger(processId) !== 1) {
      io.write('% KONEK supports one OSPF process, process ID 1, in Area 0.\n');
      return;
    }
    if (protocol === 'rip' && this.device.ripEnabled !== enabled) this.device.enableRip(enabled);
    if (protocol === 'ospf' && this.device.ospfEnabled !== enabled) this.device.enableOspf(enabled, 0);
    if (enabled) {
      this.routingProtocol = protocol;
      this.mode = 'config-router';
      const model = protocol === 'rip' ? 'RIPv2 without auto-summary' : 'single-area OSPFv2';
      io.write(`KONEK enables ${model} on every configured IPv4 interface.\n`);
    }
  }

  private setOspfRouterId(device: IpDevice, text: string, io: TermIO): void {
    const routerId = parseIp(text);
    if (routerId === null || routerId === 0) {
      io.write(`% Invalid OSPF router ID "${text}". Use a nonzero IPv4-form identifier.\n`);
      return;
    }
    const value = ipToString(routerId);
    if (device.ospfRouterId === value) return;
    device.ospfRouterId = value;
    if (device.ospfEnabled) device.enableOspf(true, device.ospfArea);
  }

  private execConfigRouter(cmd: string, args: string[], io: TermIO): void {
    if ((cmd === 'exit' || cmd === 'end') && args.length === 0) {
      this.routingProtocol = null;
      this.mode = cmd === 'exit' ? 'config' : 'privileged';
      return;
    }
    if (cmd === 'do') {
      this.execConfig(cmd, args, io);
      return;
    }
    if (cmd === 'network' || (cmd === 'no' && args[0] === 'network')) {
      io.write('% KONEK does not model routing protocol interface selection. All configured IPv4 interfaces participate.\n');
      return;
    }
    if (this.routingProtocol === 'rip') {
      if (cmd === 'version' && args.length === 1) {
        io.write(args[0] === '2' ? 'KONEK already uses RIPv2.\n' : '% KONEK supports only RIPv2.\n');
        return;
      }
      if (cmd === 'no' && args.length === 1 && args[0] === 'auto-summary') {
        io.write('KONEK already advertises individual prefixes without automatic summarization.\n');
        return;
      }
    }
    if (this.routingProtocol === 'ospf' && this.device instanceof IpDevice) {
      const id = cmd === 'router-id' && args.length === 1 ? args[0]
        : cmd === 'ospf' && args.length === 2 && args[0] === 'router-id' ? args[1] : null;
      if (id !== null) {
        this.setOspfRouterId(this.device, id, io);
        return;
      }
    }
    io.write(`% Unsupported router configuration command "${[cmd, ...args].join(' ')}". Try "?".\n`);
  }

  private execConfigIf(cmd: string, args: string[], io: TermIO): void {
    if (cmd === 'exit' && args.length === 0) {
      this.selectedIface = null;
      this.selectedSvi = null;
      this.mode = 'config';
      return;
    }
    if (cmd === 'end' && args.length === 0) {
      this.selectedIface = null;
      this.selectedSvi = null;
      this.mode = 'privileged';
      return;
    }
    if (cmd === 'do') {
      if (args[0] === 'show' && args.length >= 2) {
        this.execShow(args.slice(1), io);
      } else {
        io.write('% Usage: do show <command>\n');
      }
      return;
    }
    if (cmd === 'interface') {
      this.execConfig(cmd, args, io);
      return;
    }
    if (this.selectedSvi !== null && this.device instanceof L3SwitchDevice) {
      const svi = this.device.getSvi(this.selectedSvi);
      if (!svi) {
        this.selectedSvi = null;
        this.mode = 'config';
        io.write('% Active SVI was deleted\n');
        return;
      }
      if (cmd === 'shutdown' && args.length === 0) {
        this.device.setSviUp(svi.vlanId, false);
        return;
      }
      if (cmd === 'no' && args.length === 1 && args[0] === 'shutdown') {
        this.device.setSviUp(svi.vlanId, true);
        return;
      }
      if (cmd === 'ip' && args[0] === 'address') {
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
        const err = this.device.setSvi(svi.vlanId, { addr, prefix });
        if (err) io.write(`% ${err}\n`);
        return;
      }
      if (cmd === 'no' && args.length === 2 && args[0] === 'ip' && args[1] === 'address') {
        this.device.setSvi(svi.vlanId, null);
        return;
      }
      io.write(`% Invalid command "${[cmd, ...args].join(' ')}" for Vlan${svi.vlanId}\n`);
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
      this.device.network.notifyTopologyChange();
      return;
    }
    if (cmd === 'no' && args.length === 1 && args[0] === 'shutdown') {
      iface.up = true;
      if (this.device instanceof SwitchDevice && iface.errDisabled) {
        this.device.clearPortSecurityError(iface.name);
      }
      this.device.network.notifyTopologyChange();
      return;
    }
    if (cmd === 'encapsulation' && args[0]?.toLowerCase() === 'dot1q') {
      if (!(this.device instanceof IpDevice) || !iface.parent) {
        io.write('% encapsulation dot1q is only valid on router subinterfaces (e.g. g0/0.10)\n');
        return;
      }
      if (args.length !== 2) {
        io.write('% Usage: encapsulation dot1q <1-4094>\n');
        return;
      }
      const vid = decimalInteger(args[1]);
      const err = this.device.setSubinterfaceVlan(iface.name, vid);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'switchport') {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% switchport commands are only supported on switches\n');
        return;
      }
      this.handleSwitchport(iface.name, args, io);
      return;
    }
    if (cmd === 'no' && args[0] === 'switchport' && args[1] === 'port-security' && args.length === 2) {
      if (!(this.device instanceof SwitchDevice)) {
        io.write('% switchport commands are only supported on switches\n');
        return;
      }
      const err = this.device.enablePortSecurity(iface.name, false);
      if (err) io.write(`% ${err}\n`);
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
    if (cmd === 'ipv6' && args[0] === 'address') {
      if (!(this.device instanceof IpDevice)) {
        io.write('% ipv6 address is not supported on Layer 2 switch interfaces\n');
        return;
      }
      if (args.length !== 2) {
        io.write('% Usage: ipv6 address <IPv6>/<prefix>\n');
        return;
      }
      const parsed = parseIpv6Cidr(args[1]);
      if (!parsed) {
        io.write(`% Invalid IPv6 CIDR "${args[1]}"\n`);
        return;
      }
      const err = this.device.setIpv6(iface.name, parsed.addr, parsed.prefix);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (cmd === 'no' && args.length === 2 && args[0] === 'ipv6' && args[1] === 'address') {
      if (!(this.device instanceof IpDevice)) return;
      this.device.setIpv6(iface.name, null);
      return;
    }

    io.write(`% Invalid command "${[cmd, ...args].join(' ')}" in interface config mode\n`);
  }

  private handleSwitchport(portName: string, args: string[], io: TermIO): void {
    const sw = this.device as SwitchDevice;
    if (args[0] === 'mode' && args.length === 2 && (args[1] === 'access' || args[1] === 'trunk')) {
      const err = sw.setPortMode(portName, args[1]);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (args[0] === 'access' && args[1] === 'vlan' && args.length === 3) {
      const vid = decimalInteger(args[2]);
      const err = sw.setAccessVlan(portName, vid);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (args[0] === 'trunk' && args[1] === 'native' && args[2] === 'vlan' && args.length === 4) {
      const vid = decimalInteger(args[3]);
      const err = sw.setTrunkNativeVlan(portName, vid);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (args[0] === 'trunk' && args[1] === 'allowed' && args[2] === 'vlan' && args.length === 4) {
      const parsed = parseVlanList(args[3]);
      if (!parsed) {
        io.write('% Invalid VLAN list (use "all" or e.g. "10,20" or "10-20")\n');
        return;
      }
      const err = sw.setTrunkAllowedVlans(portName, parsed);
      if (err) io.write(`% ${err}\n`);
      return;
    }
    if (args[0] === 'port-security') {
      if (args.length === 1) {
        const err = sw.enablePortSecurity(portName, true);
        if (err) io.write(`% ${err}\n`);
        return;
      }
      if (args[1] === 'maximum' && args.length === 3) {
        const err = sw.setPortSecurityMax(portName, decimalInteger(args[2]));
        if (err) io.write(`% ${err}\n`);
        return;
      }
      if (
        args[1] === 'violation' &&
        args.length === 3 &&
        (args[2] === 'restrict' || args[2] === 'shutdown')
      ) {
        const err = sw.setPortSecurityViolation(portName, args[2]);
        if (err) io.write(`% ${err}\n`);
        return;
      }
      io.write('% Usage: switchport port-security [maximum <1-16> | violation <restrict|shutdown>]\n');
      return;
    }
    io.write(`% Unsupported switchport command: "switchport ${args.join(' ')}"\n`);
  }

  private handleIpRoute(args: string[], remove: boolean, io: TermIO): void {
    if (remove) {
      if (args.length < 2 || args.length > 3) {
        io.write('% Usage: no ip route <network> <mask> [<next-hop>]\n');
        return;
      }
      const net = parseIp(args[0]);
      const prefix = parseMask(args[1]);
      if (net === null || prefix === null || networkOf(net, prefix) !== net) {
        io.write('% Invalid network or subnet mask\n');
        return;
      }
      if (args.length === 3) {
        const via = parseIp(args[2]);
        if (via === null) {
          io.write(`% Invalid next-hop address "${args[2]}"\n`);
          return;
        }
        const dev = this.device as IpDevice | L3SwitchDevice;
        if (!dev.staticRoutes.some((r) => r.dest === net && r.prefix === prefix && r.via === via)) {
          io.write('% Static route with that next hop not found\n');
          return;
        }
      }
      if (this.device instanceof L3SwitchDevice) {
        if (!this.device.delStaticRoute(net, prefix)) {
          io.write('% Route not found in routing table\n');
        }
        return;
      }
      const err = (this.device as IpDevice).delRoute(net, prefix);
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
    if (this.device instanceof L3SwitchDevice) {
      this.device.addStaticRoute(net, prefix, via);
      return;
    }
    const err = (this.device as IpDevice).addRoute(net, prefix, via);
    if (err) io.write(`% ${err}\n`);
  }

  private parseNetArg(tok: string): { addr: number; prefix: number } | null {
    if (tok.includes('/')) {
      const parsed = parseCidr(tok);
      if (!parsed) return null;
      return { addr: networkOf(parsed.addr, parsed.prefix), prefix: parsed.prefix };
    }
    const single = parseIp(tok);
    if (single === null) return null;
    return { addr: single, prefix: 32 };
  }

  private handleAccessList(args: string[], io: TermIO): void {
    const dev = this.device;
    if (!(dev instanceof IpDevice)) return;
    if (args.length < 4) {
      io.write('% Usage: access-list <permit|deny> <ip|icmp|tcp|udp> <src|any> <dst|any> [eq <port>]\n');
      return;
    }
    const verdictRaw = args[0].toLowerCase();
    const verdict = verdictRaw === 'permit' ? 'accept' : verdictRaw === 'deny' ? 'drop' : null;
    if (!verdict) {
      io.write('% Verdict must be "permit" or "deny"\n');
      return;
    }
    const protoRaw = args[1].toLowerCase();
    let proto: 'icmp' | 'tcp' | 'udp' | undefined;
    if (protoRaw === 'icmp' || protoRaw === 'tcp' || protoRaw === 'udp') proto = protoRaw;
    else if (protoRaw !== 'ip') {
      io.write('% Protocol must be ip, icmp, tcp, or udp\n');
      return;
    }
    let srcNet: { addr: number; prefix: number } | undefined;
    if (args[2].toLowerCase() !== 'any') {
      const parsed = this.parseNetArg(args[2]);
      if (!parsed) {
        io.write(`% Invalid source "${args[2]}"\n`);
        return;
      }
      srcNet = parsed;
    }
    let dstNet: { addr: number; prefix: number } | undefined;
    if (args[3].toLowerCase() !== 'any') {
      const parsed = this.parseNetArg(args[3]);
      if (!parsed) {
        io.write(`% Invalid destination "${args[3]}"\n`);
        return;
      }
      dstNet = parsed;
    }
    let dport: number | undefined;
    if (args.length >= 5) {
      if (args.length !== 6 || args[4].toLowerCase() !== 'eq' || (proto !== 'tcp' && proto !== 'udp')) {
        io.write('% Port filter syntax: eq <1-65535> (tcp/udp only)\n');
        return;
      }
      const p = decimalInteger(args[5]);
      if (!Number.isInteger(p) || p < 1 || p > 65535) {
        io.write(`% Invalid TCP/UDP port "${args[5]}"\n`);
        return;
      }
      dport = p;
    }
    dev.addAclRule({ verdict, proto, srcNet, dstNet, dport });
  }

  private formatIpInterfaceBrief(): string {
    const lines = ['Interface              IP-Address      Administrative state  Link   Condition'];
    for (const iface of this.device.interfaces) {
      const ipStr = iface.ip ? ipToString(iface.ip.addr) : 'unassigned';
      const status = iface.up ? 'up' : 'administratively down';
      const proto = iface.operationalUp ? 'up' : 'down';
      const condition = iface.errDisabled ? 'err-disabled' : '';
      lines.push(`${iface.name.padEnd(23)}${ipStr.padEnd(16)}${status.padEnd(22)}${proto.padEnd(7)}${condition}`.trimEnd());
    }
    if (this.device instanceof L3SwitchDevice) {
      for (const svi of [...this.device.svis.values()].sort((a, b) => a.vlanId - b.vlanId)) {
        const name = `Vlan${svi.vlanId}`;
        const ipStr = svi.ip ? ipToString(svi.ip.addr) : 'unassigned';
        const status = svi.up ? 'up' : 'administratively down';
        const proto = this.device.isSviOperational(svi.vlanId) ? 'up' : 'down';
        lines.push(`${name.padEnd(23)}${ipStr.padEnd(16)}${status.padEnd(22)}${proto}`);
      }
    }
    return lines.join('\n') + '\n';
  }

  private formatL3SwitchIpRoute(dev: L3SwitchDevice): string {
    const lines: string[] = [];
    if (!dev.ipRoutingEnabled) {
      lines.push('IP routing is disabled (run "ip routing" in global config).');
    }
    for (const svi of [...dev.svis.values()].sort((a, b) => a.vlanId - b.vlanId)) {
      if (!dev.isSviOperational(svi.vlanId) || !svi.ip) continue;
      const net = networkOf(svi.ip.addr, svi.ip.prefix);
      lines.push(`C    ${ipToString(net)}/${svi.ip.prefix} is directly connected, Vlan${svi.vlanId}`);
    }
    for (const r of dev.staticRoutes) {
      const code = r.prefix === 0 ? 'S*' : 'S';
      lines.push(`${code}    ${ipToString(r.dest)}/${r.prefix} via ${ipToString(r.via)}`);
    }
    if (lines.length === 0) return 'Routing table is empty.\n';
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
      } else if (r.kind === 'ospf') {
        lines.push(
          `O    ${dest} [110/${r.metric ?? 10}] via ${r.via !== null ? ipToString(r.via) : '?'}, ${r.ifaceName}`,
        );
      } else if (r.kind === 'rip') {
        lines.push(
          `R    ${dest} [120/${r.metric ?? 1}] via ${r.via !== null ? ipToString(r.via) : '?'}, ${r.ifaceName}`,
        );
      } else {
        const code = r.prefix === 0 ? 'S*' : 'S';
        const via = r.via !== null ? `via ${ipToString(r.via)}, ` : '';
        lines.push(`${code}    ${dest} ${via}${r.ifaceName}`);
      }
    }
    return lines.join('\n') + '\n';
  }

  private formatIpProtocols(dev: IpDevice): string {
    const lines: string[] = [];
    if (dev.ripEnabled) {
      lines.push('Routing Protocol is "rip v2"');
      lines.push('  KONEK enables it on all configured IPv4 interfaces without auto-summary.');
      lines.push(`  Learned RIP routes: ${dev.routes().filter((r) => r.kind === 'rip').length}`);
    }
    if (dev.ospfEnabled) {
      lines.push(`Routing Protocol is "ospf 1" (Area ${dev.ospfArea})`);
      lines.push('  KONEK simulates a single area, without a designated router election.');
      lines.push(`  Router ID: ${dev.effectiveOspfRouterId()}`);
      lines.push(`  Neighbors: ${dev.ospfNeighbors.size}`);
      lines.push(`  Learned OSPF routes: ${dev.routes().filter((r) => r.kind === 'ospf').length}`);
    }
    if (lines.length === 0) return 'No dynamic routing protocols enabled.\n';
    return lines.join('\n') + '\n';
  }

  private formatOspfNeighbors(dev: IpDevice): string {
    if (!dev.ospfEnabled) return 'OSPF is not enabled.\n';
    if (dev.ospfNeighbors.size === 0) return 'No OSPF neighbors discovered.\n';
    const lines = ['Neighbor ID     State             Address         Interface'];
    for (const n of dev.ospfNeighbors.values()) {
      const stateLabel = n.state === 'FULL' ? 'FULL (simulated)' : n.state;
      lines.push(
        `${n.routerId.padEnd(16)}${stateLabel.padEnd(18)}${ipToString(n.ip).padEnd(16)}${n.ifaceName}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private formatAccessLists(dev: IpDevice): string {
    const fwd = dev.fw.filter.forward;
    if (!fwd.declared || fwd.rules.length === 0) {
      return `Forward chain policy: ${fwd.declared ? fwd.policy : 'accept'} (no ACL rules)\n`;
    }
    const lines = [`Forward ACL (default policy: ${fwd.policy}):`];
    for (const r of fwd.rules) {
      lines.push(`  #${r.handle} ${filterRuleText(r)}`);
    }
    return lines.join('\n') + '\n';
  }

  private formatNatTranslations(dev: IpDevice): string {
    const lines: string[] = [];
    const rules = dev.fw.nat.postrouting.rules;
    if (rules.length === 0) {
      lines.push('No NAT rules configured.');
    } else {
      lines.push('Configured NAT rules:');
      for (const r of rules) lines.push(`  #${r.handle} ${natRuleText(r)}`);
    }
    const xlats = dev.getNatTranslations();
    if (xlats.length === 0) {
      lines.push('Active translations: (none)');
    } else {
      lines.push('Proto  Inside Local         Inside Global        Outside');
      for (const e of xlats) {
        const local = `${ipToString(e.orig.srcIp)}:${e.orig.srcPort}`;
        const global = `${ipToString(e.trans.srcIp)}:${e.trans.srcPort}`;
        const out = `${ipToString(e.trans.dstIp)}:${e.trans.dstPort}`;
        lines.push(`${e.orig.proto.toUpperCase().padEnd(7)}${local.padEnd(21)}${global.padEnd(21)}${out}`);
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

  private formatVlanBrief(sw: SwitchDevice): string {
    const rows = sw.getVlanSummary();
    const lines = ['VLAN    Name                             Status    Ports'];
    for (const r of rows) {
      const name = r.vlan === 1 ? 'default' : `VLAN${String(r.vlan).padStart(4, '0')}`;
      lines.push(
        `${String(r.vlan).padEnd(8)}${name.padEnd(33)}${'active'.padEnd(10)}${r.ports.join(', ')}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private formatTrunkTable(sw: SwitchDevice): string {
    const trunks = sw.getTrunkPorts();
    if (trunks.length === 0) return 'No trunk ports configured.\n';
    const lines = ['Port        Mode        Encapsulation  Native vlan  Vlans allowed'];
    for (const t of trunks) {
      const allowed = t.allowedVlans === 'all' ? '1-4094' : t.allowedVlans.join(',');
      lines.push(
        `${t.port.padEnd(12)}${'on'.padEnd(12)}${'802.1q'.padEnd(15)}${String(t.nativeVlan).padEnd(13)}${allowed}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private formatSpanningTree(sw: SwitchDevice): string {
    const s = sw.getStpSummary();
    if (!s.enabled) return 'Spanning tree is disabled.\n';
    const lines = [
      'Spanning tree enabled protocol stp',
      `  Root ID    Priority ${s.rootPriority}   Address ${s.rootMac}${s.isRoot ? ' (This bridge is the root)' : ''}`,
      `             Cost ${s.rootCost}   Root Port ${s.rootPort ?? 'none'}`,
      `  Bridge ID  Priority ${s.bridgePriority}   Address ${s.bridgeMac}`,
      'Interface   Role       State        Cost',
    ];
    for (const p of s.ports) {
      if (p.state === 'disabled') continue;
      const roleCol = p.role.toUpperCase().padEnd(11);
      const stateCol = (p.state === 'forwarding' ? 'FWD' : 'BLK').padEnd(13);
      lines.push(`${p.port.padEnd(12)}${roleCol}${stateCol}${p.cost}`);
    }
    return lines.join('\n') + '\n';
  }

  private formatPortSecurity(sw: SwitchDevice, port?: string): string {
    const rows = sw.getPortSecuritySummary().filter((row) => port === undefined || row.port === port);
    if (rows.length === 0) return 'No port security configured.\n';
    const lines = ['Port     Enabled  MaxMAC  Learned  Violation  Count  Status'];
    for (const r of rows) {
      const iface = sw.getInterface(r.port);
      const st = r.errDisabled ? 'err-disabled'
        : r.enabled ? (iface?.operationalUp ? 'secure-up' : 'secure-down') : 'disabled';
      lines.push(
        `${r.port.padEnd(9)}${(r.enabled ? 'yes' : 'no').padEnd(9)}${String(r.maxMacs).padEnd(8)}${String(r.learnedCount).padEnd(9)}${r.violation.padEnd(11)}${String(r.violationCount).padEnd(7)}${st}`,
      );
    }
    return lines.join('\n') + '\n';
  }

  private formatWireless(ap: ApDevice): string {
    const uplink = ap.getInterface('eth0');
    const lines = [
      `Access Point: ${ap.name}`,
      `  Radio    : ${ap.wifiEnabled ? 'ENABLED' : 'DISABLED'} (Channel ${ap.wifiChannel})`,
      `  SSID     : ${ap.ssid}`,
      `  Security : ${ap.wifiSecurity.toUpperCase()}`,
      `  Uplink   : eth0 (${uplink?.operationalUp ? 'up' : 'down'})`,
      'Radio Port  Client           Status',
    ];
    const clients = ap.associatedClients();
    if (clients.length === 0) {
      lines.push('(no wireless links connected)');
    } else {
      for (const c of clients) {
        lines.push(
          `${c.iface.padEnd(12)}${(c.device.name + ':' + c.peerIface).padEnd(17)}${c.status.ok ? 'ASSOCIATED' : c.status.reason}`,
        );
      }
    }
    return lines.join('\n') + '\n';
  }

  private formatIpv6InterfaceBrief(dev: IpDevice): string {
    const lines = ['Interface              Status/Protocol       IPv6 Address'];
    for (const i of dev.interfaces) {
      const st = `${i.up ? 'up' : 'down'}/${i.operationalUp ? 'up' : 'down'}`;
      const addr = i.ipv6 ? ipv6CidrToString(i.ipv6.addr, i.ipv6.prefix) : 'unassigned';
      lines.push(`${i.name.padEnd(23)}${st.padEnd(22)}${addr}`);
    }
    return lines.join('\n') + '\n';
  }

  private formatIpv6Route(dev: IpDevice): string {
    const rs = dev.routes6();
    if (rs.length === 0) return 'IPv6 routing table is empty.\n';
    const lines: string[] = [];
    for (const r of rs) {
      const code = r.kind === 'connected' ? 'C' : 'S';
      const via = r.via !== null ? `via ${ipv6ToString(r.via)}, ` : '';
      lines.push(`${code}   ${ipv6CidrToString(ipv6NetworkOf(r.dest, r.prefix), r.prefix)} ${via}${r.ifaceName}`);
    }
    return lines.join('\n') + '\n';
  }

  private formatIpv6Neighbors(dev: IpDevice): string {
    const entries = dev.freshNdpEntries();
    if (entries.size === 0) return 'No IPv6 NDP neighbors discovered.\n';
    const lines = ['IPv6 Address                  Link-layer Address     Interface'];
    for (const [addr, e] of entries.entries()) {
      lines.push(`${ipv6ToString(addr).padEnd(30)}${e.mac.padEnd(23)}${e.ifaceName}`);
    }
    return lines.join('\n') + '\n';
  }

  private formatCdpNeighbors(): string {
    const rows: string[] = [];
    const capMap: Record<string, string> = {
      router: 'R',
      switch: 'S',
      firewall: 'F',
      ap: 'AP',
      server: 'H S',
      host: 'H',
    };
    for (const iface of this.device.interfaces) {
      if (iface.parent || !iface.operationalUp || !iface.link) continue;
      const peerIface = iface.link.other(iface);
      const peerDev = peerIface.device;
      const cap = capMap[peerDev.kind] ?? 'H';
      rows.push(
        `${peerDev.name.padEnd(16)}${iface.name.padEnd(15)}${cap.padEnd(13)}${'KONEK'.padEnd(11)}${peerIface.name}`,
      );
    }
    if (rows.length === 0) return 'No CDP neighbors discovered.\n';
    return [
      'KONEK direct-link neighbors (CDP-style view)',
      'Capability Codes: R - Router, S - Switch, F - Firewall, AP - Access Point, H - Host',
      'Device ID       Local Intrfce  Capability   Platform   Port ID',
      ...rows,
    ].join('\n') + '\n';
  }

  private reloadFromStartupConfig(io: TermIO): void {
    const saved = this.device.startupConfig;
    if (this.device instanceof SwitchDevice) {
      this.device.clearDynamicState();
    } else if (this.device instanceof IpDevice) {
      this.device.clearDynamicState();
    }

    if (!saved) {
      this.mode = 'user';
      this.selectedIface = null;
      this.selectedSvi = null;
      io.write('% No startup-config saved (run "write memory" first). Dynamic tables cleared.\n');
      return;
    }

    if (this.device instanceof SwitchDevice) {
      this.device.stpEnabled = false;
      this.device.stpPriority = 32768;
      this.device.createdVlans = new Set([1]);
      this.device.portConfigs.clear();
      this.device.portSecurity.clear();
      for (const iface of this.device.interfaces) iface.up = true;
      if (this.device instanceof L3SwitchDevice) {
        this.device.ipRoutingEnabled = false;
        this.device.svis.clear();
        this.device.staticRoutes = [];
      }
    } else if (this.device instanceof IpDevice) {
      const subs = this.device.interfaces.filter((i) => i.parent !== null).map((i) => i.name);
      for (const sub of subs) this.device.removeSubinterface(sub);
      for (const iface of this.device.interfaces) {
        iface.ip = null;
        iface.ipv6 = null;
        iface.up = true;
      }
      this.device.staticRoutes = [];
      this.device.ipv6StaticRoutes = [];
      this.device.ipv6UnicastRouting = false;
      this.device.enableRip(false);
      this.device.enableOspf(false);
      this.device.ospfRouterId = null;
      this.device.fw.filter.forward.rules = [];
      this.device.fw.nat.postrouting.rules = [];
    }

    const replay = new IosCliSession(this.device);
    const noop: TermIO = { write: () => {} };
    const noopDone = () => {};
    replay.exec('enable', noop, noopDone);
    replay.exec('configure terminal', noop, noopDone);
    for (const rawLine of saved.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed === 'end') continue;
      if (trimmed === '!') {
        if (replay.getMode() === 'config-if' || replay.getMode() === 'config-router') {
          replay.exec('exit', noop, noopDone);
        }
        continue;
      }
      replay.exec(trimmed, noop, noopDone);
    }

    this.mode = 'user';
    this.selectedIface = null;
    this.selectedSvi = null;
    io.write(`% Reloading ${this.device.name} from startup-config...\n[OK] Reload complete.\n`);
  }

  private renderRunningConfig(): string {
    const lines: string[] = ['!', `hostname ${this.device.name}`, '!'];
    if (this.device instanceof IpDevice && this.device.ipv6UnicastRouting) {
      lines.push('ipv6 unicast-routing');
      lines.push('!');
    }
    if (this.device instanceof SwitchDevice) {
      if (this.device instanceof L3SwitchDevice && this.device.ipRoutingEnabled) {
        lines.push('ip routing');
      }
      if (this.device.stpEnabled) lines.push('spanning-tree mode stp');
      if (this.device.stpPriority !== 32768) {
        lines.push(`spanning-tree priority ${this.device.stpPriority}`);
      }
      const custom = [...this.device.createdVlans].filter((v) => v !== 1).sort((a, b) => a - b);
      for (const v of custom) lines.push(`vlan ${v}`);
      if (
        custom.length ||
        this.device.stpEnabled ||
        this.device.stpPriority !== 32768 ||
        (this.device instanceof L3SwitchDevice && this.device.ipRoutingEnabled)
      ) {
        lines.push('!');
      }
    }
    for (const iface of this.device.interfaces) {
      lines.push(`interface ${iface.name}`);
      if (iface.parent !== null && iface.vlanId !== null) {
        lines.push(` encapsulation dot1q ${iface.vlanId}`);
      }
      if (this.device instanceof SwitchDevice) {
        const cfg = this.device.getPortConfig(iface.name);
        lines.push(` switchport mode ${cfg.mode}`);
        if (cfg.mode === 'access' && cfg.accessVlan !== 1) {
          lines.push(` switchport access vlan ${cfg.accessVlan}`);
        } else if (cfg.mode === 'trunk') {
          if (cfg.nativeVlan !== 1) lines.push(` switchport trunk native vlan ${cfg.nativeVlan}`);
          if (cfg.allowedVlans !== 'all') {
            lines.push(` switchport trunk allowed vlan ${cfg.allowedVlans.join(',')}`);
          }
        }
        const ps = this.device.portSecurity.get(iface.name);
        if (ps?.enabled) {
          lines.push(' switchport port-security');
          if (ps.maxMacs !== 1) lines.push(` switchport port-security maximum ${ps.maxMacs}`);
          if (ps.violation !== 'shutdown') {
            lines.push(` switchport port-security violation ${ps.violation}`);
          }
        }
      }
      if (iface.ip) {
        lines.push(
          ` ip address ${ipToString(iface.ip.addr)} ${prefixToMaskString(iface.ip.prefix)}`,
        );
      } else if (!(this.device instanceof SwitchDevice)) {
        lines.push(' no ip address');
      }
      if (iface.ipv6) {
        lines.push(` ipv6 address ${ipv6CidrToString(iface.ipv6.addr, iface.ipv6.prefix)}`);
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
      if (this.device.ripEnabled) {
        lines.push('router rip', ' version 2', ' no auto-summary');
        lines.push('!');
      }
      if (this.device.ospfEnabled) {
        lines.push('router ospf 1');
        if (this.device.ospfRouterId) lines.push(` router-id ${this.device.ospfRouterId}`);
        lines.push('!');
      } else if (this.device.ospfRouterId) {
        lines.push(`ospf router-id ${this.device.ospfRouterId}`);
        lines.push('!');
      }
      for (const r of this.device.fw.filter.forward.rules) {
        const v = r.verdict === 'accept' ? 'permit' : 'deny';
        const proto = r.match.proto ?? 'ip';
        const src = r.match.srcNet ? cidrToString(r.match.srcNet.addr, r.match.srcNet.prefix) : 'any';
        const dst = r.match.dstNet ? cidrToString(r.match.dstNet.addr, r.match.dstNet.prefix) : 'any';
        const eq = r.match.dport ? ` eq ${r.match.dport.from}` : '';
        lines.push(`access-list ${v} ${proto} ${src} ${dst}${eq}`);
      }
      for (const nr of this.device.fw.nat.postrouting.rules) {
        if (nr.action.type === 'masquerade' && nr.match.oif) {
          const src = nr.match.srcNet ? ` ${cidrToString(nr.match.srcNet.addr, nr.match.srcNet.prefix)}` : '';
          lines.push(`ip nat inside source overload ${nr.match.oif}${src}`);
        }
      }
      for (const r6 of this.device.ipv6StaticRoutes) {
        if (r6.via !== null) {
          lines.push(`ipv6 route ${ipv6CidrToString(r6.dest, r6.prefix)} ${ipv6ToString(r6.via)}`);
        }
      }
    }
    if (this.device instanceof L3SwitchDevice) {
      for (const svi of [...this.device.svis.values()].sort((a, b) => a.vlanId - b.vlanId)) {
        lines.push(`interface Vlan${svi.vlanId}`);
        if (svi.ip) {
          lines.push(
            ` ip address ${ipToString(svi.ip.addr)} ${prefixToMaskString(svi.ip.prefix)}`,
          );
        } else {
          lines.push(' no ip address');
        }
        lines.push(svi.up ? ' no shutdown' : ' shutdown');
        lines.push('!');
      }
      for (const r of this.device.staticRoutes) {
        lines.push(
          `ip route ${ipToString(r.dest)} ${prefixToMaskString(r.prefix)} ${ipToString(r.via)}`,
        );
      }
      if (this.device.staticRoutes.length) lines.push('!');
    }
    lines.push('end');
    return lines.join('\n') + '\n';
  }

  private helpForMode(): string {
    const isSw = this.device instanceof SwitchDevice;
    const isL3Sw = this.device instanceof L3SwitchDevice;
    switch (this.mode) {
      case 'user':
        return isSw
          ? 'User EXEC commands:\n  enable\n  show <vlan brief | interfaces trunk | spanning-tree | port-security | mac address-table | ip interface brief' +
              (isL3Sw ? ' | ip route' : '') +
              ' | cdp neighbors' +
              (this.device instanceof ApDevice ? ' | wireless' : '') +
              '>\n  ?\n'
          : 'User EXEC commands:\n  enable\n  show <ip interface brief | ip route | ip protocols | ip ospf neighbor | access-lists | ip nat translations | cdp neighbors | ipv6 ...>\n  ping [-c N] [-t TTL] <IPv4|IPv6>\n  traceroute [-m N] <IPv4|IPv6>\n  ?\n';
      case 'privileged':
        return isSw
          ? 'Privileged EXEC commands:\n' +
              '  configure terminal | conf t\n' +
              '  show vlan brief\n' +
              '  show interfaces trunk\n' +
              '  show spanning-tree\n' +
              '  show port-security [interface <port>]\n' +
              (this.device instanceof ApDevice ? '  show wireless\n' : '') +
              '  show mac address-table\n' +
              '  show ip interface brief | ' +
              (isL3Sw ? 'show ip route | ' : '') +
              'show cdp neighbors\n' +
              '  show running-config | show startup-config\n' +
              '  copy running-config startup-config | write memory\n' +
              '  reload | disable | exit | ?\n'
          : 'Privileged EXEC commands:\n' +
              '  configure terminal | conf t\n' +
              '  show ip interface brief | show ipv6 interface brief\n' +
              '  show ip route | show ipv6 route\n' +
              '  show ip protocols | show ip ospf neighbor | show cdp neighbors\n' +
              '  show access-lists | show ip nat translations\n' +
              '  show ipv6 neighbors\n' +
              '  show running-config | show startup-config\n' +
              '  ping [-c N] [-t TTL] <IPv4|IPv6>\n' +
              '  traceroute [-m N] <IPv4|IPv6>\n' +
              '  Probe flags are KONEK shortcuts.\n' +
              '  copy running-config startup-config | write memory\n' +
              '  reload | disable | exit | ?\n';
      case 'config':
        return isSw
          ? 'Global config commands:\n' +
              '  hostname <name>\n' +
              '  vlan <1-4094>\n' +
              '  spanning-tree [mode stp | priority <0-61440>]  (KONEK single-tree STP)\n' +
              '  no spanning-tree\n' +
              (isL3Sw
                ? '  ip routing | no ip routing\n' +
                  '  interface <port | vlan <1-4094>>\n' +
                  '  no interface vlan <1-4094>\n' +
                  '  ip route <network> <mask> <next-hop>\n' +
                  '  no ip route <network> <mask>\n'
                : '  interface <port>\n') +
              '  do show <command>\n' +
              '  exit | end | ?\n'
          : 'Global config commands:\n' +
              '  hostname <name>\n' +
              '  interface <port | port.vlan>  (example: GigabitEthernet0/0 or g0/0)\n' +
              '  no interface <port.vlan>\n' +
              '  ip route <network> <mask> <next-hop>\n' +
              '  no ip route <network> <mask> [<next-hop>]\n' +
              '  router rip | no router rip\n' +
              '  router ospf 1 | no router ospf 1\n' +
              '  ospf router-id <IPv4>  (KONEK global shortcut)\n' +
              '  access-list <permit|deny> <ip|icmp|tcp|udp> <src|any> <dst|any> [eq <port>]  (KONEK forwarding ACL)\n' +
              '  ip nat inside source overload <out-iface> [<src-cidr>]  (KONEK PAT shortcut)\n' +
              '  ipv6 unicast-routing | ipv6 route <cidr> <next-hop>\n' +
              '  do show <command>\n' +
              '  exit | end | ?\n';
      case 'config-router':
        return (this.routingProtocol === 'rip'
          ? 'RIP config commands:\n  version 2\n  no auto-summary\n'
          : 'OSPF config commands (Area 0):\n  router-id <IPv4>\n') +
          'KONEK runs this protocol on all configured IPv4 interfaces.\n' +
          '  do show <command>\n  exit | end | ?\n';
      case 'config-if':
        if (isL3Sw && this.selectedSvi !== null) {
          return (
            'SVI config commands:\n' +
            '  ip address <IPv4> <mask> | no ip address\n' +
            '  shutdown | no shutdown\n' +
            '  do show <command>\n' +
            '  exit | end | ?\n'
          );
        }
        return isSw
          ? 'Interface config commands:\n' +
              '  switchport mode <access | trunk>\n' +
              '  switchport access vlan <1-4094>\n' +
              '  switchport trunk native vlan <1-4094>\n' +
              '  switchport trunk allowed vlan <all | list>\n' +
              '  switchport port-security [maximum <1-16> | violation <restrict|shutdown>]\n' +
              '  no switchport port-security\n' +
              '  shutdown | no shutdown\n' +
              '  After fixing a security violation, run shutdown, then no shutdown.\n' +
              '  do show <command>\n' +
              '  exit | end | ?\n'
          : 'Interface config commands:\n' +
              '  encapsulation dot1q <1-4094>   (subinterfaces only)\n' +
              '  ip address <IPv4> <mask> | no ip address\n' +
              '  ipv6 address <IPv6>/<prefix> | no ipv6 address\n' +
              '  shutdown | no shutdown\n' +
              '  do show <command>\n' +
              '  exit | end | ?\n';
    }
  }
}
