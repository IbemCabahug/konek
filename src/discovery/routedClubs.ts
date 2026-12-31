import { createDevice, IpDevice, ipToString, L3SwitchDevice, SwitchDevice } from '../engine';
import {
  addr,
  caseNumber,
  investigate,
  ip,
  page,
  pc,
  peer,
  ping,
  setup,
  type Change,
  type Row,
} from './investigation';
import type { Mission } from './missions';
import { probe } from './probe';
import { cable, type CaseId, type Scene } from './scenes';

type RoutedId = 'D29' | 'D30';
export const routedMissions: Record<RoutedId, Mission> = {
  D29: {
    lab: 'L07',
    title: 'Meet at the router',
    story:
      'Art and Music want to share a class page. The switch has a link to a router that can carry messages between the groups.',
    prediction: 'Can both clubs share a page and keep their two groups?',
    question: 'What shows the message changed groups?',
    answers: [
      {
        id: 'port',
        text: 'Both desks use the same switch.',
        feedback:
          'A switch can hold several groups. Check which device passed the message from one group to the other.',
      },
      {
        id: 'route',
        text: 'The router sent it out through the other group’s door.',
        feedback:
          'The link carries a tag for each VLAN. The router uses the matching door when it forwards the message.',
      },
      {
        id: 'near',
        text: 'A message to a nearby desk got a reply.',
        feedback: 'A nearby test stays inside its group. Check the trip across groups.',
      },
    ],
    correct: 'route',
    clues: [
      'Compare the journey to a nearby desk with the one across groups.',
      'Check the link to the router and the door for each numbered group.',
      'Carry both group tags and give each group its matching router door.',
    ],
    bridge: 'Set up a tagged link and router interfaces in the trunk and routing lab.',
  },
  D30: {
    lab: 'L24',
    title: 'Build a smart school',
    story:
      'Two clubs have their own groups and share a library. The routing switch has a door for each club.',
    prediction: 'Can both clubs open the library page while staying in separate groups?',
    question: 'Which checks show the school is ready?',
    answers: [
      {
        id: 'library',
        text: 'Both clubs reach the library, and a nearby desk still replies.',
        feedback:
          'That proves both library paths and the local trip. Routing gives the two groups a path to each other.',
      },
      {
        id: 'same',
        text: 'All the desks have the same group number.',
        feedback: 'Art and Music need their own groups. Use the switch doors to carry messages between them.',
      },
      {
        id: 'one',
        text: 'One club can open the page.',
        feedback: 'The other club might have a broken path. Test from both clubs.',
      },
    ],
    correct: 'library',
    clues: [
      'Which trip already works?',
      'Match each club’s sockets and gateway to its group number.',
      'Assign any missing group, give both groups a gateway and test both library visits.',
    ],
    bridge: 'Configure a virtual gateway for each group in the routing switch lab.',
  },
};

type Group = {
  name: string;
  vlan: number;
  room: number;
  gateway: number;
  desks: string[];
};

function clubs(index: number): [Group, Group] {
  const base = 10 + (index % 80) * 2;
  return [
    { name: 'Art', vlan: base, room: base, gateway: ip('192.168.' + base + '.1'), desks: ['H1'] },
    {
      name: 'Music',
      vlan: base + 10,
      room: base + 10,
      gateway: ip('192.168.' + (base + 10) + '.1'),
      desks: ['H2'],
    },
  ];
}

function accessPorts(scene: Scene, sw: SwitchDevice, group: Group) {
  return group.desks.map((desk) => {
    const link = cable(scene, desk, sw.id);
    if (!link) return undefined;
    return link.a.device.id === sw.id ? link.a : link.b;
  });
}

function assign(scene: Scene, sw: SwitchDevice, group: Group) {
  for (const port of accessPorts(scene, sw, group)) {
    if (!port) continue;
    sw.setPortMode(port.name, 'access');
    sw.setAccessVlan(port.name, group.vlan);
  }
}

function membership(scene: Scene, sw: SwitchDevice, group: Group) {
  return accessPorts(scene, sw, group).every(
    (port) =>
      port?.operationalUp &&
      sw.getPortConfig(port.name).mode === 'access' &&
      sw.vlanOf(port.name) === group.vlan,
  );
}

function numberDesks(scene: Scene, group: Group) {
  for (const [index, desk] of group.desks.entries()) {
    const host = pc(scene, desk);
    host.delRoute(0, 0);
    host.setIp('eth0', ip('192.168.' + group.room + '.' + (10 + index)), 24);
    host.addRoute(0, 0, group.gateway, 'eth0');
  }
}

function addDesk(scene: Scene, sw: SwitchDevice, group: Group, id: string, label: string) {
  peer(scene, id, sw.id, '192.168.' + group.room + '.99');
  group.desks.push(id);
  scene.names[id] = label;
}

function gatewayTrip(scene: Scene, group: Group, device: string): Row {
  const trip = probe(scene, group.desks[0], device);
  const ok =
    trip.result.ok && trip.result.protocol === 'ICMP' && trip.result.targetIp === ipToString(group.gateway);
  return { label: group.name + ' desk → its gateway', detail: ok ? 'Reply' : 'No reply', trip, ok };
}

function forwarded(scene: Scene, row: Row, device: string, from: string, to: string, iface: string) {
  return !!row.trip?.events.some(
    (event) =>
      event.action === 'forward' &&
      event.deviceId === device &&
      event.iface === iface &&
      event.srcIp === ipToString(addr(scene, from)) &&
      event.dstIp === ipToString(addr(scene, to)),
  );
}

const sameGroup: Change = {
  key: 'same-group',
  label: 'Put both clubs in one group',
  reject: 'The two clubs need their own groups. Connect them through their gateways.',
  apply() {},
};

function routerClubs(variant: CaseId, index: number) {
  const scene = setup('D29', variant, 'ROAS', {
    H1: 'Art desk',
    H2: 'Music desk',
    R1: 'Router',
    S1: 'Switch',
  });
  const groups = clubs(index);
  const [source, target] = index % 2 ? [groups[1], groups[0]] : groups;
  const sw = scene.network.devices.get('S1') as SwitchDevice;
  const router = pc(scene, 'R1');
  addDesk(scene, sw, source, 'H3', source.name + ' partner');
  for (const group of groups) {
    numberDesks(scene, group);
    assign(scene, sw, group);
  }
  const port = 'p3';
  const trunk = () => {
    const link = sw.getInterface(port)!.link;
    return link && link === router.getInterface('g0/0')!.link ? link : undefined;
  };
  const sub = (group: Group) => 'g0/0.' + group.vlan;
  const configure = (group: Group) => {
    router.ensureSubinterface(sub(group));
    router.setSubinterfaceVlan(sub(group), group.vlan);
    router.setIp(sub(group), group.gateway, 24);
  };
  configure(source);
  const tagged = () =>
    !!trunk() &&
    sw.getInterface(port)!.operationalUp &&
    sw.getPortConfig(port).mode === 'trunk' &&
    groups.every(
      (group) => sw.isVlanAllowed(port, group.vlan) && sw.getPortConfig(port).nativeVlan !== group.vlan,
    );
  const door = (group: Group) => {
    const iface = router.getInterface(sub(group));
    return iface?.vlanId === group.vlan && iface.ip?.addr === group.gateway && iface.ip.prefix === 24;
  };
  if (index % 3 === 0) scene.network.disconnect(trunk()!.id);
  const [sender] = source.desks;
  const [receiver] = target.desks;
  const body = target.name + ' class page';
  pc(scene, receiver).httpServer = { enabled: true, port: 80, body };
  const readyLink: Change = {
    key: 'tag-link',
    label: 'Connect the tagged link for both groups',
    apply() {
      if (!trunk()) scene.network.connect(sw.id, router.id, { aIface: port, bIface: 'g0/0' });
      sw.setPortMode(port, 'trunk');
      sw.setTrunkAllowedVlans(
        port,
        groups.map((group) => group.vlan),
      );
    },
  };
  function choices(): Change[] {
    const fixes = [
      ...(!tagged() ? [readyLink] : []),
      ...groups
        .filter((group) => !door(group))
        .map((group) => ({
          key: 'gateway-' + group.name.toLowerCase(),
          label: 'Add router door for ' + group.name + ' · group ' + group.vlan,
          apply: () => configure(group),
        })),
    ];
    return fixes.length ? [...fixes, sameGroup] : [];
  }
  return investigate(scene, routedMissions.D29, {
    task:
      'Open the ' +
      target.name +
      ' class page from ' +
      source.name +
      '. Keep the ' +
      source.name +
      ' partner trip working.',
    status: () => [
      ...groups.map(
        (group) =>
          group.name +
          ' · group ' +
          group.vlan +
          ' · door ' +
          (door(group) ? ipToString(group.gateway) : 'missing'),
      ),
      'Switch to router · ' + (tagged() ? 'both tags' : trunk() ? 'tags missing' : 'link missing'),
    ],
    choices,
    cue: () => choices()[0]?.key ?? '',
    inspect() {
      const local = ping(scene, sender, 'H3');
      const cross = ping(scene, sender, receiver);
      const traversed =
        forwarded(scene, cross, router.id, sender, receiver, sub(target)) &&
        forwarded(scene, cross, router.id, receiver, sender, sub(source)) &&
        cross.trip!.transfers.some(
          (hop) =>
            hop.kind === 'icmp' &&
            hop.fromDeviceId === router.id &&
            hop.toDeviceId === sw.id &&
            hop.linkId === trunk()?.id,
        );
      if (traversed && cross.ok)
        cross.detail = 'Reply via router · groups ' + source.vlan + ' and ' + target.vlan;
      const gateways = groups.map((group) => gatewayTrip(scene, group, router.id));
      const [visit] = page(scene, sender, receiver, body);
      visit.label = source.name + ' desk → ' + target.name + ' class page';
      return {
        rows: [local, cross, visit, ...gateways],
        baseline: local.ok && !cross.ok && !visit.ok && (!tagged() || groups.some((group) => !door(group))),
        solved:
          local.ok &&
          cross.ok &&
          visit.ok &&
          traversed &&
          tagged() &&
          groups.every(
            (group) =>
              door(group) && router.getInterface(sub(group))!.operationalUp && membership(scene, sw, group),
          ) &&
          gateways.every((row) => row.ok),
      };
    },
  });
}

function school(variant: CaseId, index: number) {
  const scene = setup('D30', variant, 'L3_SVI', {
    H1: 'Art desk',
    H2: 'Music desk',
    L3SW1: 'Routing switch',
    LIB: 'Library',
  });
  const groups = clubs(index);
  const control = groups[index % 2];
  const libraryGroup = groups[[1, 0, 0, 1][index % 4]];
  const sw = scene.network.devices.get('L3SW1') as L3SwitchDevice;
  addDesk(scene, sw, control, 'H3', control.name + ' partner');
  if (index % 3 === 1) addDesk(scene, sw, control, 'H4', control.name + ' second partner');
  const server = createDevice(scene.network, 'server', { id: 'LIB' }) as IpDevice;
  scene.network.connect(server.id, sw.id);
  libraryGroup.desks.push(server.id);
  const body = 'Library reading list · ' + libraryGroup.name;
  server.httpServer = { enabled: true, port: 80, body };
  for (const group of groups) numberDesks(scene, group);
  assign(scene, sw, control);
  sw.ipRoutingEnabled = true;
  const door = (group: Group) => {
    const config = sw.getSvi(group.vlan);
    return config?.up && config.ip?.addr === group.gateway && config.ip.prefix === 24;
  };
  function choices(): Change[] {
    const fixes = [
      ...groups
        .filter((group) => !membership(scene, sw, group))
        .map((group) => ({
          key: 'place-' + group.name.toLowerCase(),
          label:
            'Assign ' +
            group.name +
            ' sockets to group ' +
            group.vlan +
            (libraryGroup === group ? ' with the library' : ''),
          apply: () => assign(scene, sw, group),
        })),
      ...groups
        .filter((group) => !door(group))
        .map((group) => ({
          key: 'gateway-' + group.name.toLowerCase(),
          label: 'Give group ' + group.vlan + ' its own gateway',
          apply: () => sw.setSvi(group.vlan, { addr: group.gateway, prefix: 24 }, true),
        })),
    ];
    return fixes.length ? [...fixes, sameGroup] : [];
  }
  return investigate(scene, routedMissions.D30, {
    task: 'Connect Art and Music to the library. Keep the ' + control.name + ' partner trip working.',
    status: () =>
      groups.flatMap((group) => [
        group.name +
          ' · ' +
          (group.desks.length - Number(libraryGroup === group)) +
          ' desks · group ' +
          group.vlan +
          (libraryGroup === group ? ' · library here' : '') +
          ' · ' +
          (membership(scene, sw, group) ? 'sockets assigned' : 'sockets need a group'),
        'Gateway for group ' +
          group.vlan +
          ' · ' +
          (sw.isSviOperational(group.vlan) ? ipToString(group.gateway) : 'inactive'),
      ]),
    choices,
    cue: () => choices()[0]?.key ?? '',
    inspect() {
      const local = ping(scene, control.desks[0], 'H3');
      const visits = groups.map((group) => {
        const [desk] = group.desks;
        const path = ping(scene, desk, server.id);
        const [response] = page(scene, desk, server.id, body);
        const routed =
          group === libraryGroup ||
          (forwarded(scene, path, sw.id, desk, server.id, 'Vlan' + libraryGroup.vlan) &&
            forwarded(scene, path, sw.id, server.id, desk, 'Vlan' + group.vlan));
        return {
          ...response,
          label: scene.names[desk] + ' → library page',
          ok: response.ok && path.ok && routed,
          detail:
            response.ok && path.ok && routed
              ? body + (group === libraryGroup ? ' · same group' : ' · via routing switch')
              : 'Library path incomplete',
          trip: path.trip,
        };
      });
      const gateways = groups.map((group) => gatewayTrip(scene, group, sw.id));
      return {
        rows: [local, ...visits, ...gateways],
        baseline: local.ok && visits.some((row) => !row.ok),
        solved:
          local.ok &&
          visits.every((row) => row.ok) &&
          sw.ipRoutingEnabled &&
          groups.every(
            (group) => membership(scene, sw, group) && door(group) && sw.isSviOperational(group.vlan),
          ) &&
          gateways.every((row) => row.ok),
      };
    },
  });
}

export function routedClubs(id: RoutedId, variant: CaseId, variation: number) {
  const index = caseNumber(variant, variation);
  return id === 'D29' ? routerClubs(variant, index) : school(variant, index);
}
