import { createDevice, ipToString, ipv6ToString, parseIpv6, solicitedNodeMulticast } from '../engine';
import { addr, caseNumber, investigate, pc, peer, ping, setup, type Row } from './investigation';
import { probe } from './probe';
import type { Mission } from './missions';
import { cable, type CaseId, type Scene } from './scenes';

type Id = 'D41' | 'D42' | 'D43';
export const cityMissions: Record<Id, Mission> = {
  D41: {
    title: 'Two address cards',
    lab: 'L17',
    story: 'A library has a dotted number and a longer address with colons.',
    prediction: 'Could both addresses belong to the same device?',
    question: 'What did the two replies prove?',
    answers: [
      {
        id: 'one',
        text: 'One reply tested both kinds of address.',
        feedback: 'Each test used its own address and needed its own reply.',
      },
      {
        id: 'two',
        text: 'Two different libraries answered.',
        feedback: 'Both addresses appeared on one library card.',
      },
      {
        id: 'dual',
        text: 'The same library answered each kind of message.',
        feedback: 'IPv4 uses dots. IPv6 uses colons. A device that uses both is called dual stack.',
      },
    ],
    correct: 'dual',
    clues: [
      'Read the two numbers on the library card.',
      'Look for the longer address beside the same library name.',
      'Select the library’s address with colons. Test both kinds.',
    ],
    bridge: 'Use the two address families in L17.',
  },
  D42: {
    title: 'A nearby neighbor',
    lab: 'L17',
    story: 'A desk knows the next desk’s long address. It still needs the local label for delivery.',
    prediction: 'Will it need to ask for the same label twice in a row?',
    question: 'Why was the second trip shorter?',
    answers: [
      {
        id: 'remember',
        text: 'The desk remembered the local label.',
        feedback: 'IPv6 Neighbor Discovery asks for the label and saves the answer for a while.',
      },
      {
        id: 'guess',
        text: 'The desk guessed where to send it.',
        feedback: 'It had already received the label from the neighbor.',
      },
      {
        id: 'skip',
        text: 'There was no second reply.',
        feedback: 'Both tests returned replies. Only the question about the label disappeared.',
      },
    ],
    correct: 'remember',
    clues: [
      'Which question came before the first reply?',
      'Look at the local label the neighbor sent back.',
      'Keep the saved label and run the trip again before it expires.',
    ],
    bridge: 'Watch IPv6 Neighbor Discovery in the packet view in L17.',
  },
  D43: {
    title: 'A trip across town',
    lab: 'L17',
    story: 'The nearby IPv6 trip works, but the far library sends no reply. The dotted address still works.',
    prediction: 'Should the nearby trip cross the town router?',
    question: 'What showed that the IPv6 repair worked?',
    answers: [
      {
        id: 'local',
        text: 'Only the neighbor replied.',
        feedback: 'That path stayed nearby even before the repair.',
      },
      {
        id: 'router',
        text: 'The long-address trip crossed the router and returned. The other two tests still worked.',
        feedback: 'IPv6 needs a way out and back. The router must also pass IPv6 messages along.',
      },
      {
        id: 'short',
        text: 'The dotted address worked.',
        feedback: 'That test used IPv4. It did not check the IPv6 journey.',
      },
    ],
    correct: 'router',
    clues: [
      'Compare the local trip and the two library trips.',
      'Check the long-address settings at both desks and the router.',
      'Restore the missing way out, way back or router forwarding. Retest all three trips.',
    ],
    bridge: 'In L17, let the router pass IPv6 traffic between networks.',
  },
};
const card = (s: Scene, id: string) => pc(s, id).getInterface('eth0')!;
function six(s: Scene, from: string, to: string): Row {
  const trip = probe(s, from, to, 6);
  const v6 = card(s, to).ipv6;
  const target = v6 ? ipv6ToString(v6.addr) : '';
  const ok =
    !!v6 &&
    trip.result.ok &&
    !trip.interrupted &&
    trip.result.protocol === 'ICMPv6' &&
    trip.result.targetIp === target &&
    trip.events.some((e) => e.deviceId === from && e.action === 'deliver-echo-reply' && e.srcIp === target);
  return {
    label: s.names[from] + ' → ' + s.names[to] + ' · IPv6',
    ok,
    trip,
    detail: ok ? 'Reply from ' + target : 'No IPv6 reply',
  };
}
export function city(id: Id, variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  const s = setup(id, variant, 'IPV6_DUAL', { R1: 'Town router', S1: 'Local switch' });
  const side = n % 2;
  const [from, far] = side ? ['H2', 'H1'] : ['H1', 'H2'];
  s.names[from] = side ? 'East desk' : 'West desk';
  s.names[far] = side ? 'West library' : 'East library';
  s.names.H3 = 'Neighbor ' + (n + 1);
  const router = pc(s, 'R1');
  const net = s.network;
  net.disconnect(cable(s, from, 'R1')!.id);
  createDevice(net, 'switch', { id: 'S1' });
  net.connect(from, 'S1');
  net.connect('S1', 'R1', { bIface: 'g0/' + side });
  const local = peer(s, 'H3', 'S1', '192.168.' + (side + 1) * 10 + '.30');
  const prefix = '2001:db8:' + (side + 1) + '::';
  local.setIpv6('eth0', parseIpv6(prefix + (30 + (n % 80)))!, 64);
  pc(s, far).setIpv6('eth0', parseIpv6('2001:db8:' + (2 - side) + '::' + (40 + (n % 80)))!, 64);
  router.ipv6UnicastRouting = true;
  const v6 = (h: string) => ipv6ToString(card(s, h).ipv6!.addr);
  const four = () => ({ ...ping(s, from, far), label: s.names[far] + ' · IPv4 ' + ipToString(addr(s, far)) });
  if (id === 'D41') {
    let matched = false;
    const expected = v6(far);
    const key = 'pair-' + far;
    return investigate(s, cityMissions[id], {
      task: 'Find the second address for ' + s.names[far] + '. Test its dotted address first.',
      status: () =>
        ['H1', 'H2', 'H3'].map((h) => s.names[h] + ' · ' + ipToString(addr(s, h)) + ' · ' + v6(h)),
      choices: () =>
        matched
          ? []
          : ['H1', 'H2', 'H3'].map((h) => ({
              key: 'pair-' + h,
              label: 'Match ' + v6(h),
              reject:
                h === far ? undefined : 'That address belongs to ' + s.names[h] + '. Check the library card.',
              apply: () => {
                matched = true;
              },
            })),
      cue: () => key,
      inspect() {
        const rows = [four()];
        if (matched) rows.push(six(s, from, far));
        return {
          rows,
          baseline: !matched && rows[0].ok,
          solved: matched && rows.every((r) => r.ok) && rows[1].trip!.result.targetIp === expected,
        };
      },
    });
  }
  if (id === 'D42') {
    const sender = pc(s, from);
    const neighbor = card(s, 'H3');
    const target = neighbor.ipv6!.addr;
    const labels = [neighbor.mac, card(s, from).mac, router.getInterface('g0/' + side)!.mac];
    let repeat = false;
    let savedAt: number | undefined;
    return investigate(s, cityMissions[id], {
      task:
        'Compare the first trip to ' +
        s.names.H3 +
        ' with a quick repeat. Watch for a request for the local label.',
      status: () => [
        'Neighbor · ' + v6('H3'),
        'Saved label · ' + (sender.freshNdpEntries().get(target)?.mac ?? 'none'),
      ],
      choices: () =>
        repeat
          ? []
          : labels.map((_, i) => {
              const label = labels[(i + n) % labels.length];
              return {
                key: label === neighbor.mac ? 'keep' : 'other-' + i,
                label: 'Use ' + label + ' for the next trip',
                reject:
                  label === neighbor.mac
                    ? undefined
                    : 'That label belongs to a different device. Read the neighbor’s reply.',
                apply: () => {
                  repeat = true;
                },
              };
            }),
      cue: () => 'keep',
      inspect() {
        const before = sender.freshNdpEntries().get(target);
        const row = six(s, from, 'H3');
        const trace = row.trip!.events;
        const ask = trace.find(
          (e) =>
            e.deviceId === from &&
            e.action === 'ndp-ns' &&
            e.dstIp === ipv6ToString(solicitedNodeMulticast(target)),
        );
        const answer = trace.find(
          (e) =>
            e.deviceId === 'H3' &&
            e.action === 'ndp-na' &&
            e.srcIp === v6('H3') &&
            e.srcMac === neighbor.mac &&
            e.dstIp === v6(from),
        );
        const reply = trace.find((e) => e.deviceId === from && e.action === 'deliver-echo-reply');
        const entry = sender.freshNdpEntries().get(target);
        const valid = row.ok && entry?.mac === neighbor.mac && entry.ifaceName === 'eth0';
        const cold =
          valid && !before && !!ask && !!answer && !!reply && ask.id < answer.id && answer.id < reply.id;
        const reused =
          valid &&
          !!before &&
          before.at === savedAt &&
          entry?.at === savedAt &&
          !trace.some((e) => e.protocol === 'ndp');
        if (cold) row.detail = 'Asked for a label → neighbor sent ' + neighbor.mac + ' → reply';
        if (reused) row.detail = 'Reused ' + neighbor.mac + ' → reply without asking again';
        return {
          rows: [row],
          baseline: cold,
          solved: repeat && reused,
          commit() {
            if (cold) {
              // An expired entry starts a new comparison, even after a label was chosen.
              savedAt = entry?.at;
              repeat = false;
            }
          },
        };
      },
    });
  }
  const problem = ['forward', 'return', 'out', 'return'][n % 4];
  router.ipv6UnicastRouting = problem !== 'forward';
  const endpoint = problem === 'out' ? from : far;
  const via = parseIpv6('2001:db8:' + (endpoint === 'H1' ? 1 : 2) + '::1')!;
  if (problem !== 'forward') pc(s, endpoint).delIpv6Route(0n, 0);
  const door = (h: string) => pc(s, h).ipv6StaticRoutes.some((r) => r.prefix === 0);
  const ready = () => door(from) && door(far) && router.ipv6UnicastRouting;
  const options = [
    ['out', 'Give the desk a way out'],
    ['return', 'Give the library a way back'],
    ['forward', 'Let the router pass IPv6 messages'],
  ];
  return investigate(s, cityMissions[id], {
    task:
      'From ' +
      s.names[from] +
      ', keep the neighbor and dotted-number trips working. Reach ' +
      s.names[far] +
      ' by IPv6 too.',
    status: () => [
      'Desk exit · ' + (door(from) ? 'ready' : 'missing'),
      'Library return route · ' + (door(far) ? 'ready' : 'missing'),
      'Router · IPv6 forwarding ' + (router.ipv6UnicastRouting ? 'on' : 'off'),
    ],
    choices: () =>
      ready()
        ? []
        : options.map(([key, label]) => ({
            key,
            label,
            reject:
              key === problem
                ? undefined
                : 'That part is already ready. Look for the missing direction or switch.',
            apply: () => {
              if (key === 'forward') router.ipv6UnicastRouting = true;
              else pc(s, endpoint).addIpv6Route(0n, 0, via);
            },
          })),
    cue: () => problem,
    inspect() {
      const near = six(s, from, 'H3'),
        remote = six(s, from, far),
        control = four();
      const localOnly =
        near.ok && !near.trip!.events.some((e) => e.deviceId === 'R1' && e.action === 'forward');
      const routed = [from, far].every((h) =>
        remote.trip!.events.some(
          (e) =>
            e.deviceId === 'R1' &&
            e.action === 'forward' &&
            e.protocol === 'ipv6' &&
            e.srcIp === v6(h) &&
            e.dstIp === v6(h === from ? far : from),
        ),
      );
      if (routed && remote.ok) remote.detail += ' via town router';
      return {
        rows: [near, remote, control],
        baseline: localOnly && !remote.ok && control.ok,
        solved: ready() && localOnly && remote.ok && routed && control.ok,
      };
    },
  });
}
