import { createDevice, IpDevice, parseIp, type Network } from '../engine';
import { buildBaseTopology } from '../labs/catalog';

export const missionIds = ['D01', 'D02', 'D03', 'D04', 'D05'] as const;
export type MissionId = typeof missionIds[number];
export type CaseId = 'guided' | 'a' | 'b' | 'review';
export type Pair = [string, string];
export interface CableEdit { type: 'connect' | 'disconnect'; a: string; b: string }
export interface Scene {
  id: MissionId;
  variant: CaseId;
  network: Network;
  names: Record<string, string>;
  goals: Pair[];
  allowed: Pair[];
  revision: number;
}

export function buildScene(id: MissionId, variant: CaseId, variation=0): Scene {
  if (id !== 'D01') throw new Error('Unknown mission');
  const { network } = buildBaseTopology('DIRECT_PAIR');
  const guided = variant === 'guided';
  if (!guided) createDevice(network, 'host', {id:'PC3', name:'PC3'});
  for (const [i, device] of [...network.devices.values()].entries()) {
    if (device instanceof IpDevice) device.setIp('eth0', parseIp('192.168.1.' + (i+1))!, 24);
  }
  const names: Record<string,string> = guided
    ? { PC1:'Mia', PC2:'Carlo' }
    : { PC3:'Lina', PC1:'Ari', PC2:'Sam' };
  const targets: Record<CaseId, Pair> = {
    guided:['PC1','PC2'], a:['PC1','PC3'], b:['PC3','PC2'], review:['PC2','PC1'],
  };
  const rotate = (device:string) => 'PC'+((Number(device.slice(-1))-1+variation)%3+1);
  const target=targets[variant];
  return {
    id, variant, network, names, goals:[guided ? target : [rotate(target[0]),rotate(target[1])]], revision:0,
    allowed: guided ? [['PC1','PC2']] : [['PC1','PC2'],['PC1','PC3'],['PC2','PC3']],
  };
}

export function cable(scene: Scene, a: string, b: string) {
  return [...scene.network.links.values()].find(l =>
    (l.a.device.id === a && l.b.device.id === b) || (l.a.device.id === b && l.b.device.id === a));
}

export function editScene(scene: Scene, {type,a,b}: CableEdit): boolean {
  if (a === b || !scene.allowed.some(pair => pair.includes(a) && pair.includes(b))) return false;
  const { network } = scene;
  const link = cable(scene,a,b);
  if (type === 'disconnect') {
    if (!link) return false;
    network.disconnect(link.id);
  } else {
    const left = network.devices.get(a)?.freeInterface('ethernet');
    const right = network.devices.get(b)?.freeInterface('ethernet');
    if (link || !left || !right || network.connectionError(left,right)) return false;
    network.connect(a,b,{aIface:left.name,bIface:right.name});
  }
  scene.revision++;
  return true;
}
