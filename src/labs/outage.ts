import { IpDevice, Network, SwitchDevice, parseIp, serializeNetwork } from '../engine';
import { buildBaseTopology } from './catalog';
import type { LabDefinition } from './types';

export const OUTAGE_SCENARIO_COUNT = 6;

export interface GeneratedOutage {
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
  templateIndex: number;
}

const ip = (s: string) => parseIp(s)!;

export function generateRandomOutage(indexOverride?: number): GeneratedOutage {
  const idx =
    indexOverride !== undefined
      ? ((Math.trunc(indexOverride) % OUTAGE_SCENARIO_COUNT) + OUTAGE_SCENARIO_COUNT) %
        OUTAGE_SCENARIO_COUNT
      : Math.floor(Math.random() * OUTAGE_SCENARIO_COUNT);

  const stamp = `${idx + 1}`;

  switch (idx) {
    case 0: {
      const { network, positions } = buildBaseTopology('B');
      network.devices.get('R1')!.getInterface('g0/1')!.up = false;
      const lab: LabDefinition = {
        id: `OUTAGE-${stamp}`,
        mode: 'troubleshooting',
        base: 'CUSTOM',
        title: 'Random Outage: Router Uplink Down',
        objectives: [
          'Users report H1 cannot reach H2 across R1.',
          'Find the administratively shutdown port on R1 and restore it (`no shutdown`).',
          'Verify H1 → H2 reachability with `✉ Send` or `Check Lab`.',
        ],
        hints: [
          'Inspect R1 interface states (`show ip interface brief`) or check cable colors on canvas.',
          'Bring up R1 g0/1.',
        ],
        checks: [
          { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'An administratively shut router interface drops all transit frames and withdraws its connected route.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
    case 1: {
      const { network, positions } = buildBaseTopology('B');
      const h1 = network.devices.get('H1') as IpDevice;
      h1.delRoute(0, 0);
      h1.addRoute(0, 0, ip('192.168.10.99'));
      const lab: LabDefinition = {
        id: `OUTAGE-${stamp}`,
        mode: 'troubleshooting',
        base: 'CUSTOM',
        title: 'Random Outage: Wrong Default Gateway',
        objectives: [
          'H1 fails to reach remote subnet 192.168.20.0/24.',
          'Inspect H1 gateway settings and restore the real R1 g0/0 address (192.168.10.1).',
          'Confirm H1 can ping H2.',
        ],
        hints: [
          'Run `ipconfig` on H1 or check the Configure tab.',
          'Default gateway must match R1 g0/0 (192.168.10.1).',
        ],
        checks: [
          { check: 'gateway', device: 'H1', address: '192.168.10.1' },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'When a host sends off-subnet traffic to an invalid gateway IP, ARP times out locally.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
    case 2: {
      const { network, positions } = buildBaseTopology('C');
      (network.devices.get('R2') as IpDevice).delRoute(ip('192.168.10.0'), 24);
      const lab: LabDefinition = {
        id: `OUTAGE-${stamp}`,
        mode: 'troubleshooting',
        base: 'CUSTOM',
        title: 'Random Outage: Missing Return Route',
        objectives: [
          'H1 packets reach R2, but pings to H2 time out.',
          'Inspect `show ip route` on R2 and restore the return static route to 192.168.10.0/24 via 10.0.0.1.',
          'Verify two-way ping between H1 and H2.',
        ],
        hints: [
          'Compare `show ip route` on R1 and R2.',
          'On R2 run: `ip route 192.168.10.0 255.255.255.0 10.0.0.1`.',
        ],
        checks: [
          { check: 'routePresent', device: 'R2', network: '192.168.10.0', prefix: 24, via: '10.0.0.1' },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'The request and the reply each need a working route. They can take different paths.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
    case 3: {
      const { network, positions } = buildBaseTopology('SOHO_HYBRID');
      const laptop = network.devices.get('LAPTOP1') as IpDevice;
      laptop.wifiClient = { ssid: 'OFFICE-WiFi', passphrase: 'wrong-password' };
      const pc1 = network.devices.get('PC1') as IpDevice;
      if (!pc1.staticRoutes.some((r) => r.prefix === 0)) {
        pc1.addRoute(0, 0, ip('192.168.10.1'));
      }
      const lab: LabDefinition = {
        id: `OUTAGE-${stamp}`,
        mode: 'troubleshooting',
        base: 'CUSTOM',
        title: 'Random Outage: Wi-Fi Authentication Fault',
        objectives: [
          'LAPTOP1 shows red Wi-Fi failure to AP1 (`OFFICE-WiFi`).',
          'Check AP1 (`show wireless`) and update LAPTOP1 WPA2 passphrase (`office2026`).',
          'Confirm LAPTOP1 can reach SRV1 (192.168.20.50).',
        ],
        hints: [
          'Inspect AP1 SSID and WPA2 key in Configure or `show wireless`.',
          'Run `wifi connect OFFICE-WiFi office2026` on LAPTOP1.',
        ],
        checks: [
          { check: 'wifiAssociated', client: 'LAPTOP1', ap: 'AP1', ssid: 'OFFICE-WiFi', security: 'wpa2' },
          { check: 'ping', source: 'LAPTOP1', destination: 'SRV1', success: true },
        ],
        explanation: 'A mismatched WPA2 passphrase prevents 802.11 association before any IP packets can leave wlan0.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
    case 4: {
      const { network, positions } = buildBaseTopology('FW_ACL');
      const fw = network.devices.get('FW1') as IpDevice;
      fw.addAclRule({ verdict: 'drop', proto: 'tcp', dport: 80 });
      const lab: LabDefinition = {
        id: `OUTAGE-${stamp}`,
        mode: 'troubleshooting',
        base: 'CUSTOM',
        title: 'Random Outage: Firewall HTTP Block',
        objectives: [
          'H1 can ping SRV1 (192.168.20.50), but `curl http://192.168.20.50/` times out.',
          'Inspect FW1 forward ACL (`show access-lists`) and remove the blocking TCP/80 rule (`no access-list 1`).',
          'Verify HTTP 200 OK from H1 to SRV1.',
        ],
        hints: [
          'ICMP works while TCP/80 fails — check FW1 firewall rules.',
          'On FW1 run `enable` -> `conf t` -> `no access-list 1`.',
        ],
        checks: [
          { check: 'httpGetCheck', source: 'H1', url: 'http://192.168.20.50/', expectedStatus: 200 },
        ],
        explanation: 'Layer-4 firewall ACLs can silently block TCP web traffic even when Layer-3 ICMP pings succeed.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
    default: {
      const { network, positions } = buildBaseTopology('VLAN_ISO');
      const s1 = network.devices.get('S1') as SwitchDevice;
      s1.setAccessVlan('p1', 1);
      s1.setAccessVlan('p2', 99);
      const lab: LabDefinition = {
        id: `OUTAGE-${stamp}`,
        mode: 'troubleshooting',
        base: 'CUSTOM',
        title: 'Random Outage: Switch VLAN Mismatch',
        objectives: [
          'H1 and H2 share 192.168.10.0/24 on S1, yet cannot ping each other.',
          'Inspect `show vlan brief` on S1 and restore S1:p2 back to VLAN 1 (`switchport access vlan 1`).',
          'Verify H1 can ping H2.',
        ],
        hints: [
          'Compare access VLANs on S1 p1 and p2.',
          'On S1 run: `interface p2` -> `switchport access vlan 1`.',
        ],
        checks: [
          { check: 'switchPortVlan', device: 'S1', port: 'p2', mode: 'access', accessVlan: 1 },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'Ports on different switch access VLANs live in separate Layer-2 broadcast domains.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
  }
}
