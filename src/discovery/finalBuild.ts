import { createDevice, ipToString, Network, networkOf } from '../engine';
import { schoolRule } from './guardians';
import { addr, caseNumber, investigate, ip, page, pc, ping, type Change, type Row } from './investigation';
import type { Mission } from './missions';
import { cable, type CaseId, type Scene } from './scenes';

export const finalMissions: Record<'D50', Mission> = {
  D50: {
    title: 'Your network, your proof',
    lab: 'L22',
    story:
      'Build a school with two rooms, a guest and a shared page. Staff also need a private page. One cable will come loose.',
    prediction: 'Can one successful trip show that the whole school works?',
    question: 'Which record proves your repair kept the school working?',
    answers: [
      {
        id: 'start',
        text: 'The tests before the cable came loose.',
        feedback: 'Those give us a comparison. They cannot show what happened after the repair.',
      },
      {
        id: 'evidence',
        text: 'The trips before, during and after the fault, including the guest rule.',
        feedback:
          'You proved what changed and what stayed safe. A missing page alone could just mean a loose cable.',
      },
      {
        id: 'map',
        text: 'The list of devices on the board.',
        feedback: 'A drawing can show a plan. It takes real simulated trips to check the paths.',
      },
    ],
    correct: 'evidence',
    clues: [
      'Which parts of your plan are on the board?',
      'Each room needs a switch and enough desks. Link them through a firewall and check both guest visits.',
      'Build both rooms, place both pages, add the guest and protect the private page. Test before the break, while broken and after the repair.',
    ],
    bridge: 'Build a branch link in L22. Use the same test, change and retest routine.',
  },
};

const rooms = ['A', 'B'] as const;
type Room = (typeof rooms)[number];
type Phase = 'building' | 'ready' | 'cut' | 'observed' | 'repaired';
const publicBody = 'Library · shared reading list';
const privateBody = 'Staff · room bookings';
export function finalBuild(id: 'D50', variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  const net = new Network();
  const names: Scene['names'] = {
    A: 'North',
    B: 'South',
    G: 'Guest',
    FW1: 'Firewall',
    PUB: 'Shared page',
    PRIV: 'Private page',
  };
  const scene: Scene = { id, variant, network: net, names, revision: 0, goals: [], allowed: [] };
  const sizes = { A: 1 + (n % 2), B: 1 + (Math.floor(n / 2) % 2) };
  const required: Room | undefined = n === 0 ? undefined : n % 2 ? 'B' : 'A';
  const broken = ['PUB', 'G', 'PRIV', 'A1'][n % 4];
  const group = (room: Room | 'G') => (room === 'A' ? 0 : room === 'B' ? 1 : 2);
  const prefix = (room: Room | 'G') => '192.168.' + (10 + (n % 60) * 3 + group(room)) + '.';
  const gateway = (room: Room | 'G') => ip(prefix(room) + '1');
  const has = (device: string) => net.devices.has(device);
  const card = (h: string) => pc(scene, h).getInterface('eth0')!;
  const desks: Record<Room, string[]> = { A: [], B: [] };
  const location: Record<string, Room> = {};
  let phase: Phase = 'building';
  let restriction: ReturnType<typeof schoolRule> | undefined;
  const log = new Map<string, string[]>();
  const snapshot = (title: string, rows: Row[], change?: string) => {
    const lines = rows.map((r) => r.label + ' · ' + r.detail);
    if (change) lines.unshift(change + ' · ' + names[broken]);
    log.set(title, lines);
  };

  // The tray connects the selected component to a free socket. Configuration
  // follows the room, so neither port numbers nor placement order are graded.
  function join(room: Room | 'G') {
    if (has('FW1') && has(room) && !cable(scene, room, 'FW1')) {
      net.connect('FW1', room, { aIface: 'g0/' + group(room) });
    }
  }
  function place(h: string, room: Room | 'G', number: number, body?: string) {
    if (!has(h)) createDevice(net, body ? 'server' : 'host', { id: h, name: names[h] });
    const host = pc(scene, h);
    if (card(h).link) net.disconnect(card(h).link!.id);
    host.delRoute(0, 0);
    host.setIp('eth0', ip(prefix(room) + number), 24);
    host.addRoute(0, 0, gateway(room), 'eth0');
    if (body) host.httpServer = { enabled: true, port: 80, body };
    if (room === 'G') join(room);
    else {
      location[h] = room;
      net.connect(h, room);
    }
  }
  function attach() {
    if (broken === 'G') join('G');
    else net.connect(broken, location[broken]);
  }
  const needs = (r: Room) => desks[r].length < sizes[r];
  const placed = () =>
    has('FW1') && has('G') && has('PUB') && has('PRIV') && rooms.every((r) => has(r) && !needs(r));
  function choices(): Change[] {
    if (phase === 'ready')
      return [
        {
          key: 'fault',
          label: 'Make one cable come loose',
          apply() {
            net.disconnect(card(broken).link!.id);
            phase = 'cut';
          },
        },
      ];
    if (phase === 'observed')
      return ['G', 'A1', 'PUB', 'PRIV'].map((h) => ({
        key: 'fix-' + h,
        label: 'Reconnect ' + names[h],
        reject: h === broken ? undefined : names[h] + ' still has a line. Check the board for a loose cable.',
        apply: () => {
          attach();
          phase = 'repaired';
        },
      }));
    if (phase !== 'building') return [];
    const actions: Change[] = [];
    if (!has('FW1'))
      actions.push({
        key: 'gate',
        label: 'Add a firewall between the rooms',
        apply() {
          createDevice(net, 'firewall', { id: 'FW1' });
          for (const room of [...rooms, 'G'] as const) {
            pc(scene, 'FW1').setIp('g0/' + group(room), gateway(room), 24);
            join(room);
          }
        },
      });
    for (const room of rooms) {
      if (!has(room)) {
        actions.push({
          key: 'room-' + room,
          label: 'Add ' + names[room] + ' switch',
          apply() {
            createDevice(net, 'switch', { id: room });
            join(room);
          },
        });
        continue;
      }
      const count = desks[room].length;
      if (count < 3)
        actions.push({
          key: 'desk-' + room,
          label: 'Add staff desk to ' + names[room],
          apply() {
            const h = room + (count + 1);
            names[h] = names[room] + ' desk ' + (count + 1);
            desks[room].push(h);
            place(h, room, 10 + count);
          },
        });
      for (const server of ['PUB', 'PRIV']) {
        const common = server === 'PUB';
        if (location[server] === room || (!common && restriction)) continue;
        actions.push({
          key: (common ? 'public-' : 'private-') + room,
          label: (has(server) ? 'Move ' : 'Place ') + names[server].toLowerCase() + ' in ' + names[room],
          apply: () => place(server, room, common ? 50 : 60, common ? publicBody : privateBody),
        });
      }
    }
    if (!has('G'))
      actions.push({
        key: 'guest',
        label: 'Add a guest on a separate line',
        apply() {
          place('G', 'G', 20);
        },
      });
    if (!restriction && has('G') && has('FW1') && has('PRIV'))
      actions.push(
        {
          key: 'rule',
          label: 'Stop guest visits to the private page',
          apply() {
            restriction = schoolRule(scene, 'G', 'PRIV');
            restriction.apply();
          },
        },
        {
          key: 'close',
          label: 'Close both pages to guests',
          reject: 'Guests need the shared page. Keep that visit open.',
          apply() {},
        },
      );
    return actions;
  }
  function cue() {
    if (phase === 'ready') return 'fault';
    if (phase === 'observed') return 'fix-' + broken;
    if (!has('FW1')) return 'gate';
    for (const r of rooms) {
      if (!has(r)) return 'room-' + r;
      if (needs(r)) return 'desk-' + r;
    }
    if (!has('G')) return 'guest';
    if (!has('PUB') || (required && location.PUB !== required)) return 'public-' + (required ?? 'A');
    if (!has('PRIV')) return 'private-B';
    return restriction ? '' : 'rule';
  }

  function validLayout() {
    const all = [...desks.A, ...desks.B, 'PUB', 'PRIV', 'G'];
    const blocks = new Set<number>();
    const used = new Set<number>();
    for (const room of [...rooms, 'G'] as const) {
      const line = cable(scene, room, 'FW1');
      if (!line) return false;
      const socket = line.a.device.id === 'FW1' ? line.a : line.b;
      if (!socket.operationalUp || socket.ip?.prefix !== 24) return false;
      const gw = socket.ip.addr;
      blocks.add(networkOf(gw, 24));
      used.add(gw);
      for (const h of all.filter((h) => (h === 'G' ? room === 'G' : location[h] === room))) {
        const host = card(h);
        if (
          !host.operationalUp ||
          host.ip?.prefix !== 24 ||
          networkOf(host.ip.addr, 24) !== networkOf(gw, 24) ||
          host.link?.other(host).device.id !== (room === 'G' ? 'FW1' : room) ||
          !pc(scene, h).staticRoutes.some((r) => r.prefix === 0 && r.via === gw) ||
          used.has(host.ip.addr)
        )
          return false;
        used.add(host.ip.addr);
      }
    }
    return blocks.size === 3 && (!required || location.PUB === required);
  }
  const status = () => {
    if (!net.devices.size) return ['Empty board · choose a device below.'];
    const describe = (h: string) =>
      names[h] + ' · ' + ipToString(addr(scene, h)) + (card(h).link ? '' : ' · loose cable');
    const lines = [has('FW1') ? 'Firewall · routes between separate networks' : 'No firewall yet'];
    for (const room of rooms)
      if (has(room)) {
        const list = Object.keys(location).filter((h) => location[h] === room);
        lines.push(
          [
            names[room] + ' switch · ' + desks[room].length + ' of ' + sizes[room] + ' required desks',
            cable(scene, room, 'FW1') ? '→ Firewall ' + prefix(room) + '1' : 'No gateway yet',
            ...list.map(describe),
          ].join('\n'),
        );
      }
    if (has('G'))
      lines.push(describe('G') + (restriction ? ' · private visit blocked by rule' : ' · no guest rule'));
    return lines;
  };
  return investigate(scene, finalMissions.D50, {
    tray: true,
    status,
    choices,
    cue,
    history: () => [...log].map(([title, lines]) => ({ title, lines })),
    task:
      'Build two staff rooms. North needs at least ' +
      sizes.A +
      ' desk' +
      (sizes.A > 1 ? 's' : '') +
      ' and South needs at least ' +
      sizes.B +
      '. Add a guest and two pages. ' +
      (required ? 'Put the shared page in ' + names[required] + '. ' : 'Place each page in either room. ') +
      'Guests may read only the shared page. Each placement adds a cable and address. Test, loosen one cable, then prove your repair.',
    inspect() {
      if (!placed())
        return {
          baseline: true,
          solved: false,
          rows: [
            {
              label: 'Build check',
              ok: false,
              detail: 'Add the missing desks, switches, firewall, guest and two pages before testing paths.',
            },
          ],
        };
      const cross = ping(scene, 'A1', 'B1');
      const routed =
        cross.ok && cross.trip!.transfers.some((t) => t.kind === 'icmp' && t.fromDeviceId === 'FW1');
      const open = page(scene, 'G', 'PUB', publicBody)[0];
      const staff = page(scene, 'B1', 'PRIV', privateBody)[0];
      const denied = (restriction ?? schoolRule(scene, 'G', 'PRIV')).check(privateBody);
      const extra = [...desks.A.slice(1), ...desks.B.slice(1)].map((h) =>
        ping(scene, h, location[h] === 'A' ? 'B1' : 'A1'),
      );
      const rows = [cross, open, staff, denied.row, ...extra];
      if (!restriction)
        rows.push({ label: 'Guest access', ok: false, detail: 'Check who can read the private page.' });
      if (required && location.PUB !== required)
        rows.push({
          label: 'Plan',
          ok: false,
          detail: 'The shared page belongs in ' + names[required] + '.',
        });
      const working =
        routed && open.ok && staff.ok && denied.denied && extra.every((r) => r.ok) && validLayout();
      const recovered =
        phase === 'repaired' && working && log.has('Before the break') && log.has('With a loose cable');
      return {
        rows,
        baseline: true,
        solved: recovered,
        commit() {
          if (phase === 'building' && working) {
            snapshot('Before the break', rows);
            phase = 'ready';
          } else if (phase === 'cut' && !card(broken).link) {
            const observed =
              broken === 'A1'
                ? !cross.ok && open.ok && staff.ok
                : broken === 'PRIV'
                  ? routed && open.ok && !staff.ok
                  : routed && !open.ok && staff.ok;
            if (observed) {
              snapshot('With a loose cable', rows, 'Disconnected');
              phase = 'observed';
            }
          } else if (recovered) snapshot('After the repair', rows, 'Reconnected');
        },
      };
    },
  });
}
