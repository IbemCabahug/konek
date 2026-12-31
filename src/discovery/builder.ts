import { broadcastOf, createDevice, filterRuleText, ipToString, networkOf } from '../engine';
import {
  addr,
  caseNumber,
  investigate,
  ip,
  page,
  pc,
  ping,
  setup,
  type Change,
  type Row,
} from './investigation';
import type { Mission } from './missions';
import { probe } from './probe';
import type { CaseId } from './scenes';

type BuilderId = 'D46' | 'D49';
export const builderMissions: Record<BuilderId, Mission> = {
  D46: {
    title: 'Plan the rooms',
    lab: 'B03',
    story: 'A class, a library and a visitor desk need a network. Visitors may read the library page.',
    prediction: 'Can rooms use different groups of addresses and still share a page?',
    question: 'What showed that the plan worked?',
    answers: [
      {
        id: 'drawing',
        text: 'Each room had a label in the plan.',
        feedback: 'The labels helped us decide where devices belonged. The model had to carry the messages.',
      },
      {
        id: 'proof',
        text: 'We built it and checked all three expected outcomes.',
        feedback: 'Nearby desks replied, the library page opened and the visitor rule stopped the class trip.',
      },
      {
        id: 'page',
        text: 'One open page proved every trip was allowed.',
        feedback: 'The page checked one trip. The class trip from the visitor desk had a different result.',
      },
    ],
    correct: 'proof',
    clues: [
      'Give each room its own group of addresses.',
      'Each room needs a router address inside its own group.',
      'Plan the visitor trips, build the model and check all three outcomes.',
    ],
    bridge: 'In B03, set addresses and gateways on two sides of a router.',
  },
  D49: {
    title: 'The surprise repair',
    lab: 'L23',
    story: 'Yesterday every desk could read the school news. Today one cannot. Two other trips still work.',
    prediction: 'If one desk cannot open a page, could another desk still open it?',
    question: 'Why check two working trips before and after the repair?',
    answers: [
      {
        id: 'speed',
        text: 'A repair should always make the page load faster.',
        feedback: 'We checked what each trip reached. We did not measure speed.',
      },
      {
        id: 'server',
        text: 'It proves the page server was broken.',
        feedback: 'A second desk could open the same page. That helped narrow the search to the first desk.',
      },
      {
        id: 'compare',
        text: 'They narrow down the fault and check that the repair kept other trips working.',
        feedback: 'Now the failed trip works and the two controls still work.',
      },
    ],
    correct: 'compare',
    clues: [
      'Compare the two visits to the same news page.',
      'Check the wire, address and router setting on the desk with the failed visit.',
      'Change that desk’s faulty setting and repeat all three checks.',
    ],
    bridge: 'In L23, compare paths to find which computer has the wrong gateway.',
  },
};

const prefix = 26;
const layouts = [
  { key: 'layout-a', blocks: [0, 64, 128] },
  { key: 'layout-b', blocks: [128, 192, 0] },
];

function planRooms(variant: CaseId, n: number) {
  const className = ['Art room', 'Music room', 'Science room', 'Reading room'][n % 4];
  const names = { S1: className + ' switch', S2: 'Library switch', S3: 'Visitor switch', R1: 'Router' };
  const s = setup('D46', variant, 'SUBNET_LAB', names);
  const network = s.network;
  const classDesks = ['H1', 'H3', 'H4', 'H5'].slice(0, 2 + n % 3);
  const roomNames = [className, 'Library', 'Visitor desk'];
  const roomMembers = [classDesks, ['LIB'], ['GUEST']];
  const base = ip('192.168.' + (50 + n % 150) + '.0');
  const timetable = 'Library timetable for the ' + className.toLowerCase();
  const router = pc(s, 'R1');

  network.removeDevice('H2');
  createDevice(network, 'server', { id: 'LIB' });
  network.connect('S2', 'LIB');
  createDevice(network, 'switch', { id: 'S3' });
  createDevice(network, 'host', { id: 'GUEST' });
  network.connect('R1', 'S3', { aIface: 'g0/2' });
  network.connect('S3', 'GUEST');
  for (const [index, id] of classDesks.entries()) {
    s.names[id] = className + ' desk ' + (index + 1);
    if (id === 'H1') continue;
    createDevice(network, 'host', { id });
    network.connect('S1', id);
  }
  Object.assign(s.names, { LIB: 'Library page', GUEST: 'Visitor desk' });
  for (const index of [0, 1, 2]) router.setIp('g0/' + index, null);

  let layout: (typeof layouts)[number] | undefined;
  let localGateways = false;
  let visitorRule = false;
  let modelBuilt = false;
  let denyReason = '';

  const addressGroup = (index: number) => base + layout!.blocks[index];
  const gatewayAddress = (index: number) => addressGroup(index) + 1;
  const deskAddress = (index: number, member: number) => addressGroup(index) + member + 10;
  const block = (address: number) => ipToString(address) + '/' + prefix;
  const outcomes = [
    'Two class desks should exchange a reply.',
    'The visitor should open the library page.',
    'The router should stop a visitor message to the class.',
  ];

  function buildModel() {
    roomMembers.forEach((ids, room) => {
      const gateway = gatewayAddress(room);
      router.setIp('g0/' + room, gateway, prefix);
      ids.forEach((id, index) => {
        const member = pc(s, id);
        member.setIp('eth0', deskAddress(room, index), prefix);
        member.addRoute(0, 0, gateway);
      });
    });
    pc(s, 'LIB').httpServer = { enabled: true, port: 80, body: timetable };
    const match = {
      srcNet: { addr: addressGroup(2), prefix },
      dstNet: { addr: addressGroup(0), prefix },
    };
    router.fw.tables.filter = true;
    router.fw.declareFilter('forward', 'forward', 'accept');
    const handle = router.fw.addFilterRule('forward', match, 'drop');
    denyReason = 'Firewall drop (forward): ' + filterRuleText({ handle, match, verdict: 'drop' });
    modelBuilt = true;
  }

  function choices(): Change[] {
    if (!layout) {
      const options = layouts.map((option) => ({
        key: option.key,
        label: roomNames.map((room, i) => room + ' · ' + block(base + option.blocks[i])).join(' • '),
        apply: () => {
          layout = option;
        },
      }));
      if (n % 2) options.reverse();
      return [
        ...options,
        {
          key: 'layout-overlap',
          label: 'Use ' + block(base) + ' in all three rooms',
          reject: 'That gives three rooms the same range of addresses. Give each its own range.',
          apply: () => {},
        },
      ];
    }
    if (!localGateways) {
      return [
        {
          key: 'gateways-local',
          label: 'Use the first address in each room’s group for its router',
          apply: () => {
            localGateways = true;
          },
        },
        {
          key: 'gateways-shared',
          label: 'Use the library router address in all three rooms',
          reject: 'A desk needs to reach its own side of the router first.',
          apply: () => {},
        },
      ];
    }
    if (!visitorRule) {
      return [
        {
          key: 'policy-all',
          label: 'Let visitors send to every room',
          reject: 'Keep the class private while visitors use the library.',
          apply: () => {},
        },
        {
          key: 'policy-library',
          label: 'Keep class trips local. Allow visitor trips to the library and stop visitor trips to the class.',
          apply: () => {
            visitorRule = true;
          },
        },
        {
          key: 'policy-none',
          label: 'Stop all visitor trips',
          reject: 'Visitors still need the library page.',
          apply: () => {},
        },
      ];
    }
    return modelBuilt ? [] : [{ key: 'build-model', label: 'Build the model from my plan', apply: buildModel }];
  }

  function checkModel(): Row {
    const actual = roomMembers.map((members, room) => ({
      router: router.getInterface('g0/' + room)!,
      peers: members.map((id) => pc(s, id).getInterface('eth0')!),
    }));
    const addresses = actual.flatMap(({ router: port, peers }) => [
      port.ip?.addr,
      ...peers.map((peer) => peer.ip?.addr),
    ]);
    const distinctAddresses = !addresses.includes(undefined) && new Set(addresses).size === addresses.length;
    const ok = distinctAddresses && actual.every(({ router: port, peers }, room) => {
      const gateway = port.ip!;
      if (!port.operationalUp || gateway.addr !== gatewayAddress(room) || gateway.prefix !== prefix) return false;
      const left = networkOf(gateway.addr, gateway.prefix);
      const right = broadcastOf(gateway.addr, gateway.prefix);
      const sharesAddresses = actual.some(({ router: other }, index) => {
        if (index === room) return false;
        const address = other.ip!;
        return left <= broadcastOf(address.addr, address.prefix) && networkOf(address.addr, address.prefix) <= right;
      });
      if (sharesAddresses) return false;
      const otherRoom = addr(s, roomMembers[(room + 1) % 3][0]);
      const roomSwitch = port.link!.other(port).device;
      return peers.every((member, index) =>
        member.operationalUp &&
        member.link?.other(member).device === roomSwitch &&
        member.ip?.addr === deskAddress(room, index) &&
        member.ip.prefix === prefix &&
        pc(s, member.device.id).lookupRoute(otherRoom)?.via === gateway.addr,
      );
    });
    return {
      label: 'Model addresses and links',
      ok,
      detail: ok ? 'Three separate address groups with one address for each device' : 'Check the groups, addresses and links.',
    };
  }

  return investigate(s, builderMissions.D46, {
    tray: true,
    task: 'Plan for ' + classDesks.length + ' class desks, a library page and a visitor. Keep the visitor out of the class.',
    status: () => !layout
      ? [
          'Available groups · ' + [0, 64, 128, 192].map((offset) => block(base + offset)).join(' • '),
          'Choose a different group for each room.',
        ]
      : [
          ...roomNames.map((room, i) =>
            room + ' · ' + block(addressGroup(i)) +
            (localGateways ? ' · Router ' + ipToString(gatewayAddress(i)) : '') +
            ' · ' + roomMembers[i].map((_, member) => ipToString(deskAddress(i, member))).join(', '),
          ),
          modelBuilt ? 'Model built. Test the plan.' : 'Model has not been built.',
        ],
    history: () => visitorRule ? [{ title: 'Your three expected outcomes', lines: outcomes }] : [],
    choices,
    cue: () => {
      if (!layout) return n % 2 ? 'layout-b' : 'layout-a';
      if (!localGateways) return 'gateways-local';
      return visitorRule ? 'build-model' : 'policy-library';
    },
    inspect() {
      if (!modelBuilt) return {
        baseline: true,
        solved: false,
        rows: [{ label: 'Model', ok: false, detail: 'Finish the plan and build the model before testing its trips.' }],
      };
      const shape = checkModel();
      if (!shape.ok) return { baseline: false, solved: false, rows: [shape] };
      const gateways = roomMembers.map(([id], index) => {
        const trip = probe(s, id, 'R1', 4);
        const ok = !trip.interrupted && trip.result.ok && trip.result.targetIp === ipToString(gatewayAddress(index));
        return { label: roomNames[index] + ' → local router', ok, detail: ok ? 'Reply' : 'No reply from the planned gateway', trip };
      });
      const local = ping(s, classDesks[0], classDesks[1]);
      if (
        local.ok && local.trip!.transfers.some((hop) =>
          hop.kind === 'icmp' && (hop.fromDeviceId === 'R1' || hop.toDeviceId === 'R1'),
        )
      ) {
        local.ok = false;
        local.detail = 'The desks should communicate within their own room.';
      }
      const visit = page(s, 'GUEST', 'LIB', timetable)[0];
      const blocked = ping(s, 'GUEST', classDesks[0]);
      blocked.ok = !blocked.ok && !blocked.trip!.interrupted && blocked.trip!.events.some((event) =>
        event.deviceId === 'R1' && event.protocol === 'firewall' && event.action === 'acl-deny' &&
        event.srcIp === ipToString(addr(s, 'GUEST')) && event.dstIp === ipToString(addr(s, classDesks[0])) &&
        !!event.correlationId && event.reason === denyReason);
      blocked.detail = blocked.ok ? 'Stopped by the planned visitor rule' : 'Expected a stop by the visitor rule';
      const rows = [shape, local, visit, blocked, ...gateways];
      return { rows, baseline: false, solved: rows.every((row) => row.ok) };
    },
  });
}

const newsDesks = ['PC1', 'PC2', 'PC3', 'PC4'];

function surpriseRepair(variant: CaseId, n: number) {
  const s = setup('D49', variant, 'PACKET_TICKET', {
    PC1: 'Mia', PC2: 'Jo', PC3: 'Ben', PC4: 'Lina', SRV1: 'School news', S1: 'Switch', R1: 'Router',
  });
  const street = '192.168.' + (1 + n % 120) + '.';
  const newsStreet = '192.168.' + (2 + n % 120) + '.';
  const gateway = ip(street + '1');
  const newsGateway = ip(newsStreet + '1');
  const correctAddresses = newsDesks.map((_, index) => ip(street + (index + 1) * 10));
  const newspaper = 'School news · edition ' + (n + 1);
  const router = pc(s, 'R1');
  router.setIp('g0/0', gateway, 24);
  router.setIp('g0/1', newsGateway, 24);
  for (const [index, id] of newsDesks.entries()) {
    if (index >= 2) {
      createDevice(s.network, 'host', { id });
      s.network.connect('S1', id);
    }
    const host = pc(s, id);
    host.setIp('eth0', correctAddresses[index], 24);
    host.delRoute(0, 0);
    host.addRoute(0, 0, gateway);
  }
  const server = pc(s, 'SRV1');
  server.setIp('eth0', ip(newsStreet + '80'), 24);
  server.delRoute(0, 0);
  server.addRoute(0, 0, newsGateway);
  server.httpServer = { enabled: true, port: 80, body: newspaper };

  const affectedIndex = n % newsDesks.length;
  const affected = newsDesks[affectedIndex];
  const remaining = newsDesks.filter((id) => id !== affected);
  const control = remaining.splice((n + Math.floor(n / 4)) % remaining.length, 1)[0];
  if (n % 2) remaining.reverse();
  const [nearby, partner] = remaining;
  const host = pc(s, affected);
  const port = host.getInterface('eth0')!;
  const wire = port.link!;
  const switchPort = wire.other(port).name;
  const fault = ['gateway', 'wire', 'address'][(n + Math.floor(n / 4)) % 3];

  if (fault === 'gateway') {
    host.delRoute(0, 0);
    host.addRoute(0, 0, ip(street + '254'));
  } else if (fault === 'wire') {
    s.network.disconnect(wire.id);
  } else {
    host.setIp('eth0', ip('192.168.250.' + (affectedIndex + 1) * 10), 24);
  }

  const key = fault + '-' + affected;
  let initial: string[] = [];
  let changed = '';
  const change = (kind: string, label: string, action: () => void, reject: string): Change => ({
    key: kind + '-' + affected,
    label,
    reject: kind === fault ? undefined : reject,
    apply: () => {
      action();
      host.clearDynamicState();
      changed = label;
    },
  });
  const choices: Change[] = [
    change('wire', 'Reconnect ' + s.names[affected] + ' to the switch', () => {
      s.network.connect(affected, 'S1', { id: wire.id, aIface: 'eth0', bIface: switchPort });
    }, 'That cable is already in place. Compare the room address and gateway.'),
    change('address', 'Set ' + s.names[affected] + '’s address to ' + ipToString(correctAddresses[affectedIndex]), () => {
      host.setIp('eth0', correctAddresses[affectedIndex], 24);
    }, 'That desk already has the correct room address. Check its other settings.'),
    change('gateway', 'Set ' + s.names[affected] + '’s gateway to ' + ipToString(gateway), () => {
      host.delRoute(0, 0);
      host.addRoute(0, 0, gateway);
    }, 'The gateway address is already right. Check the desk’s wire and room address.'),
  ];
  const actualGateway = (id: string) => pc(s, id).staticRoutes.find((route) => route.prefix === 0)?.via;
  return investigate(s, builderMissions.D49, {
    task: 'Compare the two visits to the school news and the nearby desk trip. Repair the fault, then repeat all three checks.',
    status: () => newsDesks.map((id) =>
      s.names[id] + ' · ' + ipToString(addr(s, id)) +
      ' · Router ' + ipToString(actualGateway(id)!) +
      (pc(s, id).getInterface('eth0')!.operationalUp ? ' · cable in' : ' · cable out')),
    history: () => changed && initial.length ? [
      { title: 'First three results', lines: initial },
      { title: 'Setting changed', lines: [changed] },
    ] : [],
    choices: () => changed ? [] : choices,
    cue: () => key,
    inspect() {
      const broken = page(s, affected, 'SRV1', newspaper)[0];
      const working = page(s, control, 'SRV1', newspaper)[0];
      const local = ping(s, nearby, partner);
      const rows = [broken, working, local];
      const baseline = !broken.ok && working.ok && local.ok && !local.trip!.interrupted;
      const restored = port.operationalUp && port.ip?.addr === correctAddresses[affectedIndex] && actualGateway(affected) === gateway;
      return {
        rows,
        baseline,
        commit() {
          if (baseline && !s.revision) initial = rows.map((row) => row.label + ' · ' + row.detail);
        },
        solved: !!changed && initial.length === 3 && restored && rows.every((row) => row.ok),
      };
    },
  });
}

export function builder(id: BuilderId, variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  return id === 'D46' ? planRooms(variant, n) : surpriseRepair(variant, n);
}
