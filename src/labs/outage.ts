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
        title: 'Random Outage · Two offices cannot connect',
        objectives: [
          'H1 and H2 are in different offices. H1 can no longer ping H2.',
          'Use Send to see where the message stops. Restore the connection and test it again.',
        ],
        hints: [
          'Check the cables and ports on the path from H1 to H2.',
          'On R1, open Configure or run `show ip interface brief`. Look for a port marked administratively down (turned off in the settings).',
          'On R1, turn on g0/1 in Configure or use `enable`, `conf t`, `interface g0/1`, and `no shutdown` in Terminal. Retest the ping.',
        ],
        checks: [
          { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'R1’s port to H2’s network was turned off in its settings. Turning it back on gave R1 a working path to H2’s network.',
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
        title: 'Random Outage · One computer cannot reach the other office',
        objectives: [
          'H1 cannot ping H2 in the other office. The cables are still attached.',
          'Find what stops H1 from reaching H2 and retest after the repair.',
        ],
        hints: [
          'Use Send and look at the first place the message fails.',
          'In H1’s Configure tab, compare the default gateway (the way out of its network) with R1’s address on H1’s side.',
          'On H1, open Configure and set the Default gateway to `192.168.10.1`, the address of R1 g0/0. Retest the ping.',
        ],
        checks: [
          { check: 'gateway', device: 'H1', address: '192.168.10.1' },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'H1 needed a nearby router to reach H2. It asked for a gateway address nobody used, so nobody answered. Setting the address of R1 fixed the path.',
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
        title: 'Random Outage · The ping gets no answer',
        objectives: [
          'A ping from H1 to H2 gets no reply. There are two routers between them.',
          'Watch the messages in Packets. Find where the request or reply stops and restore the connection.',
        ],
        hints: [
          'A ping is a round trip. Watch the request and the reply separately.',
          'Run `show ip route` on both routers. Which one has no directions back to H1’s network?',
          'On R2, enter `enable`, `conf t`, and `ip route 192.168.10.0 255.255.255.0 10.0.0.1` to send replies toward R1.',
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
        title: 'Random Outage · The laptop cannot reach the server',
        objectives: [
          'LAPTOP1 cannot reach SRV1 (`192.168.20.50`). Check whether wired PC1 can still reach it.',
          'Find where LAPTOP1’s connection fails and restore its access to SRV1.',
        ],
        hints: [
          'Compare how PC1 and LAPTOP1 connect to the same network.',
          'Run `show wireless` on AP1 to see the connection status. Open AP1’s Configure tab to check its Wi-Fi network name (SSID) and password.',
          'On LAPTOP1, run `wifi connect OFFICE-WiFi office2026` in Terminal and test the connection to SRV1 again.',
        ],
        checks: [
          { check: 'wifiAssociated', client: 'LAPTOP1', ap: 'AP1', ssid: 'OFFICE-WiFi', security: 'wpa2' },
          { check: 'ping', source: 'LAPTOP1', destination: 'SRV1', success: true },
          { check: 'ping', source: 'PC1', destination: 'SRV1', success: true },
        ],
        explanation: 'The Wi-Fi password was wrong, so the laptop could not send data. KONEK shows this as a failed link. A real WPA2-Personal network checks the password during a security handshake after the device first joins the access point.',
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
        title: 'Random Outage · The web page will not open',
        objectives: [
          'H1 can ping SRV1 (192.168.20.50), but `curl http://192.168.20.50/` times out.',
          'Find why pings work while web requests fail. Restore the page and confirm the ping still works.',
        ],
        hints: [
          'A ping and a web request are different messages. Look for a drop in Packets after running curl.',
          'On FW1, run `show access-lists` to see which rules might block web requests on TCP port 80.',
          'The single blocking rule in this lab is rule 1. On FW1, run `enable`, `conf t`, and `no access-list 1`. Try the page again.',
        ],
        checks: [
          { check: 'httpGetCheck', source: 'H1', url: 'http://192.168.20.50/', expectedStatus: 200 },
          { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
        ],
        explanation: 'The firewall allowed pings but blocked web requests on TCP port 80. Removing that rule let the web server answer.',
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
        title: 'Random Outage · Two nearby computers cannot connect',
        objectives: [
          'H1 and H2 have addresses on the same local network, but H1 cannot ping H2.',
          'Find what separates them even though both plug into S1. Restore the connection and test it again.',
        ],
        hints: [
          'Use Send and follow H1’s first message on the switch.',
          'Run `show vlan brief` on S1 and compare the groups (VLANs) for the two PC ports.',
          'On S1, move port p2 back to VLAN 1 in Configure. In Terminal, use `enable`, `conf t`, `interface p2`, then `switchport access vlan 1`.',
        ],
        checks: [
          { check: 'switchPortVlan', device: 'S1', port: 'p2', mode: 'access', accessVlan: 1 },
          { check: 'ping', source: 'H1', destination: 'H2', success: true },
        ],
        explanation: 'H1 and H2 were on different VLANs, which kept their local messages apart. Putting the ports in the same group let the computers talk.',
        customSave: serializeNetwork(network, positions),
      };
      return { lab, network, positions, templateIndex: idx };
    }
  }
}
