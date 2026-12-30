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

const TICKET_FAULTS = ['gateway', 'prefix', 'cable'] as const;
type TicketFault = (typeof TICKET_FAULTS)[number];

export interface PracticeTicket {
  lab: LabDefinition;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
  seed: number;
  affectedPc: 'PC1' | 'PC2';
  healthyPc: 'PC1' | 'PC2';
  fault: TicketFault;
}

export interface GeneratedTicket extends PracticeTicket {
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

function buildTicket(seed: number, legacy: boolean): PracticeTicket & { wrongGateway: string } {
  const rand = mulberry32(seed);
  const affectedPc: 'PC1' | 'PC2' = rand() < 0.5 ? 'PC1' : 'PC2';
  const healthyPc: 'PC1' | 'PC2' = affectedPc === 'PC1' ? 'PC2' : 'PC1';
  const wrongGateway = WRONG_GATEWAYS[Math.floor(rand() * WRONG_GATEWAYS.length)];
  const fault = legacy ? 'gateway' : TICKET_FAULTS[Math.floor(rand() * TICKET_FAULTS.length)];
  const affectedIp = affectedPc === 'PC1' ? '192.168.1.10' : '192.168.1.20';
  const switchPort = affectedPc === 'PC1' ? 'p1' : 'p2';

  const { network, positions } = buildBaseTopology('PACKET_TICKET');
  const affected = network.devices.get(affectedPc) as IpDevice;
  for (const pc of [affected, network.devices.get(healthyPc) as IpDevice]) {
    pc.delRoute(0, 0);
    pc.addRoute(0, 0, parseIp(pc === affected && fault === 'gateway' ? wrongGateway : '192.168.1.1')!);
  }
  if (fault === 'prefix') affected.setIp('eth0', parseIp(affectedIp)!, 16);
  if (fault === 'cable') network.disconnect(`${affectedPc}:eth0-S1:${switchPort}`);

  const guide = {
    gateway: {
      symptom: `${affectedPc} can ping ${healthyPc} but cannot reach SRV1.`,
      clue: 'Compare the PCs’ default gateways. A default gateway is the nearby router a PC uses to reach other networks.',
      solution: `On ${affectedPc}, open Configure and set the Default gateway to R1’s local address, \`192.168.1.1\`.`,
      explanation: `${affectedPc} could talk to a nearby PC without using a router. To reach SRV1 on another network, it needed R1 at 192.168.1.1. Nobody answered at its old gateway address, ${wrongGateway}.`,
    },
    prefix: {
      symptom: `${affectedPc} can ping ${healthyPc} but cannot reach SRV1.`,
      clue: 'Compare the numbers after the slash on each PC’s IP address. Those numbers tell the PC which addresses to treat as nearby.',
      solution: `On ${affectedPc}, open Configure and apply \`${affectedIp}/24\` to eth0. Leave the gateway as it is.`,
      explanation: 'With /16, the PC treated the server as nearby and asked for it on the local network. With /24, the PC knew to send the message through R1.',
    },
    cable: {
      symptom: `${affectedPc} cannot ping ${healthyPc} or reach SRV1.`,
      clue: `Follow the lines on the canvas. Compare how each PC connects to the shared switch, S1.`,
      solution: `Tap Connect and link ${affectedPc} eth0 to S1 ${switchPort}. Leave the PC’s addresses as they are.`,
      explanation: 'The PC was missing its cable to S1. With the cable in place, it could reach the nearby PC and send messages to R1 for other networks.',
    },
  }[fault];
  const lab: LabDefinition = {
    id: `TICKET-${legacy ? 'L23' : 'V2'}-${seed}`,
    mode: 'troubleshooting',
    base: 'CUSTOM',
    seed,
    title: `Trouble Ticket #${seed} · One PC needs help`,
    objectives: [
      guide.symptom,
      `${healthyPc} can still reach SRV1 (192.168.2.80). Fix ${affectedPc} and keep any working paths intact.`,
    ],
    hints: [
      'Use Send to the same server from both PCs. Look in Packets for the first place their results differ.',
      guide.clue,
      guide.solution,
    ],
    checks: [
      { check: 'ping', source: affectedPc, destination: healthyPc, success: true },
      { check: 'ping', source: healthyPc, destination: 'SRV1', success: true },
      { check: 'ping', source: affectedPc, destination: 'SRV1', success: true },
    ],
    explanation: guide.explanation,
    customSave: serializeNetwork(network, positions),
  };

  return {
    lab,
    network,
    positions,
    seed,
    affectedPc,
    healthyPc,
    fault,
    wrongGateway,
  };
}

// ID-only saves use the original seed mapping and reset to the original gateway fault.
export function generateSeededTicket(seedInput?: number | string): GeneratedTicket {
  return buildTicket(normalizeTicketSeed(seedInput), true);
}

export function generatePracticeTicket(seedInput?: number | string): PracticeTicket {
  return buildTicket(normalizeTicketSeed(seedInput), false);
}
