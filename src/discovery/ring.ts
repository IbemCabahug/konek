import {
  ipToString,
  ipv6ToString,
  parseIpv6,
  type Link,
  type NetInterface,
  type SwitchDevice,
} from '../engine';
import { addr, caseNumber, investigate, pc, peer, setup, type Change, type Row } from './investigation';
import type { Mission } from './missions';
import { probe, type Trip } from './probe';
import { cable, type CaseId, type Scene } from './scenes';

type RingId = 'D44' | 'D45';
type Family = 4 | 6;
const convergenceMs = 10_000;

export const ringMissions: Record<RingId, Mission> = {
  D44: {
    lab: 'L09',
    title: 'Standby bridge',
    story: 'Three switches form a triangle. One link is waiting while the others carry messages.',
    prediction: 'Could the waiting link help if another link goes down?',
    question: 'Why did the waiting link start carrying messages?',
    answers: [
      {
        id: 'all',
        text: 'The switches needed every link to carry messages at once.',
        feedback:
          'The triangle could send copies around in a loop. The switches leave one link waiting while the full triangle is intact.',
      },
      {
        id: 'standby',
        text: 'A working link closed, so the switches opened the standby path.',
        feedback:
          'Spanning Tree Protocol keeps a path ready without an active loop. The reply used the link that had been waiting.',
      },
      {
        id: 'new-address',
        text: 'The library changed its address.',
        feedback: 'The library kept its address. Only the path changed.',
      },
    ],
    correct: 'standby',
    clues: [
      'Which link is waiting while the other two carry messages?',
      'Find a working link beside the visitor’s switch.',
      'Close the working link and retest. Look for the link that changed from waiting to carrying messages.',
    ],
    bridge: 'Check the root switch and port states in the spanning tree lab.',
  },
  D45: {
    lab: 'L09',
    title: 'Keep the library open',
    story: 'The library uses two kinds of address. Its switch has two ways to reach the visitor.',
    prediction: 'Will both kinds of address still work if a link closes?',
    question: 'What proves that both kinds of visitor can still get to the library?',
    answers: [
      {
        id: 'three-links',
        text: 'The switches still have three connected links.',
        feedback:
          'One link is closed. The switch state and the new trips show which path is carrying messages.',
      },
      {
        id: 'one-family',
        text: 'The dotted address gets a reply.',
        feedback: 'That checks IPv4. The longer IPv6 address needs a test of its own.',
      },
      {
        id: 'both-families',
        text: 'Both addresses get replies over the path that took over.',
        feedback: 'A new IPv4 trip and a new IPv6 trip both reached the same library after the change.',
      },
    ],
    correct: 'both-families',
    clues: [
      'Check whether the library is plugged in. Try both address cards.',
      'Which link was waiting before you closed the other one?',
      'Test both address types on the new path and compare the switch states.',
    ],
    bridge: 'Try recovering a path after a cable closes in the spanning tree lab.',
  },
};

const switches = ['S1', 'S2', 'S3'] as const;
const cases = [
  ['S3', 'S2', 'S3'],
  ['S1', 'S3', 'S1'],
  ['S2', 'S1', 'S2'],
  ['S3', 'S1', 'S2'],
  ['S1', 'S2', 'S3'],
  ['S2', 'S3', 'S1'],
] as const;

function bridge(port: NetInterface) {
  return (port.device as SwitchDevice).getStpPort(port.name);
}

function carrying(scene: Scene, link: Link) {
  return (
    scene.network.links.has(link.id) && [link.a, link.b].every((port) => bridge(port).state === 'forwarding')
  );
}

function armLabel(scene: Scene, link: Link) {
  return [link.a.device.id, link.b.device.id]
    .sort()
    .map((id) => scene.names[id])
    .join(' ↔ ');
}

function delivery(scene: Scene, family: Family, to: 'H2' | 'H3'): Row {
  const trip = probe(scene, 'H1', to, family);
  const ipv6 = pc(scene, to).getInterface('eth0')?.ipv6;
  const target = family === 4 ? ipToString(addr(scene, to)) : ipv6 && ipv6ToString(ipv6.addr);
  const ok =
    !trip.interrupted &&
    trip.result.ok &&
    trip.result.targetIp === target &&
    trip.result.protocol === (family === 4 ? 'ICMP' : 'ICMPv6');
  return {
    label: scene.names.H1 + ' → ' + scene.names[to] + ' · IPv' + family,
    detail: trip.interrupted ? 'Interrupted' : ok ? 'Reply from ' + target : 'No reply',
    ok,
    trip,
  };
}

function crossed(trip: Trip, link: Link) {
  return trip.transfers.some((hop) => hop.linkId === link.id && hop.kind === 'icmp');
}

function wentBothWays(trip: Trip, link: Link) {
  return [link.a.device.id, link.b.device.id].every((device) =>
    trip.transfers.some(
      (hop) => hop.linkId === link.id && hop.kind === 'icmp' && hop.fromDeviceId === device,
    ),
  );
}

export function ring(id: RingId, variant: CaseId, variation: number) {
  const index = caseNumber(variant, variation);
  const scene = setup(id, variant, 'STP_RING', {
    S1: 'Cedar switch',
    S2: 'Maple switch',
    S3: 'Pine switch',
    H1: 'Visitor',
    H2: 'Library',
    H3: 'Nearby desk',
  });
  const { network } = scene;
  const [root, visitorAt, libraryAt] = cases[index % cases.length];
  const dual = id === 'D45';
  const families: Family[] = dual ? [4, 6] : [4];
  const arms = [cable(scene, 'S1', 'S2')!, cable(scene, 'S1', 'S3')!, cable(scene, 'S2', 'S3')!];
  const cut = cable(scene, root, visitorAt)!;
  const cutKey = 'cut-' + armLabel(scene, cut).toLowerCase().replaceAll(' switch', '').replace(' ↔ ', '-');
  const switchesById = switches.map((name) => network.devices.get(name) as SwitchDevice);
  const rootSwitch = network.devices.get(root) as SwitchDevice;
  const converge = () => network.scheduler.advanceTo(network.now + convergenceMs);
  const libraryJoined = () => !!cable(scene, 'H2', libraryAt);
  const cutOpen = () => network.links.has(cut.id);
  for (const host of ['H1', 'H2']) {
    network.disconnect(pc(scene, host).getInterface('eth0')!.link!.id);
  }
  network.connect('H1', visitorAt, { aIface: 'eth0', bIface: 'p3' });
  if (!dual) network.connect('H2', libraryAt, { aIface: 'eth0', bIface: 'p3' });
  peer(scene, 'H3', visitorAt, '192.168.10.30');
  if (dual)
    for (const [i, host] of ['H1', 'H2', 'H3'].entries()) {
      pc(scene, host).setIpv6(
        'eth0',
        parseIpv6('2001:db8:' + (1 + (index % 255)).toString(16) + '::' + (i + 1))!,
        64,
      );
    }
  for (const sw of switchesById) sw.setStpPriority(sw.id === root ? 4096 : 32768);
  converge();

  function hasRoot() {
    return switchesById.every((sw) => sw.stpEnabled && sw.getStpSummary().rootMac === rootSwitch.bridgeMac);
  }

  function standby() {
    const blocked = arms.flatMap((link) =>
      network.links.has(link.id)
        ? [link.a, link.b]
            .filter((port) => {
              const state = bridge(port);
              return state.role === 'alternate' && state.state === 'blocking';
            })
            .map((port) => ({ port, link }))
        : [],
    );
    return blocked.length === 1 ? blocked[0] : undefined;
  }

  let before: ReturnType<typeof standby>;
  function choices(): Change[] {
    if (dual && !libraryJoined())
      return [
        {
          key: 'place-library',
          label: 'Connect the library to ' + scene.names[libraryAt],
          apply() {
            network.connect('H2', libraryAt, { aIface: 'eth0', bIface: 'p3' });
            converge();
          },
        },
      ];
    if (!before || !cutOpen()) return [];
    return arms.map((arm) => ({
      key: arm === cut ? cutKey : 'cut-other-' + arm.id,
      label: 'Close ' + armLabel(scene, arm),
      reject:
        arm === cut
          ? undefined
          : arm === before?.link
            ? 'That link is waiting. Close a link carrying the visitor’s trip.'
            : 'Leave that link in place. Try a closure beside the visitor’s switch on the tested path.',
      apply() {
        network.disconnect(arm.id);
        converge();
      },
    }));
  }

  return investigate(scene, ringMissions[id], {
    task:
      (dual ? 'Connect the library and test both address cards. ' : '') +
      'Watch the trip from ' +
      scene.names[visitorAt] +
      '. Close a working link beside that switch and test again.',
    status: () => [
      'Root switch · ' + (hasRoot() ? scene.names[root] : 'switches updating'),
      ...arms.map(
        (link) =>
          armLabel(scene, link) +
          ' · ' +
          (!network.links.has(link.id)
            ? 'closed'
            : carrying(scene, link)
              ? 'carrying messages'
              : [link.a, link.b].some((port) => bridge(port).state === 'blocking')
                ? 'waiting'
                : 'switches updating'),
      ),
      ...(dual
        ? ['Library · ' + scene.names[libraryAt] + ' · ' + (libraryJoined() ? 'connected' : 'unplugged')]
        : []),
    ],
    choices,
    cue: () => (dual && !libraryJoined() ? 'place-library' : before && cutOpen() ? cutKey : ''),
    inspect() {
      const visits = families.map((family) => delivery(scene, family, 'H2'));
      const local = families.map((family) => delivery(scene, family, 'H3'));
      const waiting = standby();
      const forwardingArms = arms.filter((link) => carrying(scene, link));
      const baselineTree =
        hasRoot() &&
        arms.every((link) => network.links.has(link.id)) &&
        !!waiting &&
        forwardingArms.length === 2 &&
        forwardingArms.includes(cut);
      const visitorLink = cable(scene, 'H1', visitorAt);
      const neighborLink = cable(scene, 'H3', visitorAt);
      // A switch may briefly flood an unknown unicast while relearning MAC
      // addresses. Check both directions on the local devices' own sockets.
      const localStays =
        !!visitorLink &&
        !!neighborLink &&
        local.every(
          (row) => row.ok && wentBothWays(row.trip!, visitorLink) && wentBothWays(row.trip!, neighborLink),
        );
      const allArrived = libraryJoined() && visits.every((row) => row.ok);
      const originalPath =
        allArrived &&
        !!waiting &&
        visits.every((row) => wentBothWays(row.trip!, cut) && !wentBothWays(row.trip!, waiting.link));
      if (baselineTree && localStays && originalPath) before = waiting;
      const alternate = before;
      const changedTree =
        !!alternate &&
        hasRoot() &&
        !cutOpen() &&
        forwardingArms.length === 2 &&
        carrying(scene, alternate.link) &&
        bridge(alternate.port).state === 'forwarding' &&
        !network.isSwitchInCycle(rootSwitch);
      const detour =
        !!alternate &&
        allArrived &&
        visits.every((row) => !crossed(row.trip!, cut) && wentBothWays(row.trip!, alternate.link));
      const state: Row = {
        label: 'Switch path',
        ok: baselineTree || changedTree,
        detail: changedTree
          ? 'Former standby now carries messages · ' + armLabel(scene, alternate.link)
          : waiting
            ? 'Standby · ' + armLabel(scene, waiting.link)
            : 'Waiting for a stable path',
      };
      return {
        rows: [...visits, ...local, state],
        baseline:
          baselineTree &&
          localStays &&
          (dual ? !libraryJoined() && visits.every((row) => !row.ok) : originalPath),
        solved: localStays && changedTree && detour,
      };
    },
  });
}
