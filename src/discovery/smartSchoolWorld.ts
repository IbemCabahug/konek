import { createDevice, SwitchDevice } from '../engine';
import { caseNumber, investigate, pc, peer, ping, setup, type Change } from './investigation';
import type { Mission } from './missions';
import { cable, type CaseId, type Scene } from './scenes';

type ClubId = 'D26' | 'D27' | 'D28';
export const smartMissions: Record<ClubId, Mission> = {
  D26: {
    title: 'Two clubs, one switch',
    lab: 'L06',
    story: 'Art and Music share a switch. Each club wants to talk only to its own desks.',
    prediction: 'Can one switch keep the two clubs apart?',
    question: 'What showed the groups were separate?',
    answers: [
      {
        id: 'silent',
        text: 'Nobody got a reply.',
        feedback: 'A broken switch could make every desk silent.',
      },
      {
        id: 'pairs',
        text: 'Both clubs worked inside their groups, but a trip between them stopped.',
        feedback: 'Each group is a VLAN. There is no router between these VLANs.',
      },
      {
        id: 'unplug',
        text: 'A desk was unplugged.',
        feedback: 'An unplugged desk would miss its own club too.',
      },
    ],
    correct: 'pairs',
    clues: [
      'Compare the two club trips with the mixed trip.',
      'Read each desk’s club before picking a pair.',
      'Put the Art pair in its group and the Music pair in the other. Retest.',
    ],
    bridge: 'In L06, use switch ports to build two separate VLANs.',
  },
  D27: {
    title: 'The new desk',
    lab: 'L06',
    story: 'The new Art desk reaches Music but misses Art. Its cable is plugged in.',
    prediction: 'Could the switch have placed it in the wrong club?',
    question: 'What changed when the new desk moved groups?',
    answers: [
      {
        id: 'port',
        text: 'The switch socket joined the right group.',
        feedback: 'A switch socket is called a port. Its access VLAN tells the switch which group it serves.',
      },
      {
        id: 'cable',
        text: 'We added another cable.',
        feedback: 'The original cable worked for the wrong club.',
      },
      {
        id: 'stop',
        text: 'Music was turned off.',
        feedback: 'Both Music desks could still talk to each other.',
      },
    ],
    correct: 'port',
    clues: [
      'Which club hears the new desk?',
      'Match its socket number to its club.',
      'Change only the new desk’s port to its club number. Test both clubs.',
    ],
    bridge: 'Check the membership of individual switch ports in L06.',
  },
  D28: {
    title: 'One link, two floors',
    lab: 'L07',
    story:
      'Art works across floors. Music only works on each floor. Both clubs share one cable between floors.',
    prediction: 'Could the shared cable carry one club but miss the other?',
    question: 'Why inspect both ends of the shared cable?',
    answers: [
      {
        id: 'single',
        text: 'Every cable carries only one group.',
        feedback: 'After the repair both groups used the same cable.',
      },
      {
        id: 'merge',
        text: 'All desks must be in one group.',
        feedback: 'The cross-club trip still stopped after the repair.',
      },
      {
        id: 'ends',
        text: 'Both switches must let each club through.',
        feedback: 'A link carrying several groups is called a trunk. Both ends must allow the group.',
      },
    ],
    correct: 'ends',
    clues: [
      'Which club can cross floors?',
      'Compare the two lists on the shared link.',
      'Add the missing group at the end with the shorter list. Keep the other group too.',
    ],
    bridge: 'Use a tagged link to carry several VLANs in L07.',
  },
};

function switchAt(s: Scene, id: string) {
  return s.network.devices.get(id) as SwitchDevice;
}

function port(s: Scene, desk: string) {
  const card = pc(s, desk).getInterface('eth0')!;
  return card.link?.other(card);
}
function access(s: Scene, desk: string, vlan: number) {
  const p = port(s, desk);
  if (!p?.operationalUp || !(p.device instanceof SwitchDevice)) return false;
  const cfg = p.device.getPortConfig(p.name);
  return cfg.mode === 'access' && cfg.accessVlan === vlan;
}

function clubs(id: 'D26' | 'D27', variant: CaseId, n: number) {
  const s = setup(id, variant, 'VLAN_ISO', { S1: 'Club switch' });
  peer(s, 'H4', 'S1', '192.168.10.40');
  const sw = switchAt(s, 'S1');
  const desks = ['H1', 'H2', 'H3', 'H4'];
  const [a, b, c, d] = ['1234', '3412', '2413', '1324', '4321', '3142', '2143', '4213'][n % 8]
    .split('')
    .map((v) => 'H' + v);
  const art = 10 + (n % 90) * 2,
    music = art + 10;
  const target = (h: string) => ([a, b].includes(h) ? art : music);
  const club = (h: string) => (target(h) === art ? 'Art' : 'Music');
  const newcomer = id === 'D27';
  const set = (h: string, vlan: number) => sw.setAccessVlan(port(s, h)!.name, vlan);
  for (const h of desks) {
    s.names[h] = (h === a && newcomer ? 'New ' : '') + club(h) + ' desk ' + h.slice(1);
    if (newcomer) set(h, h === a ? music : target(h));
  }
  const pairKey = (one: string, two: string) => [one[1], two[1]].sort().join('');
  const next = () =>
    newcomer ? 'move-' + a : !access(s, a, art) ? 'art-' + pairKey(a, b) : 'music-' + pairKey(c, d);
  function choices(): Change[] {
    if (desks.every((h) => access(s, h, target(h)))) return [];
    if (newcomer)
      return desks.map((h) => ({
        key: 'move-' + h,
        label: 'Move ' + port(s, h)!.name + ' to ' + (sw.vlanOf(port(s, h)!.name) === music ? art : music),
        reject: h !== a ? s.names[h] + ' already belongs to its club. Check the new desk.' : undefined,
        apply: () => set(h, art),
      }));
    const group = access(s, a, art) ? music : art;
    const which = group === art ? 'art' : 'music';
    const pairs = ['12', '13', '14', '23', '24', '34'];
    return pairs.map((pair) => {
      const [x, y] = pair.split('').map((k) => 'H' + k);
      return {
        key: which + '-' + pair,
        label: 'Group ' + group + ' · desks ' + pair[0] + ' and ' + pair[1],
        reject:
          target(x) !== group || target(y) !== group
            ? 'Check the club cards. Both desks need to belong to ' + (group === art ? 'Art.' : 'Music.')
            : undefined,
        apply: () => {
          set(x, group);
          set(y, group);
        },
      };
    });
  }
  return investigate(s, smartMissions[id], {
    task:
      'Art uses group ' +
      art +
      '. Music uses ' +
      music +
      '. ' +
      (newcomer ? 'Move only the misplaced socket.' : 'Assign the Art pair first, then the Music pair.') +
      ' Keep the clubs separate.',
    status: () =>
      desks.map((h) => {
        const p = port(s, h);
        return s.names[h] + (p ? ' · ' + p.name + ' · group ' + sw.vlanOf(p.name) : ' · unplugged');
      }),
    choices,
    cue: next,
    inspect() {
      const rows = [ping(s, a, b), ping(s, c, d), ping(s, a, c)];
      const wired = desks.every((h) => port(s, h)?.operationalUp);
      const assigned = wired && desks.every((h) => access(s, h, target(h)));
      return {
        rows,
        baseline: wired && rows[0].ok !== newcomer && rows[1].ok && rows[2].ok,
        solved: assigned && rows[0].ok && rows[1].ok && !rows[2].ok,
      };
    },
  });
}

function floors(variant: CaseId, n: number) {
  const s = setup('D28', variant, 'VLAN_ISO', { S1: 'Downstairs', S2: 'Upstairs' });
  const down = switchAt(s, 'S1');
  const up = createDevice(s.network, 'switch', { id: 'S2' }) as SwitchDevice;
  for (let i = 4; i <= 6; i++) peer(s, 'H' + i, 'S2', '192.168.10.' + 10 * i);
  s.network.connect('S1', 'S2', { aIface: 'p4', bIface: 'p4' });
  const line = cable(s, 'S1', 'S2')!;
  const art = 10 + (n % 90) * 2,
    music = art + 10;
  const missing = n % 2 ? art : music;
  const end = [down, up, up, down][n % 4];
  const groups = [art, music, missing];
  const groupName = (v: number) => (v === art ? 'Art' : 'Music');
  for (const sw of [down, up]) {
    groups.forEach((v, i) => {
      const p = sw.getInterface('p' + (i + 1))!;
      sw.setAccessVlan(p.name, v);
      s.names[p.link!.other(p).device.id] = groupName(v) + ' ' + s.names[sw.id] + (i === 2 ? ' peer' : '');
    });
    sw.setPortMode('p4', 'trunk');
    sw.setTrunkAllowedVlans(
      'p4',
      [art, music].filter((v) => sw !== end || v !== missing),
    );
  }
  const allow = (sw: SwitchDevice, v: number) => sw.isVlanAllowed('p4', v);
  const newDesk = missing === art ? 'H1' : 'H2';
  const otherDesk = missing === art ? 'H4' : 'H5';
  return investigate(s, smartMissions.D28, {
    task:
      'Let both clubs cross floors on one shared link. Art is group ' + art + ' and Music is ' + music + '.',
    status: () =>
      [down, up].map(
        (sw) =>
          s.names[sw.id] +
          ' · shared link p4 allows ' +
          [art, music].filter((v) => allow(sw, v)).join(' and '),
      ),
    choices: () =>
      allow(end, missing)
        ? []
        : [down, up].flatMap((sw) =>
            [art, music].map((v) => ({
              key: sw.id + '-' + v,
              label: 'Add ' + groupName(v) + ' (' + v + ') ' + s.names[sw.id].toLowerCase(),
              reject: allow(sw, v)
                ? 'That end already carries ' + groupName(v) + '. Check the other entries.'
                : undefined,
              apply: () => sw.setTrunkAllowedVlans('p4', [art, music]),
            })),
          ),
    cue: () => end.id + '-' + missing,
    inspect() {
      const rows = [
        ping(s, 'H1', 'H4'),
        ping(s, 'H2', 'H5'),
        ping(s, newDesk, 'H3'),
        ping(s, otherDesk, 'H6'),
        ping(s, 'H1', 'H5'),
      ];
      const local = rows[2].ok && rows[3].ok && !rows[4].ok;
      const carried = [art, music].every(
        (v, i) =>
          rows[i].ok &&
          rows[i].trip!.transfers.some((t) => t.kind === 'icmp' && t.linkId === line.id) &&
          rows[i].trip!.events.some((e) => e.vlan === v) &&
          [down, up].every(
            (sw) =>
              sw.getPortConfig('p4').mode === 'trunk' &&
              allow(sw, v) &&
              groups.every((g, j) => access(s, 'H' + (j + 1 + (sw === up ? 3 : 0)), g)),
          ),
      );
      return {
        rows,
        baseline: local && rows[0].ok === (missing === music) && rows[1].ok === (missing === art),
        solved: local && carried,
      };
    },
  });
}

export function smartSchool(id: ClubId, variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  return id === 'D28' ? floors(variant, n) : clubs(id, variant, n);
}
