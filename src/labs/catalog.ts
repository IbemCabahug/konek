import { IpDevice, Network, createDevice, parseIp } from '../engine';
import type { LabDefinition } from './types';

interface TopoDeviceDef {
  id: string;
  kind: 'host' | 'switch' | 'router';
  x: number;
  y: number;
  ports: { id: string; ipv4: string | null; prefix: number | null; adminUp: boolean }[];
  gateway: string | null;
  routes: { network: string; prefix: number; via: string }[];
}

interface TopoLinkDef {
  id: string;
  a: { device: string; port: string };
  b: { device: string; port: string };
}

interface TopoDef {
  devices: TopoDeviceDef[];
  links: TopoLinkDef[];
}

const ip = (s: string) => parseIp(s)!;

export const BASE_TOPOLOGIES: Record<'A' | 'B' | 'C', TopoDef> = {
  A: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 160,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 160,
        y: 60,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 290,
        y: 160,
        ports: [{ id: 'eth0', ipv4: '192.168.10.20', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'S1:p2-H2:eth0', a: { device: 'S1', port: 'p2' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
  B: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 30,
        y: 135,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 160,
        y: 40,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'S2',
        kind: 'switch',
        x: 290,
        y: 135,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 290,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.20.20', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'S1:p2-R1:g0/0', a: { device: 'S1', port: 'p2' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-S2:p1', a: { device: 'R1', port: 'g0/1' }, b: { device: 'S2', port: 'p1' } },
      { id: 'S2:p2-H2:eth0', a: { device: 'S2', port: 'p2' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
  C: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 30,
        y: 135,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 90,
        y: 40,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '10.0.0.1', prefix: 30, adminUp: true },
        ],
        gateway: null,
        routes: [{ network: '192.168.20.0', prefix: 24, via: '10.0.0.2' }],
      },
      {
        id: 'R2',
        kind: 'router',
        x: 230,
        y: 40,
        ports: [
          { id: 'g0/0', ipv4: '10.0.0.2', prefix: 30, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [{ network: '192.168.10.0', prefix: 24, via: '10.0.0.1' }],
      },
      {
        id: 'S2',
        kind: 'switch',
        x: 290,
        y: 135,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 290,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.20.20', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'S1:p2-R1:g0/0', a: { device: 'S1', port: 'p2' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-R2:g0/0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'R2', port: 'g0/0' } },
      { id: 'R2:g0/1-S2:p1', a: { device: 'R2', port: 'g0/1' }, b: { device: 'S2', port: 'p1' } },
      { id: 'S2:p2-H2:eth0', a: { device: 'S2', port: 'p2' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
};

export const MVP_LABS: LabDefinition[] = [
  {
    id: 'L01',
    mode: 'learning',
    base: 'A',
    title: 'Your first LAN',
    objectives: [
      'Reconnect H2 to S1 (p2 to eth0).',
      'Set H1 to 192.168.10.10/24 and H2 to 192.168.10.20/24.',
      'Ping H2 from H1 and inspect the cold-cache ARP exchange.',
    ],
    hints: [
      'Use /24 (255.255.255.0) on both hosts.',
      'Check the cable and address before checking ARP.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'H1', port: 'eth0', address: '192.168.10.10', prefix: 24 },
      { check: 'interfaceIPv4', device: 'H2', port: 'eth0', address: '192.168.10.20', prefix: 24 },
      {
        check: 'linkPresent',
        link: { id: 'S1:p2-H2:eth0', a: { device: 'S1', port: 'p2' }, b: { device: 'H2', port: 'eth0' } },
      },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'coldArpExchange', source: 'H1', destination: 'H2' },
    ],
    explanation: 'Same-subnet hosts resolve peer MAC addresses and exchange ICMP without a router.',
  },
  {
    id: 'L02',
    mode: 'troubleshooting',
    base: 'A',
    title: 'The unreachable neighbor',
    objectives: [
      'Inspect both IP configurations.',
      'Restore H2 to 192.168.10.20/24.',
      'Verify both ping directions.',
    ],
    hints: [
      'Neither host has a gateway.',
      'Compare the network portion of each address.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'H2', port: 'eth0', address: '192.168.10.20', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'The original hosts were on different IPv4 networks with no route between them.',
  },
  {
    id: 'L03',
    mode: 'learning',
    base: 'B',
    title: 'Connect two LANs',
    objectives: [
      'Configure R1 LAN interfaces to 192.168.10.1/24 (g0/0) and 192.168.20.1/24 (g0/1).',
      'Enable both interfaces and set H1 and H2 default gateways.',
      'Verify both ping directions.',
    ],
    hints: [
      'Each host gateway is the router address on its own LAN.',
      'Directly connected networks do not need static routes.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'R1', port: 'g0/0', address: '192.168.10.1', prefix: 24 },
      { check: 'interfaceIPv4', device: 'R1', port: 'g0/1', address: '192.168.20.1', prefix: 24 },
      { check: 'interfaceUp', device: 'R1', port: 'g0/0' },
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'gateway', device: 'H1', address: '192.168.10.1' },
      { check: 'gateway', device: 'H2', address: '192.168.20.1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'A router forwards between connected networks; each host uses its local gateway.',
  },
  {
    id: 'L04',
    mode: 'learning',
    base: 'C',
    title: 'Static routes in both directions',
    objectives: [
      'Inspect routing tables on R1 and R2.',
      'Add R1 static route to 192.168.20.0/24 via 10.0.0.2.',
      'Add R2 static route to 192.168.10.0/24 via 10.0.0.1 and verify both directions.',
    ],
    hints: [
      'The transit subnet is 10.0.0.0/30.',
      'An echo reply needs its own route back.',
    ],
    checks: [
      { check: 'routePresent', device: 'R1', network: '192.168.20.0', prefix: 24, via: '10.0.0.2' },
      { check: 'routePresent', device: 'R2', network: '192.168.10.0', prefix: 24, via: '10.0.0.1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'Static routes must cover both the request and reply paths.',
  },
  {
    id: 'L05',
    mode: 'troubleshooting',
    base: 'B',
    title: 'The disabled router port',
    objectives: [
      'Inspect interface states and the packet trace.',
      'Restore R1 g0/1 without changing valid addressing.',
      'Verify both ping directions.',
    ],
    hints: [
      'A cable can be attached while an interface is disabled.',
      'Check administrative and operational status.',
    ],
    checks: [
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'interfaceIPv4', device: 'R1', port: 'g0/1', address: '192.168.20.1', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'The disabled router port prevented forwarding to the second LAN.',
  },
];

export function buildBaseTopology(key: 'A' | 'B' | 'C'): {
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  const def = BASE_TOPOLOGIES[key];
  const network = new Network();
  const positions: Record<string, { x: number; y: number }> = {};

  for (const d of def.devices) {
    const dev = createDevice(network, d.kind, { id: d.id, name: d.id });
    positions[d.id] = { x: d.x, y: d.y };
    for (const p of d.ports) {
      const iface = dev.getInterface(p.id);
      if (!iface) continue;
      iface.up = p.adminUp;
      if (p.ipv4 && p.prefix !== null && dev instanceof IpDevice) {
        dev.setIp(p.id, ip(p.ipv4), p.prefix);
      }
    }
  }

  for (const l of def.links) {
    network.connect(l.a.device, l.b.device, { id: l.id, aIface: l.a.port, bIface: l.b.port });
  }

  for (const d of def.devices) {
    const dev = network.devices.get(d.id);
    if (dev instanceof IpDevice) {
      if (d.gateway) dev.addRoute(0, 0, ip(d.gateway));
      for (const r of d.routes) dev.addRoute(ip(r.network), r.prefix, ip(r.via));
    }
  }

  return { network, positions };
}

export function buildLabNetwork(labId: string): {
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  const lab = MVP_LABS.find((l) => l.id === labId);
  if (!lab) throw new Error(`Unknown lab "${labId}"`);
  const { network, positions } = buildBaseTopology(lab.base);

  switch (lab.id) {
    case 'L01': {
      (network.devices.get('H1') as IpDevice).setIp('eth0', null);
      (network.devices.get('H2') as IpDevice).setIp('eth0', null);
      network.disconnect('S1:p2-H2:eth0');
      break;
    }
    case 'L02': {
      (network.devices.get('H2') as IpDevice).setIp('eth0', ip('192.168.20.20'), 24);
      break;
    }
    case 'L03': {
      const r1 = network.devices.get('R1') as IpDevice;
      r1.setIp('g0/0', null);
      r1.setIp('g0/1', null);
      r1.getInterface('g0/0')!.up = false;
      r1.getInterface('g0/1')!.up = false;
      (network.devices.get('H1') as IpDevice).delRoute(0, 0);
      (network.devices.get('H2') as IpDevice).delRoute(0, 0);
      break;
    }
    case 'L04': {
      (network.devices.get('R1') as IpDevice).delRoute(ip('192.168.20.0'), 24);
      (network.devices.get('R2') as IpDevice).delRoute(ip('192.168.10.0'), 24);
      break;
    }
    case 'L05': {
      network.devices.get('R1')!.getInterface('g0/1')!.up = false;
      break;
    }
  }

  return { lab, network, positions };
}
