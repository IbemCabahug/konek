import { IpDevice, parseIp, serializeNetwork, type Network } from '../engine';
import { buildBaseTopology } from './catalog';
import type { LabDefinition } from './types';

const WRONG_GATEWAYS = [
  '192.168.1.254',
  '192.168.1.253',
  '192.168.1.100',
  '192.168.1.50',
  '192.168.1.2',
] as const;

export interface GeneratedTicket {
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
  seed: number;
  affectedPc: 'PC1' | 'PC2';
  healthyPc: 'PC1' | 'PC2';
  wrongGateway: string;
}

export function normalizeTicketSeed(raw?: number | string): number {
  if (raw === undefined || String(raw).trim() === '') {
    return Math.floor(Math.random() * 999_999) + 1;
  }
  const str = String(raw).trim();
  const num = Number(str);
  if (Number.isFinite(num) && /^-?\d+$/.test(str)) {
    const truncated = Math.trunc(num);
    if (truncated > 0) {
      return ((truncated - 1) % 999_999) + 1;
    }
  }
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 999_999) + 1;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeededTicket(seedInput?: number | string): GeneratedTicket {
  const seed = normalizeTicketSeed(seedInput);
  const rand = mulberry32(seed);
  const affectedPc: 'PC1' | 'PC2' = rand() < 0.5 ? 'PC1' : 'PC2';
  const healthyPc: 'PC1' | 'PC2' = affectedPc === 'PC1' ? 'PC2' : 'PC1';
  const wrongGateway = WRONG_GATEWAYS[Math.floor(rand() * WRONG_GATEWAYS.length)];

  const { network, positions } = buildBaseTopology('PACKET_TICKET');
  const affected = network.devices.get(affectedPc) as IpDevice;
  const healthy = network.devices.get(healthyPc) as IpDevice;

  healthy.delRoute(0, 0);
  healthy.addRoute(0, 0, parseIp('192.168.1.1')!);

  affected.delRoute(0, 0);
  affected.addRoute(0, 0, parseIp(wrongGateway)!);

  const lab: LabDefinition = {
    id: `TICKET-L23-${seed}`,
    mode: 'troubleshooting',
    base: 'CUSTOM',
    seed,
    title: `Trouble Ticket #${seed}: One PC Offline`,
    objectives: [
      `Seed #${seed}: ${affectedPc} can ping ${healthyPc} but cannot reach SRV1 (192.168.2.80).`,
      `${healthyPc} reaches both ${affectedPc} and SRV1. Compare default gateways and restore ${affectedPc} without breaking either working path.`,
    ],
    hints: [
      `Compare \`ipconfig\` or Configure default gateways on ${affectedPc} and ${healthyPc}.`,
      `R1 owns 192.168.1.1 on this LAN; update ${affectedPc}'s default gateway from ${wrongGateway} to 192.168.1.1.`,
    ],
    checks: [
      { check: 'ping', source: affectedPc, destination: healthyPc, success: true },
      { check: 'ping', source: healthyPc, destination: 'SRV1', success: true },
      { check: 'ping', source: affectedPc, destination: 'SRV1', success: true },
    ],
    explanation: `Local delivery between ${affectedPc} and ${healthyPc} never used the default gateway. Off-subnet packets to SRV1 needed R1 (192.168.1.1) instead of ${wrongGateway}.`,
    customSave: serializeNetwork(network, positions),
  };

  return {
    lab,
    network,
    positions,
    seed,
    affectedPc,
    healthyPc,
    wrongGateway,
  };
}
