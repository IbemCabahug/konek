import { ApDevice, ipToString } from '../engine';
import { runDhcpRenew } from '../engine/dhcp';
import { addr, caseNumber, investigate, ip, page, pc, peer, ping, setup } from './investigation';
import type { Mission } from './missions';
import { cable, type CaseId, type hospitalIds, type Scene } from './scenes';

type HospitalId = (typeof hospitalIds)[number];
export const hospitalMissions: Record<HospitalId, Mission> = {
  D21: {
    lab: 'L05',
    title: 'The loose plug',
    story: 'Mia can talk to Jo. Ben cannot reach either of them. All three use the same switch.',
    prediction: 'Could just one loose plug explain both results?',
    question: 'Why check the working trip again?',
    answers: [
      {
        id: 'address',
        text: 'The other desk gives out addresses.',
        feedback: 'KONEK already gave each desk its own address.',
      },
      {
        id: 'control',
        text: 'The repair should keep the working trip working.',
        feedback: 'Yes. A trip we expect to keep working is called a control.',
      },
      {
        id: 'one',
        text: 'One reply proves everyone is connected.',
        feedback: 'The first two tests gave different results. One reply only checks one trip.',
      },
    ],
    correct: 'control',
    clues: [
      'Which trip worked?',
      'Which desk is missing a line?',
      'Connect the loose desk to the switch. Test both trips.',
    ],
    bridge: 'In the switch lab, compare the paths from different desks.',
  },
  D22: {
    lab: 'L02',
    title: 'The wrong number',
    story: 'Both plugs are in. Classroom numbers begin with 192.168.10, but Ben has 192.168.20.8.',
    prediction: 'Will the two desks reach each other as they are?',
    question: 'How did you choose a number for the desk?',
    answers: [
      {
        id: 'unique',
        text: 'Match the room and use a free ending.',
        feedback: 'On these /24 cards the first three parts match. Each desk needs its own last part.',
      },
      {
        id: 'copy',
        text: 'Copy the whole number from the other desk.',
        feedback: 'Then two desks would claim the same address.',
      },
      {
        id: 'last',
        text: 'Only the last part needs to match.',
        feedback: 'The first three parts identify this room.',
      },
    ],
    correct: 'unique',
    clues: [
      'Look at the first three parts.',
      'Find the address outside the room.',
      'Use a free last number in the room. Test both ways.',
    ],
    bridge: 'Set addresses yourself in the two-computer lab.',
  },
  D23: {
    lab: 'L12',
    title: 'Joined but waiting',
    story: 'A tablet has joined school Wi-Fi. Its address card is blank. A wired computer works.',
    prediction: 'Is joining Wi-Fi enough to send a reply?',
    question: 'What filled the blank address card?',
    answers: [
      {
        id: 'radio',
        text: 'The Wi-Fi signal.',
        feedback: 'The tablet was already joined while the card was empty.',
      },
      { id: 'desk', text: 'The wired desk shared its number.', feedback: 'The desk kept its own number.' },
      {
        id: 'lease',
        text: 'An address service lent the tablet a number.',
        feedback: 'That loan is a DHCP lease. Wi-Fi carries the request.',
      },
    ],
    correct: 'lease',
    clues: [
      'Is Wi-Fi already joined?',
      'Look at the address service and card.',
      'Turn on the service if needed, then request a number and retest.',
    ],
    bridge: 'Try joining Wi-Fi and requesting a DHCP lease in the wireless lab.',
  },
  D24: {
    lab: 'L11',
    title: 'The missing name',
    story: 'The library page opens by number. Its name, library.test, leads nowhere.',
    prediction: 'Would replacing every cable help?',
    question: 'Why did the number work before the name?',
    answers: [
      {
        id: 'wire',
        text: 'Names need a second cable.',
        feedback: 'The same line carried the page both times.',
      },
      {
        id: 'lookup',
        text: 'The name book needed the right number.',
        feedback: 'DNS looks up the address before the browser requests the page.',
      },
      {
        id: 'page',
        text: 'The page was missing.',
        feedback: 'The first request by number already showed the page.',
      },
    ],
    correct: 'lookup',
    clues: [
      'Which request worked?',
      'Compare the name book with the page number.',
      'Save the page number under its name and retest.',
    ],
    bridge: 'In the services lab, use DNS to find a page and HTTP to read it.',
  },
  D25: {
    lab: 'L23',
    title: 'Reopen the library',
    story: 'The class can reach the office. One desk has a loose cable and the library name is missing.',
    prediction: 'Will reconnecting the desk fix both problems?',
    question: 'What shows both repairs worked?',
    answers: [
      {
        id: 'both',
        text: 'Both desks reply and the page opens by name.',
        feedback: 'That checks both repairs and the trip that worked at the start.',
      },
      {
        id: 'ping',
        text: 'The loose desk replies.',
        feedback: 'That test never asked for the page by name.',
      },
      {
        id: 'office',
        text: 'The office replies.',
        feedback: 'The office could already reply before either repair.',
      },
    ],
    correct: 'both',
    clues: [
      'Which trip still works?',
      'Check a cable and a name separately.',
      'Connect the loose desk, save the page number and test everything.',
    ],
    bridge: 'Use a working desk as a control in the troubleshooting lab.',
  },
};

function deskChoices(s: Scene, desks: string[]) {
  return desks.map((id) => ({
    key: 'plug-' + id,
    label: 'Connect ' + s.names[id] + ' to the switch',
    reject: cable(s, id, 'S1') ? s.names[id] + ' is already plugged in. Keep that line working.' : undefined,
    apply: () => s.network.connect(id, 'S1'),
  }));
}

function loose(variant: CaseId, n: number) {
  const s = setup('D21', variant, 'A', { H1: 'Mia', H2: 'Jo', H3: 'Ben', S1: 'Switch' });
  peer(s, 'H3', 'S1', '192.168.10.30');
  const desks = ['H1', 'H2', 'H3'];
  const [from, good, lost] = ['123', '312', '231', '132', '321', '213'][n % 6].split('').map((x) => 'H' + x);
  s.network.disconnect(cable(s, lost, 'S1')!.id);
  return investigate(s, hospitalMissions.D21, {
    task: 'Send two tests from ' + s.names[from] + '. Get both replies without disturbing a working line.',
    status: () => desks.map((id) => s.names[id] + (cable(s, id, 'S1') ? ' — Switch' : ' · no line')),
    choices: () => (cable(s, lost, 'S1') ? [] : deskChoices(s, desks)),
    cue: () => 'plug-' + lost,
    clues: [
      'Which trip worked?',
      'Which desk is missing a line?',
      'Connect ' + s.names[lost] + ' to the switch, then test both trips.',
    ],
    inspect() {
      const rows = [ping(s, from, good), ping(s, from, lost)];
      return {
        rows,
        baseline: rows[0].ok && !rows[1].ok && !cable(s, lost, 'S1'),
        solved: rows.every((r) => r.ok) && desks.every((id) => !!cable(s, id, 'S1')),
      };
    },
  });
}

function number(variant: CaseId, n: number) {
  const s = setup('D22', variant, 'A', { H1: 'Mia', H2: 'Ben', S1: 'Switch' });
  const [good, bad] = n % 2 ? ['H2', 'H1'] : ['H1', 'H2'];
  const room = 10 + (n % 180);
  const start = '192.168.' + room + '.';
  const taken = start + '10';
  const free = start + (8 + (n % 2));
  const wrong = '192.168.' + (room + 10) + '.8';
  pc(s, good).setIp('eth0', ip(taken), 24);
  pc(s, bad).setIp('eth0', ip(wrong), 24);
  const options = [taken, free, wrong];
  return investigate(s, hospitalMissions.D22, {
    task:
      'Room ' +
      room +
      ' uses ' +
      start +
      '… Choose a number for ' +
      s.names[bad] +
      '. On a /24 card, the first three parts identify the room.',
    status: () => ['H1', 'H2'].map((id) => s.names[id] + ' · ' + ipToString(addr(s, id)) + '/24'),
    choices: () =>
      addr(s, bad) === ip(free)
        ? []
        : options.map((_, i) => {
            const address = options[(i + n) % 3];
            return {
              key: 'set-' + address,
              label: 'Use ' + address + '/24',
              reject:
                address === taken
                  ? s.names[good] + ' already uses this number.'
                  : address === wrong
                    ? 'That is still a different room.'
                    : undefined,
              apply: () => pc(s, bad).setIp('eth0', ip(address), 24),
            };
          }),
    cue: () => 'set-' + free,
    inspect() {
      const rows = [ping(s, good, bad), ping(s, bad, good)];
      const card = pc(s, bad).getInterface('eth0')!.ip!;
      return {
        rows,
        baseline: rows.every((r) => !r.ok) && card.addr === ip(wrong),
        solved:
          rows.every((r) => r.ok) &&
          card.prefix === 24 &&
          card.addr === ip(free) &&
          addr(s, good) === ip(taken),
      };
    },
  });
}

function waiting(variant: CaseId, n: number) {
  const s = setup('D23', variant, 'WIFI_LAN', {
    H1: 'Tablet',
    H2: 'Wired desk',
    AP1: 'Wi-Fi',
    SRV1: 'Address service',
    S1: 'Switch',
  });
  const client = pc(s, 'H1');
  const ap = s.network.devices.get('AP1') as ApDevice;
  client.wifiClient = { ssid: ap.ssid, passphrase: ap.wifiPassphrase };
  const radio = client.getInterface('wlan0')!;
  const service = pc(s, 'SRV1').dhcpServer!;
  service.enabled = n % 2 === 0;
  service.rangeStart += n % 120;
  service.rangeEnd = service.rangeStart + 5;
  const port = pc(s, 'SRV1').getInterface('eth0')!;
  port.up = n % 4 < 2;
  peer(s, 'H3', 'S1', '192.168.30.21');
  s.names.H3 = 'Office';
  return investigate(s, hospitalMissions.D23, {
    task: 'Keep Wi-Fi joined. Get the tablet a number and reach the wired desk.',
    status: () => [
      radio.operationalUp ? 'Wi-Fi joined' : 'Wi-Fi disconnected',
      radio.ip ? 'Tablet · ' + ipToString(radio.ip.addr) : 'Tablet · blank card',
      'Address service · ' + (service.enabled ? 'on' : 'paused') + ' · socket ' + (port.up ? 'open' : 'off'),
    ],
    choices: () =>
      client.dhcpBinding
        ? []
        : [
            {
              key: 'join',
              label: 'Join Wi-Fi again',
              reject: 'The tablet already joined. Its address card is separate.',
              apply: () => {},
            },
            ...(!port.up
              ? [
                  {
                    key: 'socket',
                    label: 'Open the service socket',
                    apply: () => {
                      port.up = true;
                    },
                  },
                ]
              : []),
            ...(!service.enabled
              ? [
                  {
                    key: 'enable',
                    label: 'Start the address service',
                    apply: () => {
                      service.enabled = true;
                    },
                  },
                ]
              : []),
            {
              key: 'request',
              label: 'Ask for an address',
              apply: () => {
                runDhcpRenew(
                  client,
                  () => {},
                  () => {},
                  'wlan0',
                );
                s.network.scheduler.advanceTo(s.network.now + 2600);
              },
            },
          ],
    cue: () => (!port.up ? 'socket' : !service.enabled ? 'enable' : 'request'),
    clues: [
      'Is Wi-Fi already joined?',
      'Check the service, its socket and the address card.',
      'Open the socket and start the service if needed. Ask for an address, then test again.',
    ],
    inspect() {
      const binding = client.dhcpBinding;
      const leased =
        !!binding &&
        binding.port === 'wlan0' &&
        binding.address === radio.ip?.addr &&
        binding.serverIp === port.ip!.addr &&
        binding.address >= service.rangeStart &&
        binding.address <= service.rangeEnd;
      const rows = [ping(s, 'H2', 'H3'), ping(s, 'H1', 'H2')];
      rows.push({ label: 'Address loan', ok: leased, detail: leased ? 'Confirmed' : 'No lease' });
      return {
        rows,
        baseline: radio.operationalUp && !radio.ip && !rows[1].ok && rows[0].ok,
        solved: radio.operationalUp && rows.every((r) => r.ok),
      };
    },
  });
}

function library(id: 'D24' | 'D25', variant: CaseId, n: number) {
  const cap = id === 'D25';
  const s = setup(id, variant, cap ? 'PACKET_TICKET' : 'SVC_WEB', {
    H1: 'Class',
    PC1: 'Mia',
    PC2: 'Jo',
    PC3: 'Ben',
    S1: 'Switch',
    R1: 'Router',
    SRV1: 'Library',
  });
  const desks = ['PC1', 'PC2', 'PC3'];
  const [from, good, lost] = ['123', '312', '231', '132', '321', '213'][n % 6].split('').map((x) => 'PC' + x);
  if (cap) {
    peer(s, 'PC3', 'S1', '192.168.1.30');
    for (const desk of desks) {
      pc(s, desk).delRoute(0, 0);
      pc(s, desk).addRoute(0, 0, ip('192.168.1.1'));
    }
    s.names[good] += ' (office)';
    s.network.disconnect(cable(s, lost, 'S1')!.id);
  }
  const source = cap ? from : 'H1';
  const name = n ? 'books' + n + '.test' : 'library.test';
  const server = pc(s, 'SRV1');
  const address = ip((cap ? '192.168.2.' : '192.168.10.') + (50 + (n % 100)));
  server.setIp('eth0', address, 24);
  pc(s, source).nameserver = address;
  const body = 'Library · ' + name;
  server.httpServer = { enabled: true, port: 80, body };
  const records = new Map<string, number>();
  server.dnsServer = { enabled: true, records };
  if (n % 2) records.set(name, address + 1);
  const loose = () => cap && !cable(s, lost, 'S1');
  return investigate(s, hospitalMissions[id], {
    task:
      'Open ' +
      name +
      ' from ' +
      s.names[source] +
      ' by number and by name.' +
      (cap ? ' Keep both desk trips working too.' : ''),
    status: () => [
      ...(cap ? desks.map((d) => s.names[d] + (cable(s, d, 'S1') ? ' — Switch' : ' · no line')) : []),
      'Page · ' + ipToString(address),
      'Name book · ' + name + ' → ' + (records.has(name) ? ipToString(records.get(name)!) : 'missing'),
    ],
    choices: () => [
      ...(loose() ? deskChoices(s, desks) : []),
      ...(records.get(name) === address ? [] : [address + (n % 2), address + 1 - (n % 2)]).map((value) => ({
        key: 'save-' + ipToString(value),
        label: 'Save ' + name + ' → ' + ipToString(value),
        reject:
          value !== address
            ? 'That number belongs to a different destination. Compare the page card.'
            : undefined,
        apply: () => records.set(name, value),
      })),
    ],
    cue: () => (loose() ? 'plug-' + lost : 'save-' + ipToString(address)),
    inspect() {
      const controls = cap ? [ping(s, from, good), ping(s, from, lost)] : [];
      const direct = page(s, source, 'SRV1', body);
      const named = page(s, source, 'SRV1', body, name);
      const rows = [...controls, ...direct, ...named];
      return {
        rows,
        baseline: direct[0].ok && !named[0].ok && (!cap || (controls[0].ok && !controls[1].ok && loose())),
        solved: rows.every((r) => r.ok) && named.length === 2 && records.get(name) === address && !loose(),
      };
    },
  });
}

export function hospital(id: HospitalId, variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  if (id === 'D24' || id === 'D25') return library(id, variant, n);
  return { D21: loose, D22: number, D23: waiting }[id](variant, n);
}
