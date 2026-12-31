import { createDevice, IpDevice, parseIp, SwitchDevice, type Network } from '../engine';
import type { Trip } from './probe';
import { buildBaseTopology } from '../labs/catalog';

export const cableIds = ['D01', 'D02', 'D03', 'D04', 'D05'] as const;
export const schoolIds = ['D06', 'D07', 'D08', 'D09', 'D10'] as const;
export const addressIds = ['D11', 'D12', 'D13', 'D14', 'D15'] as const;
export const journeyIds = ['D16', 'D17', 'D18', 'D19', 'D20'] as const;
export const hospitalIds = ['D21', 'D22', 'D23', 'D24', 'D25'] as const;
export const smartIds = ['D26', 'D27', 'D28', 'D29', 'D30'] as const;
export const communityIds = ['D31', 'D32', 'D33', 'D34', 'D35'] as const;
export const guardianIds = ['D36', 'D37', 'D38', 'D39', 'D40'] as const;
export const cityIds = ['D41', 'D42', 'D43', 'D44', 'D45'] as const;
export const builderIds = ['D46', 'D47', 'D48', 'D49', 'D50'] as const;
export const worlds = [
  { title: 'My first network', ids: cableIds },
  { title: 'Discover the internet', ids: schoolIds },
  { title: 'Address detective', ids: addressIds },
  { title: 'The traveling message', ids: journeyIds },
  { title: 'Network Hospital', ids: hospitalIds },
  { title: 'The Smart School', ids: smartIds },
  { title: 'Connecting Communities', ids: communityIds },
  { title: 'Network Guardians', ids: guardianIds },
  { title: 'The Digital City', ids: cityIds },
  { title: 'Master Network Builder', ids: builderIds },
] as const;
export type MissionId = (typeof worlds)[number]['ids'][number];
export const missionIds = worlds.flatMap<MissionId>(({ ids }) => ids);
export type CableId = (typeof cableIds)[number];
export function isCableMission(id: MissionId): id is CableId {
  return cableIds.some((c) => id === c);
}
export type CaseId = 'guided' | 'a' | 'b' | 'review';
export type Pair = [string, string];
export interface CableEdit {
  type: 'connect' | 'disconnect';
  a: string;
  b: string;
}
export interface Scene {
  id: MissionId;
  variant: CaseId;
  network: Network;
  names: Record<string, string>;
  goals: Pair[];
  allowed: Pair[];
  revision: number;
  breakPair?: Pair;
  layout?: 'rows' | 'columns' | 'corners';
}

export function buildScene(id: CableId, variant: CaseId, variation = 0): Scene {
  if (id !== 'D01') return classroom(id, variant, variation);
  const { network } = buildBaseTopology('DIRECT_PAIR');
  const guided = variant === 'guided';
  if (!guided) createDevice(network, 'host', { id: 'PC3', name: 'PC3' });
  for (const [i, device] of [...network.devices.values()].entries()) {
    if (device instanceof IpDevice) device.setIp('eth0', parseIp('192.168.1.' + (i + 1))!, 24);
  }
  const names: Record<string, string> = guided
    ? { PC1: 'Mia', PC2: 'Carlo' }
    : { PC3: 'Lina', PC1: 'Ari', PC2: 'Sam' };
  const targets: Record<CaseId, Pair> = {
    guided: ['PC1', 'PC2'],
    a: ['PC1', 'PC3'],
    b: ['PC3', 'PC2'],
    review: ['PC2', 'PC1'],
  };
  const rotate = (device: string) => 'PC' + (((Number(device.slice(-1)) - 1 + variation) % 3) + 1);
  const target = targets[variant];
  return {
    id,
    variant,
    network,
    names,
    goals: [guided ? target : [rotate(target[0]), rotate(target[1])]],
    revision: 0,
    allowed: guided
      ? [['PC1', 'PC2']]
      : [
          ['PC1', 'PC2'],
          ['PC1', 'PC3'],
          ['PC2', 'PC3'],
        ],
  };
}

function classroom(id: CableId, variant: CaseId, variation: number): Scene {
  const routed = id === 'D05';
  const guided = variant === 'guided';
  const { network } = buildBaseTopology(routed ? 'B' : 'A');
  // Advance past both revealed practice variants, rather than replaying B as the new A.
  const index = { guided: 0, a: 1, b: 2, review: 3 }[variant] + (guided ? 0 : variation * 2);
  const names: Record<string, string> = {
    H1: 'Mia',
    H2: 'Carlo',
    H3: 'Ben',
    S1: routed ? 'Room A' : 'Switch',
  };
  function addPeer(device: string, side: 1 | 2, number: number) {
    const pc = createDevice(network, 'host', { id: device, name: device }) as IpDevice;
    pc.setIp('eth0', parseIp('192.168.' + side + '0.' + number)!, 24);
    network.connect(device, 'S' + side);
  }
  addPeer('H3', 1, 30);
  const goals: Pair[] = [];
  let allowed: Pair[] = [];
  let cut: Pair | undefined;
  if (id === 'D02') {
    goals.push(['H1', index % 2 ? 'H3' : 'H2']);
    if (!guided) {
      const subnet = variant === 'review' ? 70 : 40 + (variation % 20);
      for (const [i, host] of ['H1', 'H2', 'H3'].entries()) {
        const pc = network.devices.get(host) as IpDevice;
        pc.setIp('eth0', parseIp('192.168.' + subnet + '.' + (10 + ((i + index) % 3) * 10))!, 24);
      }
    }
  } else if (routed) {
    Object.assign(names, { H4: 'Jo', S2: 'Room B', R1: 'Router' });
    addPeer('H4', 2, 30);
    const reverse = index % 4 >= 2;
    goals.push(
      ...((reverse
        ? [
            ['H2', 'H1'],
            ['H2', 'H4'],
          ]
        : [
            ['H1', 'H2'],
            ['H1', 'H3'],
          ]) as Pair[]),
    );
    cut = index % 2 ? ['R1', 'S2'] : ['S1', 'R1'];
    allowed = [
      ['S1', 'R1'],
      ['R1', 'S2'],
    ];
  } else {
    if (id === 'D04' || variant === 'review') {
      names.H4 = 'Jo';
      addPeer('H4', 1, 40);
    }
    const hosts = Object.keys(names).filter((key) => key.startsWith('H'));
    allowed = hosts.map((key) => [key, 'S1']);
    if (id === 'D03') {
      const lost = hosts[(index + 1) % hosts.length];
      const [sender, peer] = hosts.filter((h) => h !== lost);
      goals.push([sender, lost], [sender, peer]);
      cut = [lost, 'S1'];
    } else {
      const sender = hosts[index % 4];
      for (const h of hosts) if (h !== sender) goals.push([sender, h]);
    }
  }
  const scene: Scene = { id, variant, names, network, goals, allowed, revision: 0 };
  if (cut) {
    if (guided) scene.breakPair = cut;
    else network.disconnect(cable(scene, ...cut)!.id);
  }
  if (id === 'D04') {
    const count = guided || variant === 'review' ? 4 : variant === 'a' ? 1 : 2;
    for (let i = 0; i < count; i++) network.disconnect(cable(scene, ...allowed[(i + index) % 4])!.id);
  }
  return scene;
}

export function evaluateGoal(scene: Scene, trips: readonly Trip[]) {
  const missing = scene.goals
    .filter(
      ([from, to]) =>
        !trips.some(
          (t) =>
            t.revision === scene.revision &&
            !t.interrupted &&
            t.result.ok &&
            t.from === from &&
            t.to === to &&
            (scene.id !== 'D05' ||
              to === 'H3' ||
              to === 'H4' ||
              t.transfers.some((h) => h.kind === 'icmp' && h.fromDeviceId === 'R1')),
        ),
    )
    .map((pair) => pair.join(' → '));
  if (scene.id === 'D04' && scene.allowed.some((pair) => !cable(scene, ...pair))) missing.push('switch');
  return { passed: missing.length === 0, missing };
}

export function cable(scene: Scene, a: string, b: string) {
  return [...scene.network.links.values()].find(
    (l) => (l.a.device.id === a && l.b.device.id === b) || (l.a.device.id === b && l.b.device.id === a),
  );
}

export function editScene(scene: Scene, { type, a, b }: CableEdit): boolean {
  if (a === b || !scene.allowed.some((pair) => pair.includes(a) && pair.includes(b))) return false;
  const { network } = scene;
  const link = cable(scene, a, b);
  if (type === 'disconnect') {
    if (!link) return false;
    network.disconnect(link.id);
  } else {
    const endpoint = (id: string, peer: string) =>
      id === 'R1'
        ? network.devices.get(id)?.getInterface(peer === 'S1' ? 'g0/0' : 'g0/1')
        : network.devices.get(id)?.freeInterface('ethernet');
    const left = endpoint(a, b);
    const right = endpoint(b, a);
    if (link || !left || !right || left.link || right.link || network.connectionError(left, right))
      return false;
    network.connect(a, b, { aIface: left.name, bIface: right.name });
  }
  scene.revision++;
  // A newly wired layout starts with fresh address and switch tables.
  for (const d of network.devices.values()) {
    if (d instanceof IpDevice || d instanceof SwitchDevice) d.clearDynamicState();
  }
  return true;
}
