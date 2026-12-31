import { ipToString } from '../engine';
import {
  addr,
  caseNumber,
  investigate,
  ip,
  pc,
  peer,
  ping,
  setup,
  type Change,
  type Row,
} from './investigation';
import type { Mission } from './missions';
import type { CaseId, Scene } from './scenes';

type Id = 'D31' | 'D32' | 'D33';
export const communityMissions: Record<Id, Mission> = {
  D31: {
    title: 'Leaving the room',
    lab: 'L03',
    story: 'A desk can reach its neighbor, but it has no directions to the other school.',
    prediction: 'Does a nearby message have to go through a router?',
    question: 'Why did the desk need a local router?',
    answers: [
      {
        id: 'all',
        text: 'It carries every message in the room.',
        feedback: 'The neighbor replied even before the desk had a way out.',
      },
      {
        id: 'exit',
        text: 'It takes messages bound for other networks.',
        feedback: 'The local router is the default gateway. The neighbor stays on the local switch.',
      },
      {
        id: 'far',
        text: 'It gives the far school a new address.',
        feedback: 'The destination kept its address. Only our first stop changed.',
      },
    ],
    correct: 'exit',
    clues: [
      'Which trip can stay nearby?',
      'The first stop must be reachable in your own room.',
      'Choose the local router’s address and test both trips.',
    ],
    bridge: 'In L03, set the gateway that takes a message out of its room.',
  },
  D32: {
    title: 'The way back',
    lab: 'L04',
    story: 'A letter made it to the far school. The reply stopped at the second router.',
    prediction: 'Can the outgoing trip work without a way home?',
    question: 'What does one complete round trip need?',
    answers: [
      {
        id: 'send',
        text: 'Only the sender needs directions.',
        feedback: 'The far desk has to send its reply back too.',
      },
      { id: 'wire', text: 'A different cable for replies.', feedback: 'Both directions used the same link.' },
      {
        id: 'both',
        text: 'Directions to the far school and back.',
        feedback:
          'Each router needs a route toward the destination it sees. We supplied a fixed, or static, route.',
      },
    ],
    correct: 'both',
    clues: [
      'Look for the last place the message reached.',
      'Was it the request or the reply that stopped?',
      'Give the stopped router directions through its neighbor toward the missing school.',
    ],
    bridge: 'In L04, write the return route on a router.',
  },
  D33: {
    title: 'Share directions',
    lab: 'L13',
    story: 'Two routers know their own streets. They can tell each other which streets they reach.',
    prediction: 'Can the routers learn a new way without us typing every turn?',
    question: 'How can you tell the routers learned the way?',
    answers: [
      {
        id: 'learn',
        text: 'Each table shows a route learned from its neighbor.',
        feedback:
          'RIP is the way these routers share directions. Both learned a route and the reply came back.',
      },
      {
        id: 'reply',
        text: 'One reply always proves the directions were learned.',
        feedback: 'A fixed route can also get a reply. Check how the table got the route.',
      },
      {
        id: 'local',
        text: 'A desk reached a nearby friend.',
        feedback: 'The nearby test never needed the other router.',
      },
    ],
    correct: 'learn',
    clues: [
      'Which table still has a blank?',
      'Both routers must share directions.',
      'Turn on sharing at each silent router. Give them time, then test again.',
    ],
    bridge: 'Watch routes appear in the RIP lab.',
  },
};

const routers = ['R1', 'R2'];
function forward(s: Scene, row: Row, router: string, from: string, to: string) {
  return row.trip!.events.some(
    (e) =>
      e.action === 'forward' &&
      e.deviceId === router &&
      e.srcIp === ipToString(addr(s, from)) &&
      e.dstIp === ipToString(addr(s, to)),
  );
}
export function communities(id: Id, variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  const exit = id === 'D31',
    sharing = id === 'D33';
  const s = setup(id, variant, exit ? 'B' : 'C', {
    H1: 'North desk',
    H2: 'East desk',
    S1: 'North switch',
    S2: 'East switch',
    H3: 'Neighbor',
    R1: exit ? 'Room router' : 'North router',
    R2: 'East router',
  });
  const side = id === 'D32' ? Math.floor(n / 2) % 2 : n % 2,
    [from, to] = side ? ['H2', 'H1'] : ['H1', 'H2'];
  const nets = [10 + (n % 80), 20 + (n % 80)].map((i) => '192.168.' + i + '.');
  const gateway = n ? 100 + (n % 100) : 1;
  for (const i of [0, 1]) {
    const router = pc(s, exit ? 'R1' : routers[i]);
    if (!exit) router.delRoute(ip('192.168.' + (i ? 10 : 20) + '.0'), 24);
    router.setIp('g0/' + i, ip(nets[i] + gateway), 24);
    const h = pc(s, 'H' + (i + 1));
    h.delRoute(0, 0);
    h.setIp('eth0', ip(nets[i] + (i + 1) * 10), 24);
    if (!exit || i !== side) h.addRoute(0, 0, ip(nets[i] + gateway));
  }
  peer(s, 'H3', 'S' + (side + 1), nets[side] + '30');
  const across = (i: number) => ip('10.0.0.' + (2 - i));
  const dest = (i: number) => ip(nets[1 - i] + '0');
  const link = (i: number) => pc(s, routers[i]).addRoute(dest(i), 24, across(i));
  const outbound = n % 4 === 1 || n % 4 === 2;
  const broken = outbound ? side : 1 - side;
  const active = n % 4 === 0 ? -1 : side;
  if (id === 'D32') link(1 - broken);
  if (sharing && active !== -1) pc(s, routers[active]).enableRip(true);
  const source = pc(s, from);
  const door = ip(nets[side] + gateway);
  const route = (i: number) => pc(s, routers[i]).lookupRoute(dest(i) + 10);
  const routeLine = (i: number) => {
    const r = route(i);
    return (
      s.names[routers[i]] +
      ' → ' +
      nets[1 - i] +
      '0/24 · ' +
      (r?.via
        ? (r.kind === 'rip' ? 'learned by RIP' : r.kind) + ' via ' + ipToString(r.via)
        : 'no directions')
    );
  };
  const target = () =>
    exit
      ? 'door-' + ipToString(door)
      : sharing
        ? 'share-' + routers.find((r) => !pc(s, r).ripEnabled)
        : 'route-' + routers[broken];
  const task = exit
    ? 'From ' +
      s.names[from] +
      ', reach the neighbor and ' +
      s.names[to] +
      '. Pick a first stop for trips out of the room.'
    : sharing
      ? 'Help both routers learn the other school’s network. Check both tables and get a reply.'
      : 'Send from ' +
        s.names[from] +
        ' to ' +
        s.names[to] +
        '. Find where the message stops and repair that direction.';
  function choices(): Change[] {
    if (exit) {
      if (source.lookupRoute(addr(s, to))?.via === door) return [];
      const options = [addr(s, 'H3'), door, ip(nets[1 - side] + gateway)];
      return options.map((_, i) => {
        const value = options[(i + n) % 3];
        return {
          key: value === options[2] ? 'outside' : 'door-' + ipToString(value),
          label: 'First stop · ' + ipToString(value),
          reject:
            value === door
              ? undefined
              : value === options[0]
                ? 'That is a desk. It cannot forward messages.'
                : 'That door is in the far room. Choose a first stop you can reach.',
          apply: () => source.addRoute(0, 0, value),
        };
      });
    }
    if (sharing) {
      const silent = routers.filter((r) => !pc(s, r).ripEnabled);
      if (!silent.length) return [];
      return [
        ...silent.map((r) => ({
          key: 'share-' + r,
          label: 'Share directions at ' + s.names[r],
          apply: () => {
            pc(s, r).enableRip(true);
            s.network.scheduler.advanceTo(s.network.now + 4500);
          },
        })),
        {
          key: 'fixed',
          label: 'Give one router a fixed direction',
          reject: 'The routers need to learn from each other. A fixed route would hide a missing lesson.',
          apply: () => {},
        },
      ];
    }
    return route(broken)
      ? []
      : routers.map((r, i) => ({
          key: 'route-' + r,
          label:
            'At ' +
            s.names[r] +
            ', send trips to ' +
            s.names['H' + (2 - i)] +
            ' via ' +
            s.names[routers[1 - i]],
          reject:
            i === broken
              ? undefined
              : 'That router already knows the way to the other school. Look at the stopped trip.',
          apply: () => link(i),
        }));
  }
  return investigate(s, communityMissions[id], {
    task,
    choices,
    cue: target,
    status: () =>
      exit
        ? [
            'Desk · ' + ipToString(addr(s, from)) + '/24',
            'Local router · ' + ipToString(door),
            'Far router door · ' + nets[1 - side] + gateway,
            'First stop · ' + (source.lookupRoute(addr(s, to))?.via === door ? ipToString(door) : 'missing'),
          ]
        : routers.map(
            (r, i) => routeLine(i) + (sharing ? ' · ' + (pc(s, r).ripEnabled ? 'sharing' : 'silent') : ''),
          ),
    inspect() {
      const local = ping(s, from, 'H3');
      const remote = ping(s, from, to);
      const rows = [local, remote];
      const nearby =
        local.ok && !local.trip!.transfers.some((t) => t.kind === 'icmp' && routers.includes(t.fromDeviceId));
      const routed = (exit ? ['R1'] : routers).every(
        (r) => forward(s, remote, r, from, to) && forward(s, remote, r, to, from),
      );
      if (remote.ok && routed)
        remote.detail =
          'Reply via ' +
          (exit ? 'room router' : s.names[routers[side]] + ' and ' + s.names[routers[1 - side]]);
      if (exit)
        return {
          rows,
          baseline: nearby && !remote.ok && !source.lookupRoute(addr(s, to)),
          solved: nearby && remote.ok && routed && source.lookupRoute(addr(s, to))?.via === door,
        };
      if (sharing) {
        const learned = [0, 1].map((i) => {
          const r = route(i);
          return (
            r?.kind === 'rip' &&
            r.dest === dest(i) &&
            r.prefix === 24 &&
            r.via === across(i) &&
            pc(s, routers[i]).ripEnabled
          );
        });
        return {
          rows,
          baseline: nearby && !remote.ok && !learned.every(Boolean),
          solved: nearby && remote.ok && routed && learned.every(Boolean),
        };
      }
      const arrived = remote.trip!.transfers.some((t) => t.kind === 'icmp' && t.toDeviceId === to);
      const miss = remote.trip!.events.find(
        (e) =>
          e.deviceId === routers[broken] &&
          e.action === 'route-miss' &&
          e.srcIp === ipToString(addr(s, outbound ? from : to)) &&
          e.dstIp === ipToString(addr(s, outbound ? to : from)),
      );
      if (miss)
        remote.detail =
          (arrived ? 'Request arrived. Reply stopped' : 'Request stopped') + ' at ' + s.names[miss.deviceId];
      return {
        rows,
        baseline: nearby && !remote.ok && !!miss && arrived !== outbound,
        solved:
          nearby &&
          remote.ok &&
          routed &&
          [0, 1].every((i) => route(i)?.kind === 'static' && route(i)?.via === across(i)),
      };
    },
  });
}
