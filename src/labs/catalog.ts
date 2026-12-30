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
    title: 'Connect two computers and send a ping',
    objectives: [
      'Tap Connect. Pick PC1, then PC2. Connect eth0 on both computers.',
      'Open Configure for each computer. Enter 192.168.1.1/24 on PC1 and 192.168.1.2/24 on PC2. Tap Apply each time.',
      'Tap ✉ Send, then pick PC1 and PC2. Watch for the reply.',
    ],
    hints: [
      'eth0 is the socket for the network cable.',
      'Copy the whole address, including /24. That part helps the computers tell which addresses are nearby.',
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
    explanation: 'Each computer has its own address and both belong to the same local network. A ping sends a test message and waits for a reply. KONEK uses a virtual clock, so the times in this exercise are simulator values.',
  },
  {
    id: 'B02',
    mode: 'learning',
    base: 'OSI_PATH',
    title: 'Follow a packet through a router',
    objectives: [
      'Try ✉ Send from H1 to H2. H1 has no way to reach H2’s network yet.',
      'On H1, open Configure. Enter 192.168.10.1 in Default gateway and tap Set gateway.',
      'Send again. In Packets, compare the addresses on the two sides of R1.',
    ],
    hints: [
      'Look at R1 port g0/0. Its address is the nearby gateway H1 needs.',
      'In H1 Terminal, run tracert 192.168.20.20. It shows the router and H2. S1 is a switch and does not show up as a hop.',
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
    explanation: 'S1 uses local addresses, called MAC addresses, to move traffic within its network. R1 sends the packet on to another network. It uses a new Ethernet frame, while the packet keeps the same source and destination IPs in this lab.',
  },
  {
    id: 'B03',
    mode: 'learning',
    base: 'SUBNET_LAB',
    title: 'Split addresses into two groups with /26',
    objectives: [
      'On R1, find 192.168.50.1/26 on g0/0 and 192.168.50.65/26 on g0/1. Each port leads to a different group of addresses.',
      'In H1 Configure, set eth0 to 192.168.50.10/26 and Default gateway to 192.168.50.1.',
      'In H2 Configure, set eth0 to 192.168.50.70/26 and Default gateway to 192.168.50.65. Send a ping from H1 to H2.',
    ],
    hints: [
      'The first /26 group ends in .0 through .63. The second ends in .64 through .127.',
      'Enter /26 on both computers. With /24, the computers treat both groups as one local network and try sending directly.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'H1', port: 'eth0', address: '192.168.50.10', prefix: 26 },
      { check: 'gateway', device: 'H1', address: '192.168.50.1' },
      { check: 'interfaceIPv4', device: 'H2', port: 'eth0', address: '192.168.50.70', prefix: 26 },
      { check: 'gateway', device: 'H2', address: '192.168.50.65' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
    ],
    explanation: 'A /26 subnet has 64 addresses. In this exercise the first and last addresses are reserved, leaving 62 for devices. The router carries traffic between the two groups.',
  },
  {
    id: 'B04',
    mode: 'learning',
    base: 'CLI_INTRO',
    title: 'Read the Cisco IOS prompt and turn on a port',
    objectives: [
      'On R1, open Terminal. Enter enable, configure terminal, and interface g0/1 on separate lines. Watch the prompt change.',
      'Enter ip address 10.1.2.1 255.255.255.0, then enter no shutdown to turn the port on.',
      'Enter end, then show ip interface brief. Check g0/1, then use ✉ Send from PC1 to SRV1.',
    ],
    hints: [
      'R1> is where you start. R1# lets you run more commands. R1(config)# lets you change the router. R1(config-if)# means you are changing one port.',
      'Type ? to see commands for the prompt you are at.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'R1', port: 'g0/1', address: '10.1.2.1', prefix: 24 },
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'ping', source: 'PC1', destination: 'SRV1', success: true },
    ],
    explanation: 'The prompt tells you which commands you can use. Pick the port before changing its settings. Use end to return to R1# before checking your work.',
  },
];

export const MVP_LABS: LabDefinition[] = [
  {
    id: 'L01',
    mode: 'learning',
    base: 'A',
    title: 'Connect two computers through a switch',
    objectives: [
      'Connect S1 port p2 to H2 port eth0.',
      'In H1 Configure, enter 192.168.10.10/24 for eth0 and tap Apply. Set H2 eth0 to 192.168.10.20/24 the same way.',
      'Use ✉ Send from H1 to H2. Open Packets and look for the ARP request and reply before the first ping message.',
    ],
    hints: [
      'Keep /24 on both addresses. That puts both computers in the same local group.',
      'On the first send, H1 asks for H2’s local address. It can reuse that answer on the next send.',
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
    explanation: 'H1 uses ARP to ask for H2’s local address, called a MAC address. The switch learns which port messages came from. If the destination is unknown, it sends the frame out the other ports in the same VLAN.',
  },
  {
    id: 'L02',
    mode: 'troubleshooting',
    base: 'A',
    title: 'Two plugged-in computers cannot reach each other',
    objectives: [
      'H1 and H2 are plugged into the same switch, but pings fail.',
      'Use ✉ Send to see the failure. Find the cause and get both computers talking.',
      'After one change, try a ping from each computer to the other.',
    ],
    hints: [
      'Compare what is working on the two computers with what is different. Check the cables and run ipconfig in each Terminal.',
      'Both use /24. Compare the first three numbers in their IP addresses. H1 has the right network and H2 should keep its own last number.',
      'On H2, open Configure. Set eth0 to 192.168.10.20/24 and tap Apply.',
    ],
    checks: [
      { check: 'interfaceIPv4', device: 'H2', port: 'eth0', address: '192.168.10.20', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'The cable was working. H2’s address put it on a different network, and there was no router between the two networks. The corrected address lets the computers send to each other locally.',
  },
  {
    id: 'L03',
    mode: 'learning',
    base: 'B',
    title: 'Connect two local networks with a router',
    objectives: [
      'In R1 Configure, set g0/0 to 192.168.10.1/24 and g0/1 to 192.168.20.1/24. Apply both addresses and turn on both ports.',
      'In Configure, set H1’s Default gateway to 192.168.10.1 and H2’s to 192.168.20.1. Tap Set gateway on each.',
      'Use ✉ Send from H1 to H2, then the other way. Watch what R1 does when a message crosses between networks.',
    ],
    hints: [
      'Each computer uses the router address on its own side.',
      'R1 already knows the two networks attached to its ports. You can check them with show ip route.',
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
    explanation: 'H1 first learns the nearby router’s MAC address. In the frame carrying the ping request, H2 is the IP destination and R1 is the local delivery address. R1 then forwards the packet across the next link.',
  },
  {
    id: 'L04',
    mode: 'learning',
    base: 'C',
    title: 'Give two routers directions for the trip and reply',
    objectives: [
      'On R1 and R2, run show ip route. Look for the addresses each router already knows how to reach.',
      'On R1, add a route to 192.168.20.0/24 via 10.0.0.2.',
      'On R2, add a route to 192.168.10.0/24 via 10.0.0.1. Use ✉ Send between H1 and H2 in both directions.',
    ],
    hints: [
      'Both next-hop addresses are on the link that joins R1 and R2.',
      'From router Terminal, run enable and conf t first. On R1 enter ip route 192.168.20.0 255.255.255.0 10.0.0.2. On R2 enter ip route 192.168.10.0 255.255.255.0 10.0.0.1. Enter end on each before checking.',
    ],
    checks: [
      { check: 'routePresent', device: 'R1', network: '192.168.20.0', prefix: 24, via: '10.0.0.2' },
      { check: 'routePresent', device: 'R2', network: '192.168.10.0', prefix: 24, via: '10.0.0.1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'A message and its reply each need working directions. In this network the same link carries both, but a reply can take a different path when one is available.',
  },
  {
    id: 'L05',
    mode: 'troubleshooting',
    base: 'B',
    title: 'A working connection stopped',
    objectives: [
      'H1 and H2 used to reach each other. Pings now fail.',
      'Use ✉ Send to see where the test stops. Find and fix the cause.',
      'Test from each computer to the other after the repair.',
    ],
    hints: [
      'Where does ✉ Send report the stop? Look closely at that device.',
      'Run show ip interface brief on R1. A port can still have a cable and an IP address when it has been turned off.',
      'Open R1 Configure and turn on g0/1 without changing its IP address. In Terminal you can enter enable, conf t, interface g0/1, no shutdown, then end.',
    ],
    checks: [
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'interfaceIPv4', device: 'R1', port: 'g0/1', address: '192.168.20.1', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'Turning off g0/1 took away R1’s working path to H2’s network. Turning it back on restored the path.',
  },
];

export const M3_LABS: LabDefinition[] = [
  {
    id: 'L06',
    mode: 'learning',
    base: 'VLAN_ISO',
    title: 'Separate computers on one switch (VLANs)',
    objectives: [
      'On S1, set p1 and p2 to Access mode in VLAN 10. Set p3 to Access mode in VLAN 20.',
      'Send from H1 to H2 and confirm it works.',
      'Send from H1 to H3. Both computers have addresses in 192.168.10.0/24. See what changes when the switch ports use different VLANs.',
    ],
    hints: [
      'In S1 Configure, look for the VLAN controls under each port. Tap Set VLAN after entering the number.',
      'A VLAN is a local network on a shared switch. In this lab the switch sends H1’s ARP request to other ports in VLAN 10.',
    ],
    checks: [
      { check: 'switchPortVlan', device: 'S1', port: 'p1', mode: 'access', accessVlan: 10 },
      { check: 'switchPortVlan', device: 'S1', port: 'p2', mode: 'access', accessVlan: 10 },
      { check: 'switchPortVlan', device: 'S1', port: 'p3', mode: 'access', accessVlan: 20 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'vlanIsolation', source: 'H1', target: 'H3', switchDevice: 'S1', targetPort: 'p3', sharedVlan: 10, expectedTargetVlan: 20 },
    ],
    explanation: 'H1 and H2 can hear each other’s local messages in VLAN 10. H3 is in VLAN 20 and cannot hear those messages, even though its IP address belongs to the same subnet.',
  },
  {
    id: 'L07',
    mode: 'learning',
    base: 'ROAS',
    title: 'Carry two VLANs on one cable (Router-on-a-Stick)',
    objectives: [
      'In S1 Configure, set p3 to Trunk (802.1Q). Enter 10,20 in the allowed VLANs box and tap Apply trunk. Leave p1 in VLAN 10 and p2 in VLAN 20.',
      'On R1, set up two virtual ports on g0/0. Give g0/0.10 tag 10 and address 192.168.10.1/24. Give g0/0.20 tag 20 and address 192.168.20.1/24.',
      'Leave the physical port g0/0 turned on with its IP address blank. Use ✉ Send between H1 and H2 in both directions.',
    ],
    hints: [
      'A trunk uses a VLAN tag to tell traffic for different local networks apart on one link.',
      'On R1, enter enable, conf t, interface g0/0.10, encapsulation dot1q 10, and ip address 192.168.10.1 255.255.255.0. Repeat for g0/0.20 with tag 20 and address 192.168.20.1.',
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
    explanation: 'The switch sends VLAN 10 and 20 traffic on the same cable with different tags. R1 uses the tags to tell which virtual port serves each VLAN and routes IP packets between them.',
  },
  {
    id: 'L08',
    mode: 'troubleshooting',
    base: 'C',
    title: 'A trace shows only the first hop',
    objectives: [
      'H1 cannot reach H2 at 192.168.20.20. On H1, run tracert 192.168.20.20 and see which devices reply.',
      'Find the cause and make the repair. Run the trace again and look for replies from R1, R2, and H2.',
      'Use a ping in each direction to confirm the repair.',
    ],
    hints: [
      'A star means a reply did not arrive. The original test message might still have reached that device.',
      'Compare show ip route on R1 and R2. Check how a reply gets back to H1’s network.',
      'On R2, enter enable, conf t, ip route 192.168.10.0 255.255.255.0 10.0.0.1, then end.',
    ],
    checks: [
      { check: 'routePresent', device: 'R2', network: '192.168.10.0', prefix: 24, via: '10.0.0.1' },
      { check: 'tracerouteHops', source: 'H1', destination: 'H2', expectedHops: ['192.168.10.1', '10.0.0.2', '192.168.20.20'] },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'R2 lacked directions back to H1. The return route lets the traceroute replies and the ping reply get home. In other networks, a missing reply can also mean a filter or packet loss.',
  },
  {
    id: 'L09',
    mode: 'learning',
    base: 'STP_RING',
    title: 'Stop a switch loop with Spanning Tree',
    objectives: [
      'On S1, S2, and S3, run show spanning-tree. Find the root switch, S3, and note which port is blocked.',
      'In S1 Configure, find Spanning Tree (STP) and set Priority to 4096. Check which switch is root now.',
      'Find the blocked port again. Compare it with the first run and test a ping between H1 and H2 in each direction.',
    ],
    hints: [
      'Among these switches, the lowest priority number wins. A MAC address breaks a tie in this lab.',
      'In KONEK Terminal on S1, enter enable, conf t, spanning-tree priority 4096, then end.',
    ],
    checks: [
      { check: 'stpRoot', device: 'S1' },
      { check: 'stpConverged', blockedMin: 1 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'Spanning Tree chooses one switch as the root. The switches use it to decide which links to forward on so frames cannot circle the triangle. When the root changes, the blocked port can change too.',
  },
  {
    id: 'L10',
    mode: 'learning',
    base: 'SVC_DHCP',
    title: 'Get an IP address automatically (DHCP)',
    objectives: [
      'In SRV1 Configure, turn on DHCP Server. Use the range 192.168.10.50 through 192.168.10.60.',
      'On H1 and H2, tap Get DHCP address in Configure or run ipconfig /renew in Terminal.',
      'Run ipconfig on each computer. Check that each got a different address from the range, then ping H2 from H1.',
    ],
    hints: [
      'Both computers start without an address. In KONEK, you start each request yourself.',
      'If a request times out, turn on the server and ask for an address again.',
    ],
    checks: [
      { check: 'dhcpEnabled', device: 'SRV1' },
      { check: 'ipInRange', device: 'H1', port: 'eth0', start: '192.168.10.50', end: '192.168.10.60', prefix: 24, leaseFrom: 'SRV1' },
      { check: 'ipInRange', device: 'H2', port: 'eth0', start: '192.168.10.50', end: '192.168.10.60', prefix: 24, leaseFrom: 'SRV1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
    ],
    explanation: 'DHCP lets a computer borrow an address from a server. In the lab each computer asked, got an offer, requested the offered address, and received a confirmation.',
  },
  {
    id: 'L11',
    mode: 'learning',
    base: 'SVC_WEB',
    title: 'Look up a server name and request two pages',
    objectives: [
      'In SRV1 Configure, add the DNS A record web.konek.test with address 192.168.10.50. Turn on HTTP Server on port 80.',
      'In H1 Configure, set DNS Server to 192.168.10.50. In H1 Terminal, run nslookup web.konek.test.',
      'On H1, run curl http://web.konek.test/ and curl http://web.konek.test/missing. Compare 200 OK and 404 Not Found.',
    ],
    hints: [
      'The DNS A record tells H1 the IPv4 address that goes with this name.',
      'If a saved lab already has web.konek.local, you can use that name in both commands instead. Use .test for new labs.',
    ],
    checks: [
      { check: 'dnsResolve', source: 'H1', hostname: 'web.konek.test', expectedIp: '192.168.10.50', fallbackHostname: 'web.konek.local' },
      { check: 'httpGetCheck', source: 'H1', url: 'http://web.konek.test/', expectedStatus: 200, fallbackHostname: 'web.konek.local' },
      { check: 'httpGetCheck', source: 'H1', url: 'http://web.konek.test/missing', expectedStatus: 404, fallbackHostname: 'web.konek.local' },
    ],
    explanation: 'DNS looks up the server’s address. Both web requests reached the server. A 200 means the request worked, and in this lab a 404 means the page does not exist.',
  },
];

export const M4_LABS: LabDefinition[] = [
  {
    id: 'L12',
    mode: 'learning',
    base: 'WIFI_LAN',
    title: 'Join Wi-Fi and get an IP address',
    objectives: [
      'Connect H1 to Wi-Fi network KONEK-Lab with password konek2026. The access point, AP1, connects the computer to the wired network.',
      'On H1, use Get DHCP address in Configure or run ipconfig /renew in Terminal to get an address from SRV1.',
      'Try ✉ Send in both directions between H1 and wired computer H2 (192.168.30.20).',
    ],
    hints: [
      'On H1, open Wi-Fi Client (wlan0) in Configure and tap Apply Wi-Fi after filling in the details. Or run wifi connect KONEK-Lab konek2026 in Terminal.',
      'This password is for the lab’s WPA2 network. The dotted Wi-Fi link shows whether the connection is working.',
    ],
    checks: [
      { check: 'wifiAssociated', client: 'H1', ap: 'AP1', ssid: 'KONEK-Lab', security: 'wpa2' },
      { check: 'ipInRange', device: 'H1', port: 'wlan0', start: '192.168.30.50', end: '192.168.30.60', prefix: 24, leaseFrom: 'SRV1' },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'AP1 lets devices on this Wi-Fi network talk to devices on the wired network. After joining, H1 could ask the wired DHCP server for an address.',
  },
  {
    id: 'L13',
    mode: 'learning',
    base: 'C',
    title: 'Let two routers share directions (RIPv2)',
    objectives: [
      'In Configure, find Dynamic Routing. Turn on RIPv2 on R1 and R2.',
      'Run show ip route on both routers. Look for R beside the routes they learned.',
      'Test a ping between H1 (192.168.10.10) and H2 (192.168.20.20) in both directions.',
    ],
    hints: [
      'On each router, you can enter enable, conf t, router rip, then end. In KONEK, router rip already uses version 2 on configured IPv4 ports.',
      'Give the routers time to share routes before trying the ping.',
    ],
    checks: [
      { check: 'dynamicRoute', device: 'R1', protocol: 'rip', network: '192.168.20.0', prefix: 24 },
      { check: 'dynamicRoute', device: 'R2', protocol: 'rip', network: '192.168.10.0', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'RIPv2 lets neighboring routers tell each other which networks they can reach. The routers add learned routes so you can reach the other network without typing a static route.',
  },
  {
    id: 'L14',
    mode: 'learning',
    base: 'OSPF_TRI',
    title: 'Watch OSPF find another path',
    objectives: [
      'Turn on OSPF on R1. R2 and R3 already use OSPF.',
      'On R1, run show ip ospf neighbor. Look for two neighbors marked FULL (simulated). Run show ip route to find the path to 192.168.20.0/24.',
      'Ping between H1 and H2. Turn off R1’s port on that path, wait for a new route, and ping again. Turn the port back on before tapping Check lab.',
    ],
    hints: [
      'On R1, use Enable OSPF (Area 0) in Configure or enter enable, conf t, router ospf 1, then end.',
      'If R1 uses g0/2 to reach H2, the other path goes through R2. Check lab tests this on its own copy of the network.',
    ],
    checks: [
      { check: 'ospfNeighbors', device: 'R1', minCount: 2 },
      { check: 'ospfFailover', router: 'R1', source: 'H1', destination: 'H2' },
      { check: 'dynamicRoute', device: 'R1', protocol: 'ospf', network: '192.168.20.0', prefix: 24 },
      { check: 'dynamicRoute', device: 'R3', protocol: 'ospf', network: '192.168.10.0', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
      { check: 'ping', source: 'H2', destination: 'H1', success: true },
    ],
    explanation: 'OSPF lets routers share information about their links. Each router picks the route with the lowest total cost. When a link fails, OSPF can find another route. KONEK simplifies how OSPF neighbors reach FULL.',
  },
  {
    id: 'L15',
    mode: 'learning',
    base: 'FW_ACL',
    title: 'Block ping while keeping a web page working',
    objectives: [
      'On FW1, add a firewall rule that drops forwarded ICMP traffic.',
      'Use ✉ Send from H1 to SRV1 (192.168.20.50). Open Packets and look for the firewall event marked acl-deny.',
      'On H1, run curl http://192.168.20.50/ and look for 200 OK.',
    ],
    hints: [
      'On FW1, open Firewall / ACL Rules in Configure and add a Drop rule for ICMP.',
      'In KONEK Terminal on FW1, enter enable, conf t, access-list deny icmp any any, then end.',
    ],
    checks: [
      { check: 'aclRulePresent', device: 'FW1', verdict: 'drop', proto: 'icmp' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: false },
      { check: 'httpGetCheck', source: 'H1', url: 'http://192.168.20.50/', expectedStatus: 200 },
    ],
    explanation: 'This firewall rule blocks the ICMP messages used by IPv4 ping. The web request uses TCP port 80 and still works. A failed ping alone cannot tell you whether a web service is down.',
  },
  {
    id: 'L16',
    mode: 'learning',
    base: 'NAT_EDGE',
    title: 'Let a private network share an outside address (NAT)',
    objectives: [
      'Try a ping from H1 to SRV1 (198.51.100.50). The simulated provider has no route back to H1’s private network.',
      'On R1, open NAT / PAT Overload in Configure. Select g0/1 and enter 192.168.10.0/24 in Inside CIDR. Tap Enable NAT.',
      'From H1, retry the ping and run curl http://198.51.100.50/. On R1, use show ip nat translations outside configuration mode to see the mapping.',
    ],
    hints: [
      'Here, NAT changes the source IP so the reply has an address it can reach.',
      'In KONEK Terminal on R1, enter enable, conf t, ip nat inside source overload g0/1 192.168.10.0/24, then end.',
    ],
    checks: [
      { check: 'natEnabled', device: 'R1', outIface: 'g0/1', source: 'H1', url: 'http://198.51.100.50/', expectedTranslatedIp: '203.0.113.1' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'H1', url: 'http://198.51.100.50/', expectedStatus: 200 },
    ],
    explanation: 'R1 sends traffic using its outside IP address. PAT keeps track of each conversation so R1 can send replies back to the right device. The outside network here uses addresses reserved for examples.',
  },
  {
    id: 'L17',
    mode: 'learning',
    base: 'IPV6_DUAL',
    title: 'Send an IPv6 ping through a router',
    objectives: [
      'Turn on IPv6 routing on R1. In KONEK Terminal, enter enable, conf t, ipv6 unicast-routing, then end.',
      'In H2 Configure, set eth0 to 2001:db8:2::20/64 and tap Apply IPv6. Set IPv6 Default gateway to 2001:db8:2::1 and tap Set v6 gw.',
      'Ping 2001:db8:2::20 from H1 and 2001:db8:1::10 from H2. On H1, run ndp -a and find the nearby router at 2001:db8:1::1.',
    ],
    hints: [
      'Neighbor Discovery finds the MAC address of the next device. For an address on another network, H1 looks up its own router.',
      'The example addresses start with 2001:db8. Use the full addresses shown here.',
    ],
    checks: [
      { check: 'ipv6RoutingEnabled', device: 'R1' },
      { check: 'ping6', source: 'H1', destination: 'H2', success: true },
      { check: 'ping6', source: 'H2', destination: 'H1', success: true },
      { check: 'ndpExchange', source: 'H1', destination: 'H2' },
    ],
    explanation: 'H1 sends the IPv6 ping to its nearby router, which forwards it to H2. IPv6 uses Neighbor Discovery to find local addresses. KONEK must have IPv6 forwarding turned on for this trip.',
  },
];

export const M6_LABS: LabDefinition[] = [
  {
    id: 'L18',
    mode: 'learning',
    base: 'PORT_SEC',
    title: 'Limit which addresses can use a switch port',
    objectives: [
      'On S1, turn on Port Security for p1. Set the maximum number of learned MAC addresses to 1.',
      'Choose Restrict or Shutdown. If you used Terminal to change the port, enter end. Run show port-security to check your work.',
      'Send a ping from H1 to SRV1 (192.168.10.50). Check lab tries a second source MAC address on a separate copy so your port stays working.',
    ],
    hints: [
      'Restrict drops traffic from extra addresses. Shutdown turns off the whole port when there is a violation.',
      'In S1 Terminal, enter enable, conf t, interface p1, switchport port-security, switchport port-security maximum 1, switchport port-security violation restrict, then end.',
    ],
    checks: [
      { check: 'portSecurity', device: 'S1', port: 'p1', maxMacs: 1, requireViolation: true, authorized: 'H1' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'ping', source: 'SRV1', destination: 'H1', success: true },
    ],
    explanation: 'Port security controls the addresses a switch port accepts. A device can copy a MAC address, so this limit cannot prove who is connected.',
  },
  {
    id: 'L19',
    mode: 'troubleshooting',
    base: 'TS_OSPF_ACL',
    title: 'The server does not answer ping or web requests',
    objectives: [
      'H1 cannot ping SRV1 (192.168.20.50) or open its web page.',
      'Find where the ping first fails. Make one change and test again before changing anything else.',
      'Confirm both a ping reply and 200 OK from curl http://192.168.20.50/ on H1.',
    ],
    hints: [
      'Use ✉ Send and check show ip route on the router closest to H1. Which networks can it reach?',
      'When the ping starts working, try curl again. Check Packets or show access-lists on FW1 for a rule that treats web traffic differently.',
      'On R1, enter enable, conf t, router ospf 1, then end. After routes appear, on FW1 enter enable, conf t, no access-list 1, then end.',
    ],
    checks: [
      { check: 'dynamicRoute', device: 'R1', protocol: 'ospf', network: '192.168.20.0', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'H1', url: 'http://192.168.20.50/', expectedStatus: 200 },
    ],
    explanation: 'R1 needed a route to the server. FW1 separately blocked TCP port 80, so the page stayed unavailable even after a ping reply returned.',
  },
  {
    id: 'L20',
    mode: 'troubleshooting',
    base: 'TS_EDGE',
    title: 'No ping reply from either server address',
    objectives: [
      'From H1, both the IPv4 address 198.51.100.50 and the IPv6 address 2001:db8:2::50 fail to reply.',
      'Test both addresses and find what breaks each path.',
      'On H1, confirm both pings work and curl http://198.51.100.50/ returns 200 OK.',
    ],
    hints: [
      'Use the packet trace for each test. The IPv4 and IPv6 paths can have different problems even on the same cables.',
      'The provider has an IPv6 return route but no route to H1’s private IPv4 network. Check how R1 handles each kind of traffic.',
      'In R1 Terminal, enter enable and conf t. Enter ip nat inside source overload g0/1 192.168.10.0/24, then ipv6 unicast-routing, then end.',
    ],
    checks: [
      { check: 'natEnabled', device: 'R1', outIface: 'g0/1', source: 'H1', url: 'http://198.51.100.50/', expectedTranslatedIp: '203.0.113.1' },
      { check: 'ipv6RoutingEnabled', device: 'R1' },
      { check: 'ping', source: 'H1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'H1', url: 'http://198.51.100.50/', expectedStatus: 200 },
      { check: 'ping6', source: 'H1', destination: 'SRV1', success: true },
    ],
    explanation: 'R1 now gives IPv4 traffic an outside source address so replies can return. For IPv6 in this lab, the original addresses stay in place and R1 simply forwards the packets.',
  },
];

export const CAPSTONE_LABS: LabDefinition[] = [
  {
    id: 'L21',
    mode: 'learning',
    base: 'SOHO_HYBRID',
    title: 'Connect a small office to its internal website',
    objectives: [
      'Connect LAPTOP1 to Wi-Fi network OFFICE-WiFi with password office2026.',
      'In R1 Configure, turn on port g0/1. In PC1 Configure, set Default gateway to 192.168.10.1.',
      'Use ✉ Send from LAPTOP1 to SRV1. On PC1, run curl http://intranet.office.test/. An older save may use intranet.office.local.',
    ],
    hints: [
      'On LAPTOP1, open Wi-Fi Client (wlan0) in Configure and tap Apply Wi-Fi after filling in the details. Or run wifi connect OFFICE-WiFi office2026 in Terminal.',
      'Once the router port is on, compare the wireless laptop’s route with the wired computer’s route. Both use the same nearby router.',
    ],
    checks: [
      { check: 'wifiAssociated', client: 'LAPTOP1', ap: 'AP1', ssid: 'OFFICE-WiFi', security: 'wpa2' },
      { check: 'interfaceUp', device: 'R1', port: 'g0/1' },
      { check: 'gateway', device: 'PC1', address: '192.168.10.1' },
      { check: 'ping', source: 'LAPTOP1', destination: 'SRV1', success: true },
      { check: 'httpGetCheck', source: 'PC1', url: 'http://intranet.office.test/', expectedStatus: 200, fallbackHostname: 'intranet.office.local' },
    ],
    explanation: 'The access point joins Wi-Fi to the wired local network. The router connects that network to the server’s network, and DNS gives PC1 the address for the website’s name.',
  },
  {
    id: 'L22',
    mode: 'troubleshooting',
    base: 'BRANCH_CAP',
    title: 'A branch office cannot reach a website',
    objectives: [
      'PC1 cannot ping WEB1 (203.0.113.80) or open its web page.',
      'Start with the path from PC1 to its nearby router. Test again after each change until you can reach the website.',
      'On PC1, look for a successful ping to WEB1 and 200 OK from curl http://203.0.113.80/.',
    ],
    hints: [
      'Use ✉ Send to find where the first test stops. Compare the two switch ports between PC1 and FW1.',
      'When local traffic works, look for a way for replies to reach PC1. If ping works but the page still fails, check the firewall’s rules for web traffic.',
      'On S1, set p1 to Access VLAN 10. On FW1 in configuration mode, run ip nat inside source overload g0/1 192.168.10.0/24 and no access-list 1, then end.',
    ],
    checks: [
      { check: 'switchPortVlan', device: 'S1', port: 'p1', mode: 'access', accessVlan: 10 },
      { check: 'natEnabled', device: 'FW1', outIface: 'g0/1', source: 'PC1', url: 'http://203.0.113.80/', expectedTranslatedIp: '198.51.100.2' },
      { check: 'ping', source: 'PC1', destination: 'WEB1', success: true },
      { check: 'httpGetCheck', source: 'PC1', url: 'http://203.0.113.80/', expectedStatus: 200 },
    ],
    explanation: 'The switch first needed to connect PC1 to FW1’s local network. Address translation gave replies a way back. Removing the web-blocking rule let TCP port 80 through.',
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
    id: 'L23', mode: 'troubleshooting', base: 'PACKET_TICKET', title: 'One PC cannot reach the server',
    objectives: [
      'PC1 can ping PC2 but cannot reach SRV1 (192.168.2.80). PC2 can reach both.',
      'Compare the two tests to SRV1 and fix the broken path. Check both of the connections that were already working.',
    ],
    hints: [
      'Which test goes to another network? Compare the packet traces from PC1 and PC2.',
      'Run ipconfig on both computers. Compare which router address each one tries to use for other networks.',
      'On PC1, open Configure and set Default gateway to 192.168.1.1. Tap Set gateway.',
    ],
    checks: [
      { check: 'ping', source: 'PC1', destination: 'PC2', success: true },
      { check: 'ping', source: 'PC2', destination: 'SRV1', success: true },
      { check: 'ping', source: 'PC1', destination: 'SRV1', success: true },
    ],
    explanation: 'PC1 could send to PC2 locally. To reach the server’s network, PC1 needed its nearby router. Nothing answered at 192.168.1.254, and R1 uses 192.168.1.1.',
  },
  {
    id: 'L24',
    mode: 'learning',
    base: 'L3_SVI',
    title: 'Route between VLANs inside one switch',
    objectives: [
      'H1 in VLAN 10 and H2 in VLAN 20 already have gateway addresses. The switch needs a virtual port for each VLAN at those addresses.',
      'In L3SW1 Configure, open Layer 3 Routing & SVIs. Turn on IP Routing. Set SVI 10 to 192.168.10.1/24 and SVI 20 to 192.168.20.1/24.',
      'Use ✉ Send from H1 to H2. Follow the path through L3SW1.',
    ],
    hints: [
      'Each of these virtual ports is a Switch Virtual Interface (SVI). It gives computers in that VLAN a gateway.',
      'On L3SW1 in configuration mode, enter ip routing. Enter interface vlan 10 and ip address 192.168.10.1 255.255.255.0. Repeat for VLAN 20 and 192.168.20.1.',
    ],
    checks: [
      { check: 'l3RoutingEnabled', device: 'L3SW1' },
      { check: 'sviIPv4', device: 'L3SW1', vlanId: 10, address: '192.168.10.1', prefix: 24 },
      { check: 'sviIPv4', device: 'L3SW1', vlanId: 20, address: '192.168.20.1', prefix: 24 },
      { check: 'ping', source: 'H1', destination: 'H2', success: true },
    ],
    explanation: 'The switch handles local traffic within each VLAN. With IP routing on, it can also forward packets between the two VLANs without a separate router.',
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
