import { createDevice } from '../engine';
import { addr, caseNumber, investigate, ip, page, pc, peer, ping, setup, type Row } from './investigation';
import type { Mission } from './missions';
import { cable, type CaseId, type Scene } from './scenes';

type DetourId = 'D34' | 'D35';
const convergenceMs = 8_000;

export const detourMissions: Record<DetourId, Mission> = {
  D34: {
    lab: 'L14',
    title: 'The detour',
    story: 'Three schools have roads between their routers. The shortest road closes during a trip.',
    prediction: 'Can the same school still reply after its shortest road closes?',
    question: 'How did the messages get through after the road closed?',
    answers: [
      {
        id: 'address',
        text: 'The destination changed its address.',
        feedback: 'We reached the same desk at the same address before and after.',
      },
      {
        id: 'detour',
        text: 'The routers learned a different next stop.',
        feedback:
          'The little detour went through a third school. OSPF updates the directions when a link changes.',
      },
      {
        id: 'road',
        text: 'The old road carried the reply.',
        feedback: 'Check the new journey. The closed link was missing from both the request and the reply.',
      },
    ],
    correct: 'detour',
    clues: [
      'Look at the first stop on the working route.',
      'Close the link you just used and find another path around the triangle.',
      'Retest and compare the first stop with the original route.',
    ],
    bridge: 'Use OSPF to learn a route and check its detour in the three-router lab.',
  },
  D35: {
    lab: 'L14',
    title: 'Three schools online',
    story:
      'North, East and West share lesson pages. One road may close. The schools want to know who can still reach each other.',
    prediction: 'Could one working school pair tell us whether the whole network recovered?',
    question: 'What evidence shows all three schools stayed connected?',
    answers: [
      {
        id: 'one',
        text: 'One pair could still talk.',
        feedback:
          'With three schools there are three different pairs. One working pair leaves two pairs unchecked.',
      },
      {
        id: 'local',
        text: 'One local desk still replied.',
        feedback:
          'That trip is a useful control. It stays at one school so it cannot check a road between schools.',
      },
      {
        id: 'pairs',
        text: 'All three pairs replied, and we checked the shared page and local trip.',
        feedback: 'The changed journey shows which link took over. The other checks show what stayed up.',
      },
    ],
    correct: 'pairs',
    clues: [
      'Compare all three pairs before closing the road.',
      'Follow the trip that originally used that road. It needs a new next stop.',
      'Retest all three pairs, the local desks and the shared lesson page.',
    ],
    bridge: 'Use the routing table in the OSPF lab to compare the short route with the detour.',
  },
};

const campuses = [
  { name: 'North', router: 'R1', port: 'g0/0', desk: 'H1', room: 10 },
  { name: 'East', router: 'R2', port: 'g0/2', desk: 'H3', room: 30 },
  { name: 'West', router: 'R3', port: 'g0/0', desk: 'H2', room: 20 },
] as const;
type Campus = (typeof campuses)[number];
type CampusPair = readonly [Campus, Campus];
const [north, east, west] = campuses;
const routes: CampusPair[] = [
  [north, west],
  [east, west],
  [north, east],
  [west, east],
  [east, north],
  [west, north],
];
const approaches: CampusPair[] = [
  [north, east],
  [north, west],
  [east, west],
];
const schoolKey = (campus: Campus) => campus.name.toLowerCase();
const switchId = (campus: Campus) => 'S' + campus.router.slice(1);
const gateway = (campus: Campus) => ip('192.168.' + campus.room + '.1');

function campusLan(scene: Scene, campus: Campus) {
  const { network } = scene;
  const sw = switchId(campus);
  scene.names[campus.router] = campus.name + ' router';
  scene.names[campus.desk] = campus.name + ' desk';
  scene.names[sw] = campus.name + ' switch';
  const direct = cable(scene, campus.desk, campus.router);
  if (direct) network.disconnect(direct.id);
  if (!network.devices.has(campus.desk)) createDevice(network, 'host', { id: campus.desk });
  createDevice(network, 'switch', { id: sw });
  pc(scene, campus.router).setIp(campus.port, gateway(campus), 24);
  pc(scene, campus.desk).setIp('eth0', ip('192.168.' + campus.room + '.10'), 24);
  network.connect(campus.desk, sw);
  network.connect(campus.router, sw, { aIface: campus.port });
  const desk = pc(scene, campus.desk);
  desk.delRoute(0, 0);
  desk.addRoute(0, 0, gateway(campus), 'eth0');
}

function learnedPath(scene: Scene, source: Campus, target: Campus) {
  const router = pc(scene, source.router);
  const route = router.lookupRoute(addr(scene, target.desk));
  const port = route && router.getInterface(route.ifaceName);
  const link = port?.link;
  if (route?.kind !== 'ospf' || route.via === null || !port || !link) return;
  const neighbor = link.other(port);
  if (neighbor.ip?.addr !== route.via) return;
  return { link: link.id, next: neighbor.device.id, via: route.via };
}

function usedLink(row: Row, link: string, from: string, to: string) {
  return row.trip?.transfers.some(
    (hop) => hop.kind === 'icmp' && hop.linkId === link && hop.fromDeviceId === from && hop.toDeviceId === to,
  );
}

export function detours(id: DetourId, variant: CaseId, variation: number) {
  const index = caseNumber(variant, variation);
  const scene = setup(id, variant, 'OSPF_TRI', {});
  const { network } = scene;
  for (const campus of campuses) campusLan(scene, campus);
  const [from, to] = routes[index % routes.length];
  const via = campuses.find((campus) => campus !== from && campus !== to)!;
  const cut = cable(scene, from.router, to.router)!;
  const alternate = cable(scene, from.router, via.router)!;
  const last = cable(scene, via.router, to.router)!;
  const open = () => network.links.has(cut.id);
  const changeKey = 'cut-' + schoolKey(from) + '-' + schoolKey(to);
  peer(scene, 'LOCAL', switchId(via), '192.168.' + via.room + '.99');
  scene.names.LOCAL = via.name + ' partner';
  const uplink = cable(scene, to.router, switchId(to))!;
  const joined = () => !!cable(scene, to.router, switchId(to));
  const service = campuses[[2, 0, 1, 0][index % 4]];
  const body = service.name + ' lesson page';
  if (id === 'D35') {
    pc(scene, service.desk).httpServer = { enabled: true, port: 80, body };
    network.disconnect(uplink.id);
  }
  for (const [i, campus] of campuses.entries()) {
    const router = pc(scene, campus.router);
    router.ospfRouterId = Array(4)
      .fill(i + 1)
      .join('.');
    router.enableOspf(true);
  }
  network.scheduler.advanceTo(network.now + convergenceMs);

  let initial: ReturnType<typeof learnedPath>;
  return investigate(scene, detourMissions[id], {
    task:
      (id === 'D35' ? 'Connect the campus and test every school pair. ' : '') +
      'Check the route from ' +
      from.name +
      ' to ' +
      to.name +
      '. Close that road and compare the journeys.' +
      (id === 'D35' ? ' Recheck every school pair and the ' + service.name + ' lesson page.' : ''),
    status: () => [
      ...approaches.map(([a, b]) => {
        const connected = !!cable(scene, a.router, b.router);
        return a.name + ' ↔ ' + b.name + ' · road ' + (connected ? 'open' : 'closed');
      }),
      ...(id === 'D35' ? [to.name + ' campus · ' + (joined() ? 'connected' : 'needs its router link')] : []),
    ],
    choices: () => {
      if (id === 'D35' && !joined()) {
        return [
          {
            key: 'join-campus',
            label: 'Connect ' + to.name + ' campus to its router',
            apply() {
              network.connect(uplink.a.device.id, uplink.b.device.id, {
                aIface: uplink.a.name,
                bIface: uplink.b.name,
              });
              network.scheduler.advanceTo(network.now + convergenceMs);
            },
          },
        ];
      }
      if (!open() || !initial) return [];
      return [
        {
          key: changeKey,
          label: 'Close the road from ' + from.name + ' to ' + to.name,
          apply() {
            network.disconnect(cut.id);
            network.scheduler.advanceTo(network.now + convergenceMs);
          },
        },
      ];
    },
    cue: () => (id === 'D35' && !joined() ? 'join-campus' : open() && initial ? changeKey : ''),
    clues:
      id === 'D35'
        ? [
            'Which school could not reply?',
            'Check the campus link and the next stop between the schools.',
            'Connect the campus if needed. Check all three pairs before closing the road and retesting.',
          ]
        : [
            'Which school’s router was the first stop?',
            'The ' + from.name + ' to ' + to.name + ' road is marked for closure.',
            'Close that road and test again. Compare the first stops on the two journeys.',
          ],
    inspect() {
      const affected = ping(scene, from.desk, to.desk);
      const current = learnedPath(scene, from, to);
      const direction = (path: NonNullable<typeof current>) => scene.names[path.next];
      const direct =
        affected.ok &&
        current?.link === cut.id &&
        current.next === to.router &&
        usedLink(affected, cut.id, from.router, to.router) &&
        usedLink(affected, cut.id, to.router, from.router);
      const detour =
        affected.ok &&
        !!initial &&
        current?.link === alternate.id &&
        current.next === via.router &&
        initial.via !== current.via &&
        initial.next !== current.next &&
        usedLink(affected, alternate.id, from.router, via.router) &&
        usedLink(affected, last.id, via.router, to.router) &&
        usedLink(affected, last.id, to.router, via.router) &&
        usedLink(affected, alternate.id, via.router, from.router);
      if (current && affected.ok) {
        affected.detail =
          'Reply · next stop ' +
          direction(current) +
          (!open() && initial ? ' · before ' + direction(initial) : '');
      }
      const local = ping(scene, via.desk, 'LOCAL');
      const localStays =
        local.ok &&
        !!local.trip &&
        !local.trip.transfers.some(
          (hop) =>
            hop.kind === 'icmp' && (hop.fromDeviceId.startsWith('R') || hop.toDeviceId.startsWith('R')),
        );
      const otherPairs =
        id === 'D35'
          ? approaches.filter(([a, b]) => a === via || b === via).map(([a, b]) => ping(scene, a.desk, b.desk))
          : [];
      const visits =
        id === 'D35'
          ? campuses
              .filter((campus) => campus !== service)
              .flatMap((campus) => page(scene, campus.desk, service.desk, body))
          : [];
      const rows = [affected, ...otherPairs, local, ...visits];
      const allWork = localStays && rows.every((row) => row.ok);
      const baseline =
        id === 'D34'
          ? allWork && !!direct
          : !joined() &&
            !affected.ok &&
            localStays &&
            otherPairs.some((row) => row.ok) &&
            otherPairs.some((row) => !row.ok);
      return {
        rows,
        baseline,
        commit() {
          if (allWork && direct && open()) initial = current;
        },
        solved:
          allWork &&
          joined() &&
          !!detour &&
          !open() &&
          !cable(scene, from.router, to.router) &&
          rows.every((row) => !row.trip?.transfers.some((hop) => hop.linkId === cut.id)),
      };
    },
  });
}
