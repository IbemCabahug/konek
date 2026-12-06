import { ApDevice, IpDevice, L3SwitchDevice, Network, SwitchDevice, createDevice, parseIp, parseIpv6 } from '../engine';
import type { BaseTopologyKey, LabDefinition } from './types';

interface TopoDeviceDef {
  id: string;
  kind: 'host' | 'switch' | 'l3switch' | 'router' | 'firewall' | 'server' | 'ap';
  x: number;
  y: number;
  ports: {
    id: string;
    ipv4: string | null;
    prefix: number | null;
    ipv6?: string | null;
    ipv6Prefix?: number | null;
    adminUp: boolean;
  }[];
  gateway: string | null;
  routes: { network: string; prefix: number; via: string }[];
  stp?: { enabled: boolean; priority: number };
  nameserver?: string;
  dhcpServer?: { enabled: boolean; rangeStart: string; rangeEnd: string; router: string | null; dns: string | null };
  dnsServer?: { enabled: boolean; records: [string, string][] };
  httpServer?: { enabled: boolean; port: number; body: string };
  wifiAp?: { ssid: string; security: 'open' | 'wpa2'; passphrase: string; channel: number; enabled: boolean };
  wifiClient?: { ssid: string; passphrase: string };
  ripEnabled?: boolean;
  ospf?: { enabled: boolean; area?: number; routerId?: string };
  ipv6Gateway?: string | null;
  ipv6Routes?: { network: string; prefix: number; via: string }[];
  ipv6UnicastRouting?: boolean;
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

export const BASE_TOPOLOGIES: Record<BaseTopologyKey, TopoDef> = {
  PACKET_TICKET: {
    devices: [
      { id: 'PC1', kind: 'host', x: 0, y: 20, gateway: '192.168.1.254', routes: [],
        ports: [{ id: 'eth0', ipv4: '192.168.1.10', prefix: 24, adminUp: true }] },
      { id: 'PC2', kind: 'host', x: 0, y: 220, gateway: '192.168.1.1', routes: [],
        ports: [{ id: 'eth0', ipv4: '192.168.1.20', prefix: 24, adminUp: true }] },
      { id: 'S1', kind: 'switch', x: 175, y: 120, gateway: null, routes: [], ports: [] },
      { id: 'R1', kind: 'router', x: 350, y: 120, gateway: null, routes: [], ports: [
        { id: 'g0/0', ipv4: '192.168.1.1', prefix: 24, adminUp: true },
        { id: 'g0/1', ipv4: '192.168.2.1', prefix: 24, adminUp: true },
      ] },
      { id: 'SRV1', kind: 'server', x: 525, y: 120, gateway: '192.168.2.1', routes: [],
        ports: [{ id: 'eth0', ipv4: '192.168.2.80', prefix: 24, adminUp: true }] },
    ],
    links: [
      { id: 'PC1:eth0-S1:p1', a: { device: 'PC1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'PC2:eth0-S1:p2', a: { device: 'PC2', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
      { id: 'S1:p3-R1:g0/0', a: { device: 'S1', port: 'p3' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-SRV1:eth0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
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
  VLAN_ISO: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 200,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 160,
        y: 200,
        ports: [{ id: 'eth0', ipv4: '192.168.10.20', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H3',
        kind: 'host',
        x: 300,
        y: 200,
        ports: [{ id: 'eth0', ipv4: '192.168.10.30', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 160,
        y: 55,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'H2:eth0-S1:p2', a: { device: 'H2', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
      { id: 'H3:eth0-S1:p3', a: { device: 'H3', port: 'eth0' }, b: { device: 'S1', port: 'p3' } },
    ],
  },
  ROAS: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 220,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 160,
        y: 135,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 160,
        y: 35,
        ports: [{ id: 'g0/0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 290,
        y: 220,
        ports: [{ id: 'eth0', ipv4: '192.168.20.20', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'H2:eth0-S1:p2', a: { device: 'H2', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
      { id: 'S1:p3-R1:g0/0', a: { device: 'S1', port: 'p3' }, b: { device: 'R1', port: 'g0/0' } },
    ],
  },
  STP_RING: {
    devices: [
      {
        id: 'S1',
        kind: 'switch',
        x: 160,
        y: 30,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
        stp: { enabled: true, priority: 32768 },
      },
      {
        id: 'S2',
        kind: 'switch',
        x: 40,
        y: 155,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
        stp: { enabled: true, priority: 32768 },
      },
      {
        id: 'S3',
        kind: 'switch',
        x: 280,
        y: 155,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
        stp: { enabled: true, priority: 16384 },
      },
      {
        id: 'H1',
        kind: 'host',
        x: 40,
        y: 265,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 280,
        y: 265,
        ports: [{ id: 'eth0', ipv4: '192.168.10.20', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
    ],
    links: [
      { id: 'S1:p1-S2:p1', a: { device: 'S1', port: 'p1' }, b: { device: 'S2', port: 'p1' } },
      { id: 'S2:p2-S3:p1', a: { device: 'S2', port: 'p2' }, b: { device: 'S3', port: 'p1' } },
      { id: 'S3:p2-S1:p2', a: { device: 'S3', port: 'p2' }, b: { device: 'S1', port: 'p2' } },
      { id: 'H1:eth0-S2:p3', a: { device: 'H1', port: 'eth0' }, b: { device: 'S2', port: 'p3' } },
      { id: 'H2:eth0-S3:p3', a: { device: 'H2', port: 'eth0' }, b: { device: 'S3', port: 'p3' } },
    ],
  },
  SVC_DHCP: {
    devices: [
      {
        id: 'SRV1',
        kind: 'server',
        x: 160,
        y: 35,
        ports: [{ id: 'eth0', ipv4: '192.168.10.2', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
        dhcpServer: {
          enabled: false,
          rangeStart: '192.168.10.50',
          rangeEnd: '192.168.10.60',
          router: null,
          dns: null,
        },
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 160,
        y: 135,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 230,
        ports: [{ id: 'eth0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 290,
        y: 230,
        ports: [{ id: 'eth0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
      },
    ],
    links: [
      { id: 'SRV1:eth0-S1:p3', a: { device: 'SRV1', port: 'eth0' }, b: { device: 'S1', port: 'p3' } },
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'H2:eth0-S1:p2', a: { device: 'H2', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
    ],
  },
  SVC_WEB: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 210,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 160,
        y: 115,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 290,
        y: 210,
        ports: [{ id: 'eth0', ipv4: '192.168.10.50', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
        dnsServer: { enabled: true, records: [] },
        httpServer: { enabled: false, port: 80, body: '<h1>Welcome to KONEK</h1>' },
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'SRV1:eth0-S1:p2', a: { device: 'SRV1', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
    ],
  },
  WIFI_LAN: {
    devices: [
      {
        id: 'SRV1',
        kind: 'server',
        x: 35,
        y: 35,
        ports: [{ id: 'eth0', ipv4: '192.168.30.2', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
        dhcpServer: {
          enabled: true,
          rangeStart: '192.168.30.50',
          rangeEnd: '192.168.30.60',
          router: null,
          dns: null,
        },
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 165,
        y: 95,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'AP1',
        kind: 'ap',
        x: 295,
        y: 35,
        ports: [
          { id: 'eth0', ipv4: null, prefix: null, adminUp: true },
          { id: 'wlan1', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
        wifiAp: {
          ssid: 'KONEK-Lab',
          security: 'wpa2',
          passphrase: 'konek2026',
          channel: 6,
          enabled: true,
        },
      },
      {
        id: 'H2',
        kind: 'host',
        x: 35,
        y: 215,
        ports: [{ id: 'eth0', ipv4: '192.168.30.20', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H1',
        kind: 'host',
        x: 295,
        y: 215,
        ports: [{ id: 'wlan0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
        wifiClient: { ssid: 'WrongNet', passphrase: '' },
      },
    ],
    links: [
      { id: 'SRV1:eth0-S1:p3', a: { device: 'SRV1', port: 'eth0' }, b: { device: 'S1', port: 'p3' } },
      { id: 'S1:p1-H2:eth0', a: { device: 'S1', port: 'p1' }, b: { device: 'H2', port: 'eth0' } },
      { id: 'S1:p2-AP1:eth0', a: { device: 'S1', port: 'p2' }, b: { device: 'AP1', port: 'eth0' } },
      { id: 'AP1:wlan1-H1:wlan0', a: { device: 'AP1', port: 'wlan1' }, b: { device: 'H1', port: 'wlan0' } },
    ],
  },
  OSPF_TRI: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 40,
        y: 120,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '10.0.12.1', prefix: 30, adminUp: true },
          { id: 'g0/2', ipv4: '10.0.13.1', prefix: 30, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'R2',
        kind: 'router',
        x: 165,
        y: 30,
        ports: [
          { id: 'g0/0', ipv4: '10.0.12.2', prefix: 30, adminUp: true },
          { id: 'g0/1', ipv4: '10.0.23.1', prefix: 30, adminUp: true },
        ],
        gateway: null,
        routes: [],
        ospf: { enabled: true, area: 0, routerId: '2.2.2.2' },
      },
      {
        id: 'R3',
        kind: 'router',
        x: 290,
        y: 120,
        ports: [
          { id: 'g0/0', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '10.0.23.2', prefix: 30, adminUp: true },
          { id: 'g0/2', ipv4: '10.0.13.2', prefix: 30, adminUp: true },
        ],
        gateway: null,
        routes: [],
        ospf: { enabled: true, area: 0, routerId: '3.3.3.3' },
      },
      {
        id: 'H2',
        kind: 'host',
        x: 310,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.20.20', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-R1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-R2:g0/0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'R2', port: 'g0/0' } },
      { id: 'R2:g0/1-R3:g0/1', a: { device: 'R2', port: 'g0/1' }, b: { device: 'R3', port: 'g0/1' } },
      { id: 'R1:g0/2-R3:g0/2', a: { device: 'R1', port: 'g0/2' }, b: { device: 'R3', port: 'g0/2' } },
      { id: 'R3:g0/0-H2:eth0', a: { device: 'R3', port: 'g0/0' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
  FW_ACL: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 120,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'FW1',
        kind: 'firewall',
        x: 165,
        y: 120,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 300,
        y: 120,
        ports: [{ id: 'eth0', ipv4: '192.168.20.50', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
        httpServer: { enabled: true, port: 80, body: '<h1>Firewall Protected Server</h1>' },
      },
    ],
    links: [
      { id: 'H1:eth0-FW1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'FW1', port: 'g0/0' } },
      { id: 'FW1:g0/1-SRV1:eth0', a: { device: 'FW1', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  NAT_EDGE: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 165,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 120,
        y: 95,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '203.0.113.1', prefix: 30, adminUp: true },
        ],
        gateway: '203.0.113.2',
        routes: [],
      },
      {
        id: 'ISP',
        kind: 'router',
        x: 225,
        y: 95,
        ports: [
          { id: 'g0/0', ipv4: '203.0.113.2', prefix: 30, adminUp: true },
          { id: 'g0/1', ipv4: '198.51.100.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 320,
        y: 165,
        ports: [{ id: 'eth0', ipv4: '198.51.100.50', prefix: 24, adminUp: true }],
        gateway: '198.51.100.1',
        routes: [],
        httpServer: { enabled: true, port: 80, body: '<h1>Public Web via NAT/PAT</h1>' },
      },
    ],
    links: [
      { id: 'H1:eth0-R1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-ISP:g0/0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'ISP', port: 'g0/0' } },
      { id: 'ISP:g0/1-SRV1:eth0', a: { device: 'ISP', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  IPV6_DUAL: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 120,
        ports: [
          {
            id: 'eth0',
            ipv4: '192.168.10.10',
            prefix: 24,
            ipv6: '2001:db8:1::10',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: '192.168.10.1',
        ipv6Gateway: '2001:db8:1::1',
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 165,
        y: 120,
        ports: [
          {
            id: 'g0/0',
            ipv4: '192.168.10.1',
            prefix: 24,
            ipv6: '2001:db8:1::1',
            ipv6Prefix: 64,
            adminUp: true,
          },
          {
            id: 'g0/1',
            ipv4: '192.168.20.1',
            prefix: 24,
            ipv6: '2001:db8:2::1',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: null,
        routes: [],
        ipv6UnicastRouting: false,
      },
      {
        id: 'H2',
        kind: 'host',
        x: 300,
        y: 120,
        ports: [
          {
            id: 'eth0',
            ipv4: '192.168.20.20',
            prefix: 24,
            ipv6: '2001:db8:2::20',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: '192.168.20.1',
        ipv6Gateway: '2001:db8:2::1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-R1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-H2:eth0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
  PORT_SEC: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 30,
        y: 90,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 30,
        y: 200,
        ports: [{ id: 'eth0', ipv4: '192.168.10.20', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 170,
        y: 145,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 310,
        y: 145,
        ports: [{ id: 'eth0', ipv4: '192.168.10.50', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
        httpServer: { enabled: true, port: 80, body: '<h1>Secure LAN Server</h1>' },
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'H2:eth0-S1:p2', a: { device: 'H2', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
      { id: 'S1:p3-SRV1:eth0', a: { device: 'S1', port: 'p3' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  TS_OSPF_ACL: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 145,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 115,
        y: 95,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '10.0.1.1', prefix: 30, adminUp: true },
        ],
        gateway: null,
        routes: [],
        ospf: { enabled: false, routerId: '1.1.1.1' },
      },
      {
        id: 'FW1',
        kind: 'firewall',
        x: 210,
        y: 95,
        ports: [
          { id: 'g0/0', ipv4: '10.0.1.2', prefix: 30, adminUp: true },
          { id: 'g0/1', ipv4: '10.0.2.1', prefix: 30, adminUp: true },
        ],
        gateway: null,
        routes: [],
        ospf: { enabled: true, routerId: '2.2.2.2' },
      },
      {
        id: 'R2',
        kind: 'router',
        x: 305,
        y: 95,
        ports: [
          { id: 'g0/0', ipv4: '10.0.2.2', prefix: 30, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
        ospf: { enabled: true, routerId: '3.3.3.3' },
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 355,
        y: 195,
        ports: [{ id: 'eth0', ipv4: '192.168.20.50', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
        httpServer: { enabled: true, port: 80, body: '<h1>Enterprise App OK</h1>' },
      },
    ],
    links: [
      { id: 'H1:eth0-R1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-FW1:g0/0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'FW1', port: 'g0/0' } },
      { id: 'FW1:g0/1-R2:g0/0', a: { device: 'FW1', port: 'g0/1' }, b: { device: 'R2', port: 'g0/0' } },
      { id: 'R2:g0/1-SRV1:eth0', a: { device: 'R2', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  TS_EDGE: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 165,
        ports: [
          {
            id: 'eth0',
            ipv4: '192.168.10.10',
            prefix: 24,
            ipv6: '2001:db8:1::10',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: '192.168.10.1',
        ipv6Gateway: '2001:db8:1::1',
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 120,
        y: 95,
        ports: [
          {
            id: 'g0/0',
            ipv4: '192.168.10.1',
            prefix: 24,
            ipv6: '2001:db8:1::1',
            ipv6Prefix: 64,
            adminUp: true,
          },
          {
            id: 'g0/1',
            ipv4: '203.0.113.1',
            prefix: 30,
            ipv6: '2001:db8:ffff::1',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: '203.0.113.2',
        ipv6Gateway: '2001:db8:ffff::2',
        ipv6UnicastRouting: false,
        routes: [],
      },
      {
        id: 'ISP',
        kind: 'router',
        x: 225,
        y: 95,
        ports: [
          {
            id: 'g0/0',
            ipv4: '203.0.113.2',
            prefix: 30,
            ipv6: '2001:db8:ffff::2',
            ipv6Prefix: 64,
            adminUp: true,
          },
          {
            id: 'g0/1',
            ipv4: '198.51.100.1',
            prefix: 24,
            ipv6: '2001:db8:2::1',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: null,
        ipv6UnicastRouting: true,
        ipv6Routes: [{ network: '2001:db8:1::', prefix: 64, via: '2001:db8:ffff::1' }],
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 320,
        y: 165,
        ports: [
          {
            id: 'eth0',
            ipv4: '198.51.100.50',
            prefix: 24,
            ipv6: '2001:db8:2::50',
            ipv6Prefix: 64,
            adminUp: true,
          },
        ],
        gateway: '198.51.100.1',
        ipv6Gateway: '2001:db8:2::1',
        routes: [],
        httpServer: { enabled: true, port: 80, body: '<h1>Dual-Stack Edge OK</h1>' },
      },
    ],
    links: [
      { id: 'H1:eth0-R1:g0/0', a: { device: 'H1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-ISP:g0/0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'ISP', port: 'g0/0' } },
      { id: 'ISP:g0/1-SRV1:eth0', a: { device: 'ISP', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  DIRECT_PAIR: {
    devices: [
      {
        id: 'PC1',
        kind: 'host',
        x: 60,
        y: 120,
        ports: [{ id: 'eth0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'PC2',
        kind: 'host',
        x: 280,
        y: 120,
        ports: [{ id: 'eth0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
      },
    ],
    links: [],
  },
  OSI_PATH: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 140,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 130,
        y: 140,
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
        x: 240,
        y: 140,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'H2',
        kind: 'host',
        x: 350,
        y: 140,
        ports: [{ id: 'eth0', ipv4: '192.168.20.20', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-S1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'S1:p2-R1:g0/0', a: { device: 'S1', port: 'p2' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-H2:eth0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
  SUBNET_LAB: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 20,
        y: 190,
        ports: [{ id: 'eth0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 100,
        y: 100,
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
        x: 200,
        y: 60,
        ports: [
          { id: 'g0/0', ipv4: '192.168.50.1', prefix: 26, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.50.65', prefix: 26, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'S2',
        kind: 'switch',
        x: 300,
        y: 100,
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
        x: 380,
        y: 190,
        ports: [{ id: 'eth0', ipv4: null, prefix: null, adminUp: true }],
        gateway: null,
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
  CLI_INTRO: {
    devices: [
      {
        id: 'PC1',
        kind: 'host',
        x: 40,
        y: 140,
        ports: [{ id: 'eth0', ipv4: '10.1.1.10', prefix: 24, adminUp: true }],
        gateway: '10.1.1.1',
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 185,
        y: 140,
        ports: [
          { id: 'g0/0', ipv4: '10.1.1.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '10.1.2.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 330,
        y: 140,
        ports: [{ id: 'eth0', ipv4: '10.1.2.50', prefix: 24, adminUp: true }],
        gateway: '10.1.2.1',
        routes: [],
        httpServer: { enabled: true, port: 80, body: 'CLI Lab Web Server OK' },
      },
    ],
    links: [
      { id: 'PC1:eth0-R1:g0/0', a: { device: 'PC1', port: 'eth0' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-SRV1:eth0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  SOHO_HYBRID: {
    devices: [
      {
        id: 'LAPTOP1',
        kind: 'host',
        x: 20,
        y: 230,
        ports: [{ id: 'wlan0', ipv4: '192.168.10.20', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        nameserver: '192.168.20.50',
        wifiClient: { ssid: 'OFFICE-WiFi', passphrase: 'office2026' },
        routes: [],
      },
      {
        id: 'AP1',
        kind: 'ap',
        x: 20,
        y: 110,
        ports: [
          { id: 'eth0', ipv4: null, prefix: null, adminUp: true },
          { id: 'wlan1', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
        wifiAp: {
          ssid: 'OFFICE-WiFi',
          security: 'wpa2',
          passphrase: 'office2026',
          channel: 6,
          enabled: true,
        },
      },
      {
        id: 'PC1',
        kind: 'host',
        x: 150,
        y: 230,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: null,
        nameserver: '192.168.20.50',
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 150,
        y: 110,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
          { id: 'p3', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'R1',
        kind: 'router',
        x: 270,
        y: 110,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '192.168.20.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'SRV1',
        kind: 'server',
        x: 380,
        y: 110,
        ports: [{ id: 'eth0', ipv4: '192.168.20.50', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
        dnsServer: { enabled: true, records: [['intranet.office.test', '192.168.20.50']] },
        httpServer: { enabled: true, port: 80, body: 'KONEK Small Office Intranet OK' },
      },
    ],
    links: [
      { id: 'LAPTOP1:wlan0-AP1:wlan1', a: { device: 'LAPTOP1', port: 'wlan0' }, b: { device: 'AP1', port: 'wlan1' } },
      { id: 'AP1:eth0-S1:p1', a: { device: 'AP1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'PC1:eth0-S1:p2', a: { device: 'PC1', port: 'eth0' }, b: { device: 'S1', port: 'p2' } },
      { id: 'S1:p3-R1:g0/0', a: { device: 'S1', port: 'p3' }, b: { device: 'R1', port: 'g0/0' } },
      { id: 'R1:g0/1-SRV1:eth0', a: { device: 'R1', port: 'g0/1' }, b: { device: 'SRV1', port: 'eth0' } },
    ],
  },
  BRANCH_CAP: {
    devices: [
      {
        id: 'PC1',
        kind: 'host',
        x: 20,
        y: 150,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'S1',
        kind: 'switch',
        x: 115,
        y: 150,
        ports: [
          { id: 'p1', ipv4: null, prefix: null, adminUp: true },
          { id: 'p2', ipv4: null, prefix: null, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'FW1',
        kind: 'firewall',
        x: 210,
        y: 150,
        ports: [
          { id: 'g0/0', ipv4: '192.168.10.1', prefix: 24, adminUp: true },
          { id: 'g0/1', ipv4: '198.51.100.2', prefix: 30, adminUp: true },
        ],
        gateway: '198.51.100.1',
        routes: [],
      },
      {
        id: 'ISP',
        kind: 'router',
        x: 305,
        y: 150,
        ports: [
          { id: 'g0/0', ipv4: '198.51.100.1', prefix: 30, adminUp: true },
          { id: 'g0/1', ipv4: '203.0.113.1', prefix: 24, adminUp: true },
        ],
        gateway: null,
        routes: [],
      },
      {
        id: 'WEB1',
        kind: 'server',
        x: 400,
        y: 150,
        ports: [{ id: 'eth0', ipv4: '203.0.113.80', prefix: 24, adminUp: true }],
        gateway: '203.0.113.1',
        routes: [],
        httpServer: { enabled: true, port: 80, body: 'Branch WAN Web OK' },
      },
    ],
    links: [
      { id: 'PC1:eth0-S1:p1', a: { device: 'PC1', port: 'eth0' }, b: { device: 'S1', port: 'p1' } },
      { id: 'S1:p2-FW1:g0/0', a: { device: 'S1', port: 'p2' }, b: { device: 'FW1', port: 'g0/0' } },
      { id: 'FW1:g0/1-ISP:g0/0', a: { device: 'FW1', port: 'g0/1' }, b: { device: 'ISP', port: 'g0/0' } },
      { id: 'ISP:g0/1-WEB1:eth0', a: { device: 'ISP', port: 'g0/1' }, b: { device: 'WEB1', port: 'eth0' } },
    ],
  },
  L3_SVI: {
    devices: [
      {
        id: 'H1',
        kind: 'host',
        x: 40,
        y: 120,
        ports: [{ id: 'eth0', ipv4: '192.168.10.10', prefix: 24, adminUp: true }],
        gateway: '192.168.10.1',
        routes: [],
      },
      {
        id: 'L3SW1',
        kind: 'l3switch',
        x: 185,
        y: 120,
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
        x: 330,
        y: 120,
        ports: [{ id: 'eth0', ipv4: '192.168.20.20', prefix: 24, adminUp: true }],
        gateway: '192.168.20.1',
        routes: [],
      },
    ],
    links: [
      { id: 'H1:eth0-L3SW1:p1', a: { device: 'H1', port: 'eth0' }, b: { device: 'L3SW1', port: 'p1' } },
      { id: 'L3SW1:p2-H2:eth0', a: { device: 'L3SW1', port: 'p2' }, b: { device: 'H2', port: 'eth0' } },
    ],
  },
};

export const BEGINNER_LABS: LabDefinition[] = [
  {
    id: 'B01',
    mode: 'learning',
    base: 'DIRECT_PAIR',
    title: 'Your Very First Cable & Ping',
    objectives: [
      'Connect PC1:eth0 directly to PC2:eth0 using Connect mode.',
      'Configure PC1 eth0 as 192.168.1.1/24 and PC2 eth0 as 192.168.1.2/24.',
      'Use ✉ Send (PC1 → PC2) and watch the moving envelope deliver!',
    ],
    hints: [
      'Tap Connect -> PC1 -> PC2 -> confirm eth0 ↔ eth0.',
      'Open Configure on each PC and apply 192.168.1.1/24 and 192.168.1.2/24.',
    ],
    checks: [
      {
        check: 'linkPresent',
        link: {
          id: 'PC1:eth0-PC2:eth0',
          a: { device: 'PC1', port: 'eth0' },
          b: { device: 'PC2', port: 'eth0' },
        },
      },
      { check: 'interfaceIPv4', device: 'PC1', port: 'eth0', address: '192.168.1.1', prefix: 24 },
      { check: 'interfaceIPv4', device: 'PC2', port: 'eth0', address: '192.168.1.2', prefix: 24 },
      { check: 'ping', source: 'PC1', destination: 'PC2', success: true },
    ],
    explanation: 'The two computers are on the same subnet and connected by Ethernet. ARP finds the other computer’s MAC address. Then the ICMP echo request and reply travel inside Ethernet frames.',
  },
  {
    id: 'B02',
    mode: 'learning',
    base: 'OSI_PATH',
    title: 'How a Packet Travels Across Layers',
    objectives: [
      'H1 already has 192.168.10.10/24, and R1 separates LAN 10 from LAN 20, but H1 has no Default Gateway.',
      'Configure H1 default gateway = 192.168.10.1.',
      'Use ✉ Send (H1 → H2) to watch the envelope hop H1 → S1 → R1 → H2 and trace the hops.',
    ],
    hints: [
      'Notice S1 is Layer-2 only (no IP address) and forwards frames transparently toward R1.',
      'Set H1 default gateway to R1 g0/0 (192.168.10.1) in Configure or PC CLI (`route add default gw 192.168.10.1`).',
    ],
    checks: [
      { check: 'gateway', device: 'H1', address: '192.168.10.1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      {
        check: 'tracerouteHops',
        source: 'H1',
        destination: 'H2',
        expectedHops: ['192.168.10.1', '192.168.20.20'],
      },
    ],
    explanation: 'Switches forward frames inside one LAN using MAC addresses; routers strip and rewrite L2 frames while forwarding IP packets between subnets.',
  },
  {
    id: 'B03',
    mode: 'learning',
    base: 'SUBNET_LAB',
    title: 'IPv4 Subnetting & /26 Prefix Practice',
    objectives: [
      'R1 has two /26 subnets: g0/0 = 192.168.50.1/26 (.0–.63) and g0/1 = 192.168.50.65/26 (.64–.127).',
      'Assign H1 eth0 = 192.168.50.10/26 with gateway 192.168.50.1.',
      'Assign H2 eth0 = 192.168.50.70/26 with gateway 192.168.50.65 and verify ping.',
    ],
    hints: [
      'A /26 mask is 255.255.255.192 (block size 64: .0, .64, .128, .192).',
      'Make sure prefix is 26 on both H1 and H2, not 24 — otherwise /24 overlaps both subnets!',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'H1', port: 'eth0', address: '192.168.50.10', prefix: 26 },
      { check: 'gateway', device: 'H1', address: '192.168.50.1' },
      { check: 'interfaceIPv4', device: 'H2', port: 'eth0', address: '192.168.50.70', prefix: 26 },
      { check: 'gateway', device: 'H2', address: '192.168.50.65' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
    ],
    explanation: 'Borrowing 2 host bits from /24 creates four /26 subnets (62 usable hosts each) cleanly separated by a router.',
  },
  {
    id: 'B04',
    mode: 'learning',
    base: 'CLI_INTRO',
    title: 'Cisco IOS CLI Modes: User, Privileged & Config',
    objectives: [
      'Open Terminal on R1 and walk through `enable` -> `configure terminal` -> `interface g0/1`.',
      'Assign `ip address 10.1.2.1 255.255.255.0` and run `no shutdown` on R1 g0/1.',
      'Verify with `show ip interface brief` and test `✉ Send` from PC1 to SRV1.',
    ],
    hints: [
      'Prompt `R1>` is User mode; `R1#` is Privileged; `R1(config)#` is Global Config; `R1(config-if)#` is Interface Config.',
      'Type `?` at any prompt or tap the quick keys above the terminal to inspect valid commands.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'R1', port: 'g0/1', address: '10.1.2.1', prefix: 24 },
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'ping', source: 'PC1', destination: 'SRV1', success: true },
    ],
    explanation: 'The CLI prompt shows your current command mode. Interface configuration gives you settings for one port, and `show ip interface brief` lets you verify the result.',
  },
];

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

export const M3_LABS: LabDefinition[] = [
  {
    id: 'L06',
    mode: 'learning',
    base: 'VLAN_ISO',
    title: 'Access VLANs & broadcast isolation',
    objectives: [
      'Assign S1 p1 and p2 to access VLAN 10.',
      'Assign S1 p3 to access VLAN 20.',
      'Verify H1 can ping H2 (same VLAN), while H1 cannot ping H3 (isolated VLAN) even in the same IPv4 subnet.',
    ],
    hints: [
      'Use Switch CLI (`vlan 10`, `interface p1`, `switchport access vlan 10`) or the Configure tab.',
      'All three hosts share 192.168.10.0/24; Layer 2 VLAN boundaries isolate broadcast/ARP frames.',
    ],
    checks: [
      { check: 'switchPortVlan', device: 'S1', port: 'p1', mode: 'access', accessVlan: 10 },
      { check: 'switchPortVlan', device: 'S1', port: 'p2', mode: 'access', accessVlan: 10 },
      { check: 'switchPortVlan', device: 'S1', port: 'p3', mode: 'access', accessVlan: 20 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'vlanIsolation', source: 'H1', target: 'H3', switchDevice: 'S1', targetPort: 'p3', sharedVlan: 10, expectedTargetVlan: 20 },
    ],
    explanation: 'A switch separates MAC learning and flooding by VLAN, isolating VLAN 20 from VLAN 10 at Layer 2.',
  },
  {
    id: 'L07',
    mode: 'learning',
    base: 'ROAS',
    title: '802.1Q trunk & Router-on-a-Stick',
    objectives: [
      'Configure S1 p3 as an 802.1Q trunk allowing VLANs 10 and 20 (p1=VLAN 10, p2=VLAN 20).',
      'Create R1 subinterfaces g0/0.10 (dot1q 10, 192.168.10.1/24) and g0/0.20 (dot1q 20, 192.168.20.1/24).',
      'Verify bidirectional ping between H1 and H2.',
    ],
    hints: [
      'Keep R1 physical g0/0 UP with no IPv4 address.',
      'In R1 config mode: `interface g0/0.10`, `encapsulation dot1q 10`, `ip address 192.168.10.1 255.255.255.0`.',
    ],
    checks: [
      { check: 'switchPortVlan', device: 'S1', port: 'p1', mode: 'access', accessVlan: 10 },
      { check: 'switchPortVlan', device: 'S1', port: 'p2', mode: 'access', accessVlan: 20 },
      { check: 'switchPortVlan', device: 'S1', port: 'p3', mode: 'trunk', allowedVlan: 10 },
      { check: 'switchPortVlan', device: 'S1', port: 'p3', mode: 'trunk', allowedVlan: 20 },
      { check: 'subinterface', device: 'R1', port: 'g0/0.10', vlanId: 10, address: '192.168.10.1', prefix: 24 },
      { check: 'subinterface', device: 'R1', port: 'g0/0.20', vlanId: 20, address: '192.168.20.1', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'The 802.1Q trunk carries tagged VLAN 10 and 20 frames to R1, which routes between subinterfaces at Layer 3.',
  },
  {
    id: 'L08',
    mode: 'troubleshooting',
    base: 'C',
    title: 'Trace and repair a routed path',
    objectives: [
      'Run `tracert 192.168.20.20` on H1 and notice replies stall because R2 cannot reach 192.168.10.0/24.',
      'Restore R2 static route to 192.168.10.0/24 via 10.0.0.1.',
      'Verify full 3-hop traceroute (R1 -> R2 -> H2) and bidirectional ping.',
    ],
    hints: [
      'Compare `show ip route` on R1 and R2.',
      'Hop 1 (192.168.10.1) replies with Time Exceeded only if R1 knows how to return ICMP to 192.168.10.10; Hop 2 needs R2 to have a route back.',
    ],
    checks: [
      { check: 'routePresent', device: 'R2', network: '192.168.10.0', prefix: 24, via: '10.0.0.1' },
      { check: 'tracerouteHops', source: 'H1', destination: 'H2', expectedHops: ['192.168.10.1', '10.0.0.2', '192.168.20.20'] },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'Traceroute shows the hops that sent back replies. In this lab R2 lacked a return route. Elsewhere a timeout can also come from filtering, rate limiting or packet loss.',
  },
  {
    id: 'L09',
    mode: 'learning',
    base: 'STP_RING',
    title: 'Spanning Tree root election & loop protection',
    objectives: [
      'Inspect STP state across S1, S2, and S3 (`show spanning-tree`). S3 is currently Root Bridge (priority 16384).',
      'Lower S1 bridge priority to 4096 so S1 becomes the Root Bridge.',
      'Confirm at least one redundant ring port transitions to BLK (Alternate) and verify H1 ↔ H2 ping succeeds.',
    ],
    hints: [
      'Lower priority number wins Root Bridge election (`spanning-tree priority 4096`).',
      'On the Configure tab for S1, select Priority 4096 under Spanning Tree (STP).',
    ],
    checks: [
      { check: 'stpRoot', device: 'S1' },
      { check: 'stpConverged', blockedMin: 1 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'STP elects the root bridge by bridge ID. Each non-root switch selects a root port toward it, and redundant paths can stay blocked to prevent Layer 2 loops.',
  },
  {
    id: 'L10',
    mode: 'learning',
    base: 'SVC_DHCP',
    title: 'Dynamic addressing with virtual DHCP',
    objectives: [
      'Select SRV1 in Configure and enable its DHCP Server (pool 192.168.10.50–192.168.10.60).',
      'On H1 and H2, use the DHCP control in Configure or run `ipconfig /renew` in Terminal.',
      'Verify H1 can ping H2 using their dynamically leased addresses.',
    ],
    hints: [
      'Both PCs start unassigned and broadcast DHCPDISCOVER until SRV1 DHCP is enabled.',
      'Check SRV1 Leases or run `ipconfig` on H1/H2 before testing `ping`.',
    ],
    checks: [
      { check: 'dhcpEnabled', device: 'SRV1' },
      { check: 'ipInRange', device: 'H1', port: 'eth0', start: '192.168.10.50', end: '192.168.10.60', prefix: 24, leaseFrom: 'SRV1' },
      { check: 'ipInRange', device: 'H2', port: 'eth0', start: '192.168.10.50', end: '192.168.10.60', prefix: 24, leaseFrom: 'SRV1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
    ],
    explanation: 'Each client discovered a DHCP server, accepted an offer with a Request, and received a DHCPACK from the server. Check the lease records on SRV1 to see the assigned addresses.',
  },
  {
    id: 'L11',
    mode: 'learning',
    base: 'SVC_WEB',
    title: 'DNS name resolution & basic HTTP checks',
    objectives: [
      'On SRV1 (192.168.10.50), add DNS A record `web.konek.test` → `192.168.10.50` and enable the HTTP server on port 80.',
      'Set H1 DNS Server to 192.168.10.50 in Configure.',
      'Run `nslookup web.konek.test` and `curl http://web.konek.test/` on H1. Expect 200 OK for `/` and 404 for `/missing`. If resuming an older lab, the existing `.local` record also works.',
    ],
    hints: [
      'KONEK looks up the A record using UDP port 53. The client then opens a TCP connection on port 80 before sending HTTP.',
      'Unknown URL paths (such as `/missing`) intentionally return 404 Not Found.',
    ],
    checks: [
      { check: 'dnsResolve', source: 'H1', hostname: 'web.konek.test', expectedIp: '192.168.10.50', fallbackHostname: 'web.konek.local' },
      { check: 'httpGetCheck', source: 'H1', url: 'http://web.konek.test/', expectedStatus: 200, fallbackHostname: 'web.konek.local' },
      { check: 'httpGetCheck', source: 'H1', url: 'http://web.konek.test/missing', expectedStatus: 404, fallbackHostname: 'web.konek.local' },
    ],
    explanation: 'Client applications resolve human names via DNS first, then open a TCP handshake to exchange HTTP requests.',
  },
];

export const M4_LABS: LabDefinition[] = [
  {
    id: 'L12',
    mode: 'learning',
    base: 'WIFI_LAN',
    title: 'Wireless AP association & Wi-Fi DHCP',
    objectives: [
      'Inspect AP1 Wi-Fi settings (SSID: KONEK-Lab, WPA2 passphrase: konek2026) and configure H1 wlan0 to associate.',
      'Use Configure or run `ipconfig /renew` on H1 so wlan0 leases an IP from wired SRV1.',
      'Verify bidirectional ping between wireless host H1 and wired host H2 (192.168.30.20).',
    ],
    hints: [
      'In H1 Terminal: `wifi connect KONEK-Lab konek2026`, then `ipconfig /renew` (or configure H1 Wi-Fi in Configure).',
      'Watch the canvas link turn from dotted red to dotted cyan (`Wi-Fi · KONEK-Lab`) once associated.',
    ],
    checks: [
      { check: 'wifiAssociated', client: 'H1', ap: 'AP1', ssid: 'KONEK-Lab', security: 'wpa2' },
      { check: 'ipInRange', device: 'H1', port: 'wlan0', start: '192.168.30.50', end: '192.168.30.60', prefix: 24, leaseFrom: 'SRV1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'An Access Point bridges associated 802.11 wireless clients directly into the wired Ethernet LAN broadcast domain.',
  },
  {
    id: 'L13',
    mode: 'learning',
    base: 'C',
    title: 'Dynamic routing with RIPv2',
    objectives: [
      'Enable RIPv2 on R1 and R2 (`router rip` in config mode or toggle Enable RIPv2 in Configure).',
      'Inspect `show ip route` on R1 and R2 to verify learned `[R]` routes.',
      'Verify bidirectional ping between H1 (192.168.10.10) and H2 (192.168.20.20).',
    ],
    hints: [
      'On each router, run `enable` → `conf t` → `router rip` → `version 2` → `end`.',
      'Or use the Dynamic Routing card inside Configure on both routers.',
    ],
    checks: [
      { check: 'dynamicRoute', device: 'R1', protocol: 'rip', network: '192.168.20.0', prefix: 24 },
      { check: 'dynamicRoute', device: 'R2', protocol: 'rip', network: '192.168.10.0', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'RIPv2 automatically exchanges directly connected and learned routes every periodic update so routers converge without static entries.',
  },
  {
    id: 'L14',
    mode: 'learning',
    base: 'OSPF_TRI',
    title: 'Single-area OSPF & automatic failover',
    objectives: [
      'R2 and R3 already run OSPF Area 0. Enable OSPF on R1 (`router ospf 1` or Configure -> Enable OSPF).',
      'Confirm R1 forms 2 FULL OSPF neighbors (`show ip ospf neighbor`) and learns 192.168.20.0/24 via lowest cost.',
      'Ping both ways between H1 and H2. Try disabling the transit port R1 is currently using to reach H2, wait for the route to change and retry the ping. Restore the port before Check lab.',
    ],
    hints: [
      'On R1, run `enable` → `conf t` → `router ospf 1` → `end`, then inspect `show ip ospf neighbor` and `show ip route`.',
      'Check lab tests the active path and an alternate path on a separate copy. If the shortest path uses R1:g0/2, the alternate path should go via R2.',
    ],
    checks: [
      { check: 'ospfNeighbors', device: 'R1', minCount: 2 },
      { check: 'ospfFailover', router: 'R1', source: 'H1', destination: 'H2' },
      { check: 'dynamicRoute', device: 'R1', protocol: 'ospf', network: '192.168.20.0', prefix: 24 },
      { check: 'dynamicRoute', device: 'R3', protocol: 'ospf', network: '192.168.10.0', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'OSPF builds a complete link-state topology map per area and runs Dijkstra SPF to choose shortest paths and reconverge on failures.',
  },
  {
    id: 'L15',
    mode: 'learning',
    base: 'FW_ACL',
    title: 'Firewall ACL filtering (block ICMP, allow HTTP)',
    objectives: [
      'Configure FW1 forward ACL to drop ICMP traffic (`access-list deny icmp any any`).',
      'Verify H1 ping to SRV1 (192.168.20.50) is blocked and inspect the `acl-deny` event in Packets.',
      'Verify HTTP (`curl http://192.168.20.50/`) from H1 still returns 200 OK.',
    ],
    hints: [
      'In FW1 Terminal: `enable` -> `conf t` -> `access-list deny icmp any any`.',
      'Or add a Drop + ICMP rule under Firewall / ACL Rules in Configure.',
    ],
    checks: [
      { check: 'aclRulePresent', device: 'FW1', verdict: 'drop', proto: 'icmp' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: false },
      { check: 'httpGetCheck', source: 'H1', url: 'http://192.168.20.50/', expectedStatus: 200 },
    ],
    explanation: 'Stateful forward rules filter matching protocols like ICMP without interrupting allowed services such as TCP port 80.',
  },
  {
    id: 'L16',
    mode: 'learning',
    base: 'NAT_EDGE',
    title: 'Overload NAT/PAT for private-to-public access',
    objectives: [
      'ISP has no route back to H1 private subnet 192.168.10.0/24, so pings initially time out.',
      'Configure Overload NAT (PAT) on R1 WAN interface g0/1 (`ip nat inside source overload g0/1 192.168.10.0/24`).',
      'Verify H1 can now ping SRV1 (198.51.100.50) and fetch `curl http://198.51.100.50/` (200 OK).',
    ],
    hints: [
      'In R1 Terminal: `enable` -> `conf t` -> `ip nat inside source overload g0/1 192.168.10.0/24`.',
      'Or open R1 Configure -> NAT / PAT Overload, select g0/1, and tap Enable NAT.',
    ],
    checks: [
      { check: 'natEnabled', device: 'R1', outIface: 'g0/1', source: 'H1', url: 'http://198.51.100.50/', expectedTranslatedIp: '203.0.113.1' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'H1', url: 'http://198.51.100.50/', expectedStatus: 200 },
    ],
    explanation: 'Overload NAT/PAT translates private inside source addresses onto the router public WAN interface IP so upstream routers return replies.',
  },
  {
    id: 'L17',
    mode: 'learning',
    base: 'IPV6_DUAL',
    title: 'Dual-stack IPv6, NDP & ICMPv6 routing',
    objectives: [
      'Enable IPv6 unicast routing on R1 (`ipv6 unicast-routing` or Configure -> Enable IPv6 Routing).',
      'Assign H2 eth0 IPv6 address `2001:db8:2::20/64` and IPv6 default gateway `2001:db8:2::1`. These example addresses use the documentation prefix.',
      'Verify bidirectional IPv6 ping (`ping 2001:db8:2::20`) and inspect NDP Neighbor Solicitation / Advertisement traces.',
    ],
    hints: [
      'In R1 CLI: `enable` -> `conf t` -> `ipv6 unicast-routing`.',
      'Select H2 Configure -> eth0 IPv6 `2001:db8:2::20/64` -> Apply IPv6, and set IPv6 Default Gateway to `2001:db8:2::1`.',
    ],
    checks: [
      { check: 'ipv6RoutingEnabled', device: 'R1' },
      { check: 'ping6', source: 'H1', destination: 'H2', success: true },
      { check: 'ping6', source: 'H2', destination: 'H1', success: true },
      { check: 'ndpExchange', source: 'H1', destination: 'H2' },
    ],
    explanation: 'IPv6 replaces ARP with ICMPv6 Neighbor Discovery (NS/NA) and requires explicit ipv6 unicast-routing on routers to forward between prefixes.',
  },
];

export const M6_LABS: LabDefinition[] = [
  {
    id: 'L18',
    mode: 'learning',
    base: 'PORT_SEC',
    title: 'Switch Port Security (MAC lock & violation modes)',
    objectives: [
      'Enable Port Security on S1 port p1 with a maximum of 1 learned MAC address.',
      'Choose Restrict or Shutdown violation handling and verify `show port-security`.',
      'Verify H1 (192.168.10.10) can ping SRV1 (192.168.10.50). Check lab tries a second source MAC on a copy to verify the chosen violation mode.',
    ],
    hints: [
      'In S1 Terminal: `enable` -> `conf t` -> `interface p1` -> `switchport port-security` -> `switchport port-security maximum 1` -> `switchport port-security violation restrict`.',
      'Or enable Port Security inside S1 Configure -> Interfaces -> p1.',
    ],
    checks: [
      { check: 'portSecurity', device: 'S1', port: 'p1', maxMacs: 1, requireViolation: true, authorized: 'H1' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'ping', source: 'SRV1', destination: 'H1', success: true },
    ],
    explanation: 'Switch Port Security restricts how many source MAC addresses may enter an access port, dropping or err-disabling rogue devices.',
  },
  {
    id: 'L19',
    mode: 'troubleshooting',
    base: 'TS_OSPF_ACL',
    title: 'Troubleshoot OSPF + Firewall TCP port 80 outage',
    objectives: [
      'Investigate why H1 cannot ping SRV1 (192.168.20.50) or open HTTP web traffic.',
      'Enable OSPF Area 0 on R1 (`router ospf 1`) so it learns remote routes from FW1 and R2.',
      'Remove the blocking TCP/80 deny rule on FW1, then verify a ping reply and `curl http://192.168.20.50/` (`200 OK`) separately.',
    ],
    hints: [
      'Run `show ip route` on R1 first — OSPF is not enabled on R1 yet.',
      'After OSPF converges and ping works, inspect `show access-lists` on FW1 and remove the `deny tcp ... eq 80` rule.',
    ],
    checks: [
      { check: 'dynamicRoute', device: 'R1', protocol: 'ospf', network: '192.168.20.0', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'H1', url: 'http://192.168.20.50/', expectedStatus: 200 },
    ],
    explanation: 'Multi-layer outages often span routing and filtering: OSPF establishes L3 paths before firewall ACL rules govern application ports.',
  },
  {
    id: 'L20',
    mode: 'troubleshooting',
    base: 'TS_EDGE',
    title: 'Troubleshoot Dual-Stack Edge NAT & IPv6 Forwarding',
    objectives: [
      'Both IPv4 (198.51.100.50) and IPv6 (2001:db8:2::50) requests from H1 to SRV1 currently fail.',
      'Enable Overload NAT/PAT on R1 WAN port g0/1 (`ip nat inside source overload g0/1 192.168.10.0/24`).',
      'Enable `ipv6 unicast-routing` on R1 and verify IPv4 ping, HTTP 200 OK, and IPv6 ping all succeed.',
    ],
    hints: [
      'ISP knows the IPv6 route back to 2001:db8:1::/64, so R1 only needs `ipv6 unicast-routing`.',
      'For IPv4, ISP has no route to private 192.168.10.0/24 — configure Overload NAT on R1 g0/1.',
    ],
    checks: [
      { check: 'natEnabled', device: 'R1', outIface: 'g0/1', source: 'H1', url: 'http://198.51.100.50/', expectedTranslatedIp: '203.0.113.1' },
      { check: 'ipv6RoutingEnabled', device: 'R1' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'H1', url: 'http://198.51.100.50/', expectedStatus: 200 },
      { check: 'ping6', source: 'H1', destination: 'SRV1', success: true },
    ],
    explanation: 'Dual-stack edge routers simultaneously translate private IPv4 traffic via PAT while forwarding global IPv6 prefixes natively.',
  },
];

export const CAPSTONE_LABS: LabDefinition[] = [
  {
    id: 'L21',
    mode: 'learning',
    base: 'SOHO_HYBRID',
    title: 'Small Office Hybrid LAN (Wired + Wi-Fi + Web)',
    objectives: [
      'Associate LAPTOP1 (`wlan0`) to AP1 (`OFFICE-WiFi`, WPA2 passphrase `office2026`).',
      'Bring up R1 uplink interface `g0/1` (`no shutdown`) so LAN 10 reaches Server LAN 20.',
      'Set PC1 default gateway to `192.168.10.1` and verify LAPTOP1 ping and `curl http://intranet.office.test/`. Older saves may use `intranet.office.local`.',
    ],
    hints: [
      'Use `wifi connect OFFICE-WiFi office2026` on LAPTOP1 (or Configure -> Wireless Client).',
      'Watch `✉ Send` from LAPTOP1 → SRV1: notice the envelope cross the dotted Wi-Fi radio and solid Ethernet cables!',
    ],
    checks: [
      { check: 'wifiAssociated', client: 'LAPTOP1', ap: 'AP1', ssid: 'OFFICE-WiFi', security: 'wpa2' },
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'gateway', device: 'PC1', address: '192.168.10.1' },
      { check: 'ping', source: 'LAPTOP1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'PC1', url: 'http://intranet.office.test/', expectedStatus: 200, fallbackHostname: 'intranet.office.local' },
    ],
    explanation: 'Real office LANs bridge wireless clients and wired desktops through switches and routers to internal DNS and HTTP servers.',
  },
  {
    id: 'L22',
    mode: 'troubleshooting',
    base: 'BRANCH_CAP',
    title: 'Branch Office Full-Stack Troubleshooting',
    objectives: [
      'PC1 cannot ping WEB1 (203.0.113.80) or load HTTP on 203.0.113.80 — three layered faults are active.',
      'Move S1 port `p1` from VLAN 20 to VLAN 10 (to match `S1 p2` connected to `FW1 g0/0`), remove the HTTP deny ACL on FW1, and enable Overload NAT/PAT on FW1 `g0/1`.',
      'Verify PC1 can ping WEB1 and `curl http://203.0.113.80/` returns `200 OK`.',
    ],
    hints: [
      'Layer 2 first: S1 p1 is in VLAN 20 and S1 p2 (connected to FW1 g0/0) is in VLAN 10. Move S1 p1 to VLAN 10.',
      'Layer 3/NAT + Security: run `show access-lists` and `no access-list 1` on FW1, plus `ip nat inside source overload g0/1 192.168.10.0/24`.',
    ],
    checks: [
      { check: 'switchPortVlan', device: 'S1', port: 'p1', mode: 'access', accessVlan: 10 },
      { check: 'natEnabled', device: 'FW1', outIface: 'g0/1', source: 'PC1', url: 'http://203.0.113.80/', expectedTranslatedIp: '198.51.100.2' },
      { check: 'ping', source: 'PC1', destination: 'WEB1', success: true },
      { check: 'httpGetCheck', source: 'PC1', url: 'http://203.0.113.80/', expectedStatus: 200 },
    ],
    explanation: 'Systematic OSI troubleshooting checks Layer 2 switching/VLANs, then Layer 3 routing/NAT, and finally Layer 4+ firewall policies.',
  },
];

export const ALL_LABS: LabDefinition[] = [
  ...BEGINNER_LABS,
  ...MVP_LABS,
  ...M3_LABS,
  ...M4_LABS,
  ...M6_LABS,
  ...CAPSTONE_LABS,
  {
    id: 'L23', mode: 'troubleshooting', base: 'PACKET_TICKET', title: 'Follow the Packet: One PC Offline?',
    objectives: ['Ticket: PC1 can ping PC2 but not SRV1 (192.168.2.80). PC2 can reach both. Restore PC1 access without breaking either working path.'],
    hints: ['Which destination needs a gateway?', 'Compare the two PCs’ default routes. Which next hop answers ARP on this LAN?'],
    checks: [
      { check: 'ping', source: 'PC1', destination: 'PC2', success: true },
      { check: 'ping', source: 'PC2', destination: 'SRV1', success: true },
      { check: 'ping', source: 'PC1', destination: 'SRV1', success: true },
    ],
    explanation: 'Local delivery never used PC1’s default route. Its remote packets needed a next hop, but nobody owned 192.168.1.254. R1 owns 192.168.1.1 on this LAN.',
  },
  {
    id: 'L24',
    mode: 'learning',
    base: 'L3_SVI',
    title: 'Inter-VLAN Routing with a Layer 3 Switch',
    objectives: [
      'H1 is in VLAN 10 (192.168.10.10/24, gateway 192.168.10.1) and H2 is in VLAN 20 (192.168.20.20/24, gateway 192.168.20.1).',
      'On L3SW1 enable `ip routing`, create `Vlan10` (192.168.10.1/24) and `Vlan20` (192.168.20.1/24) Switch Virtual Interfaces (SVIs).',
      'Verify H1 can reach H2 using `✉ Send` or `ping 192.168.20.20` without an external router.',
    ],
    hints: [
      'Select L3SW1 → Configure → Layer 3 Routing & SVIs, or use Terminal: `enable` -> `conf t` -> `ip routing`.',
      'Create SVIs: `interface vlan 10` -> `ip address 192.168.10.1 255.255.255.0`, then `interface vlan 20` -> `ip address 192.168.20.1 255.255.255.0`.',
    ],
    checks: [
      { check: 'l3RoutingEnabled', device: 'L3SW1' },
      { check: 'sviIPv4', device: 'L3SW1', vlanId: 10, address: '192.168.10.1', prefix: 24 },
      { check: 'sviIPv4', device: 'L3SW1', vlanId: 20, address: '192.168.20.1', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
    ],
    explanation:
      'The switch forwards frames inside each VLAN and uses the Switch Virtual Interfaces (SVIs) to route packets between VLANs when `ip routing` is enabled.',
  },
];

export function buildBaseTopology(key: BaseTopologyKey): {
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  const def = BASE_TOPOLOGIES[key];
  const network = new Network();
  const positions: Record<string, { x: number; y: number }> = {};

  for (const d of def.devices) {
    const dev = createDevice(network, d.kind, { id: d.id, name: d.id });
    positions[d.id] = { x: d.x, y: d.y };
    if (d.stp && dev instanceof SwitchDevice) {
      dev.setStpPriority(d.stp.priority);
      if (d.stp.enabled) dev.enableStp(true);
    }
    if (d.wifiAp && dev instanceof ApDevice) {
      dev.ssid = d.wifiAp.ssid;
      dev.wifiSecurity = d.wifiAp.security;
      dev.wifiPassphrase = d.wifiAp.passphrase;
      dev.wifiChannel = d.wifiAp.channel;
      dev.wifiEnabled = d.wifiAp.enabled;
    }
    if (dev instanceof IpDevice) {
      if (d.nameserver) dev.nameserver = ip(d.nameserver);
      if (d.wifiClient) dev.wifiClient = { ...d.wifiClient };
      if (d.dhcpServer) {
        dev.dhcpServer = {
          enabled: d.dhcpServer.enabled,
          rangeStart: ip(d.dhcpServer.rangeStart),
          rangeEnd: ip(d.dhcpServer.rangeEnd),
          router: d.dhcpServer.router ? ip(d.dhcpServer.router) : null,
          dns: d.dhcpServer.dns ? ip(d.dhcpServer.dns) : null,
          leases: new Map(),
        };
      }
      if (d.dnsServer) {
        const records = new Map<string, number>();
        for (const [host, addr] of d.dnsServer.records) records.set(host.toLowerCase(), ip(addr));
        dev.dnsServer = { enabled: d.dnsServer.enabled, records };
      }
      if (d.httpServer) dev.httpServer = { ...d.httpServer };
    }
    for (const p of d.ports) {
      const iface = dev.getInterface(p.id);
      if (!iface) continue;
      iface.up = p.adminUp;
      if (p.ipv4 && p.prefix !== null && dev instanceof IpDevice) {
        dev.setIp(p.id, ip(p.ipv4), p.prefix);
      }
      if (p.ipv6 && dev instanceof IpDevice) {
        const v6 = parseIpv6(p.ipv6);
        if (v6 !== null) dev.setIpv6(p.id, v6, p.ipv6Prefix ?? 64);
      }
    }
  }

  for (const l of def.links) {
    network.connect(l.a.device, l.b.device, { id: l.id, aIface: l.a.port, bIface: l.b.port });
  }

  for (const dev of network.devices.values()) {
    if (dev instanceof SwitchDevice && dev.stpEnabled) {
      dev.clearDynamicState();
    }
  }

  for (const d of def.devices) {
    const dev = network.devices.get(d.id);
    if (dev instanceof IpDevice) {
      if (d.gateway) dev.addRoute(0, 0, ip(d.gateway));
      for (const r of d.routes) dev.addRoute(ip(r.network), r.prefix, ip(r.via));
      if (d.ipv6UnicastRouting) dev.ipv6UnicastRouting = true;
      if (d.ipv6Gateway) {
        const gw6 = parseIpv6(d.ipv6Gateway);
        if (gw6 !== null) dev.addIpv6Route(0n, 0, gw6);
      }
      for (const r6 of d.ipv6Routes ?? []) {
        const n6 = parseIpv6(r6.network);
        const v6 = parseIpv6(r6.via);
        if (n6 !== null && v6 !== null) dev.addIpv6Route(n6, r6.prefix, v6);
      }
      if (d.ospf?.routerId) dev.ospfRouterId = d.ospf.routerId;
      if (d.ripEnabled) dev.enableRip(true);
      if (d.ospf?.enabled) dev.enableOspf(true, d.ospf.area ?? 0);
    }
  }

  return { network, positions };
}

export function buildLabNetwork(labId: string): {
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
} {
  const lab = ALL_LABS.find((l) => l.id === labId);
  if (!lab || lab.base === 'CUSTOM') throw new Error(`Unknown built-in lab "${labId}"`);
  const { network, positions } = buildBaseTopology(lab.base);

  switch (lab.id) {
    case 'B04': {
      const r1 = network.devices.get('R1') as IpDevice;
      r1.setIp('g0/1', null);
      r1.getInterface('g0/1')!.up = false;
      break;
    }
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
    case 'L06': {
      // H1/H2/H3 start together in default VLAN 1; student assigns p1,p2=VLAN 10, p3=VLAN 20
      break;
    }
    case 'L07': {
      const s1 = network.devices.get('S1');
      if (s1 && 'setAccessVlan' in s1) {
        (s1 as import('../engine').SwitchDevice).setAccessVlan('p1', 10);
        (s1 as import('../engine').SwitchDevice).setAccessVlan('p2', 20);
      }
      break;
    }
    case 'L08': {
      (network.devices.get('R2') as IpDevice).delRoute(ip('192.168.10.0'), 24);
      break;
    }
    case 'L13': {
      (network.devices.get('R1') as IpDevice).delRoute(ip('192.168.20.0'), 24);
      (network.devices.get('R2') as IpDevice).delRoute(ip('192.168.10.0'), 24);
      break;
    }
    case 'L17': {
      const h2 = network.devices.get('H2') as IpDevice;
      h2.setIpv6('eth0', null);
      h2.delIpv6Route(0n, 0);
      break;
    }
    case 'L19': {
      const fw = network.devices.get('FW1') as IpDevice;
      fw.addAclRule({ verdict: 'drop', proto: 'tcp', dport: 80 });
      break;
    }
    case 'L21': {
      const laptop = network.devices.get('LAPTOP1') as IpDevice;
      laptop.wifiClient = { ssid: 'Wrong-WiFi', passphrase: '' };
      network.devices.get('R1')!.getInterface('g0/1')!.up = false;
      break;
    }
    case 'L22': {
      const s1 = network.devices.get('S1');
      if (s1 && 'setAccessVlan' in s1) {
        (s1 as SwitchDevice).setAccessVlan('p1', 20);
        (s1 as SwitchDevice).setAccessVlan('p2', 10);
      }
      const fw = network.devices.get('FW1') as IpDevice;
      fw.addAclRule({ verdict: 'drop', proto: 'tcp', dport: 80 });
      break;
    }
    case 'L24': {
      const l3 = network.devices.get('L3SW1');
      if (l3 instanceof L3SwitchDevice) {
        l3.setAccessVlan('p1', 10);
        l3.setAccessVlan('p2', 20);
      }
      break;
    }
  }

  return { lab, network, positions };
}
