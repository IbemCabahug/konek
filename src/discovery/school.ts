import { ApDevice, createDevice, IpDevice, ipToString, parseIp, type Network } from '../engine';
import { runDhcpRenew } from '../engine/dhcp';
import { buildBaseTopology } from '../labs/catalog';
import type { Mission } from './missions';
import { probe, type Trip } from './probe';
import type { CaseId, Scene, schoolIds } from './scenes';

export type SchoolMissionId = (typeof schoolIds)[number];

export const schoolMissions = {
  D06: {
    title: 'A site outside school',
    story: 'Two classmates can talk, but the school cannot open a page from another network.',
    prediction: 'Can classmates still talk while the path to the outside is broken?',
    question: 'Why could the classmates talk while the outside page was missing?',
    answers: [
      { id: 'local', text: 'Their messages stayed inside the school.', feedback: 'The classroom switch could still deliver local messages.' },
      { id: 'down', text: 'The whole school network was down.', feedback: 'The local reply showed that part of the network still worked.' },
      { id: 'same', text: 'The website and the classmate used the same cable.', feedback: 'The page needed to cross the outside link, while the local reply stayed inside.' },
    ],
    correct: 'local',
    clues: ['Compare a message inside the classroom with a page request.', 'The classroom switch can still deliver local messages.', 'Check the outside path. Fix the loose link and run both checks again.'],
    bridge: 'Follow a packet through a router in B02 to see how it leaves the local network.',
    lab: 'B02',
  },
  D07: {
    title: 'Wi-Fi needs an address',
    story: 'A laptop wants to talk to a classmate without a cable. The school can give it an address.',
    prediction: 'Will joining Wi-Fi alone give the laptop everything it needs?',
    question: 'What changed after the laptop asked for an address?',
    answers: [
      { id: 'wifi', text: 'It switched to a cable.', feedback: 'The laptop stayed connected through Wi-Fi.' },
      { id: 'dhcp', text: 'It got a number other computers can reply to.', feedback: 'DHCP gave the laptop an IP address after it joined Wi-Fi.' },
      { id: 'name', text: 'It renamed the classroom.', feedback: 'The Wi-Fi name stayed the same. The laptop gained its own address.' },
    ],
    correct: 'dhcp',
    clues: ['Check the Wi-Fi and address lines separately.', 'The laptop needs to join the school Wi-Fi before it can ask for an address.', 'Join the school Wi-Fi, ask for an address, then test the classmate.'],
    bridge: 'In L12, connect to an access point and request a Wi-Fi address.',
    lab: 'L12',
  },
  D08: {
    title: 'Follow the message',
    story: 'Watch a message go to someone in your room, then watch one go to the other room.',
    prediction: 'Will both messages need to pass through a router?',
    question: 'Which message needed the router?',
    answers: [
      { id: 'both', text: 'Both messages.', feedback: 'The local trip reached its destination through the classroom switch.' },
      { id: 'far', text: 'The message that crossed to the other room.', feedback: 'The two rooms use different networks, so that message crossed through a router.' },
      { id: 'none', text: 'Neither message.', feedback: 'Look for the router in the trip across rooms.' },
    ],
    correct: 'far',
    clues: ['Send both messages to compare them.', 'Read the names along each trip.', 'The router appears on the trip between networks.'],
    bridge: 'In L08, discover routers along a longer path using traceroute.',
    lab: 'L08',
  },
  D09: {
    title: 'Find the page by name',
    story: 'A school page has a number. Give it a name that a classmate can look up.',
    prediction: 'Can the page still open by its number if its name is missing?',
    question: 'What did the name lookup do?',
    answers: [
      { id: 'page', text: 'It made the page itself.', feedback: 'The page already existed and could open by address.' },
      { id: 'dns', text: 'It found the number for the page’s name.', feedback: 'DNS connects names with IP addresses. The page request then goes to that address.' },
      { id: 'wifi', text: 'It joined Wi-Fi.', feedback: 'The connection was already working when you opened the page by address.' },
    ],
    correct: 'dns',
    clues: ['Try the page’s number and name separately.', 'If the number works, the page is still there.', 'Check the name book. Save the name with the address you tested.'],
    bridge: 'In L11, set up DNS and test a website yourself.',
    lab: 'L11',
  },
  D10: {
    title: 'Get the school ready',
    story: 'The school needs a classroom connection and a library page that opens by name.',
    prediction: 'If two classmates can talk, does that prove the library page works?',
    question: 'Why test a local message, a name lookup and the page?',
    answers: [
      { id: 'different', text: 'They check different pieces of the network.', feedback: 'A local reply, a name lookup and a page request can work or fail separately.' },
      { id: 'repeat', text: 'They all check the same thing three times.', feedback: 'Different checks help you find which part needs work.' },
      { id: 'guess', text: 'They let us guess which device is fastest.', feedback: 'The checks show what reaches its destination and what comes back.' },
    ],
    correct: 'different',
    clues: ['Run all three checks and see which ones pass.', 'Check the classroom link, the path through the router and the library name.', 'Finish the missing setup, then run all checks again.'],
    bridge: 'In L21, use these checks to set up wired and Wi-Fi devices in an office.',
    lab: 'L21',
  },
} satisfies Record<SchoolMissionId, Mission & { lab: string }>;

export interface SchoolEvidence {
  label: string;
  passed: boolean;
  detail: string;
  trip?: Trip;
}

export interface SchoolResult {
  evidence: SchoolEvidence[];
  solved: boolean;
}

interface SchoolAction {
  id: string;
  label: string;
  run: () => SchoolResult;
}

interface SchoolActivity {
  task: string;
  names: Scene['names'];
  status(): string[];
  actions: SchoolAction[];
  run(key: string): SchoolResult;
}

function createActivity(task: string, names: Scene['names'], status: () => string[], actions: SchoolAction[]): SchoolActivity {
  return {
    task,
    names,
    status,
    actions,
    run(key) {
      const action = actions.find((a) => a.id === key);
      if (!action) throw new Error('Unknown Explorer action: ' + key);
      return action.run();
    },
  };
}

const ip = (address: string) => parseIp(address)!;
const device = (network: Network, id: string) => network.devices.get(id) as IpDevice;
const result = (evidence: SchoolEvidence[], solved = false): SchoolResult => ({ evidence, solved });

function sceneFor(network: Network, id: SchoolMissionId, variant: CaseId, names: Scene['names']): Scene {
  return { id, variant, names, network, goals: [], allowed: [], revision: 0 };
}

function ping(scene: Scene, from: string, to: string, label: string): SchoolEvidence {
  const trip = probe(scene, from, to);
  const passed = trip.result.ok && !trip.interrupted;
  return { label, passed, trip, detail: trip.interrupted ? 'The test stopped. Try again.' : passed ? scene.names[to] + ' replied.' : 'No reply yet.' };
}

function page(source: IpDevice, target: number, host: string, label: string): SchoolEvidence {
  let status: number | undefined;
  const error = source.httpGet(target, 80, '/', host, 3000, (response) => {
    if (response.ok) status = response.status;
  });
  if (!error) source.network.scheduler.advanceTo(source.network.now + 3100);
  return { label, passed: status === 200, detail: status === 200 ? 'The page opened.' : 'The page did not open.' };
}

function namedPage(source: IpDevice, name: string): SchoolEvidence[] {
  let address: number | undefined;
  if (source.nameserver !== null) {
    source.resolveDns(name, source.nameserver, (response) => {
      if (typeof response === 'number') address = response;
    });
    source.network.scheduler.advanceTo(source.network.now + 3100);
  }
  return [
    { label: 'Name lookup', passed: address !== undefined, detail: address === undefined ? 'The name book did not give us an address.' : name + ' points to ' + ipToString(address) + '.' },
    address === undefined
      ? { label: 'Page by name', passed: false, detail: 'No address to send the page request to.' }
      : page(source, address, name, 'Page by name'),
  ];
}

type Endpoints = [string, string, string, string];

function connection(network: Network, [a, aPort, b, bPort]: Endpoints) {
  const first = network.devices.get(a)!.getInterface(aPort)!;
  return {
    connected: () => Boolean(first.link),
    cut: () => { if (first.link) network.disconnect(first.link.id); },
    restore: () => {
      if (!first.link) network.connect(a, b, { aIface: aPort, bIface: bPort });
    },
  };
}

function outsideSite(variant: CaseId, index: number, school: string): SchoolActivity {
  const { network } = buildBaseTopology('NAT_EDGE');
  const remoteAddress = ip('198.51.100.50');
  const peer = createDevice(network, 'host', { id: 'H2' }) as IpDevice;
  peer.setIp('eth0', ip('192.168.10.' + (40 + index % 100)), 24);
  createDevice(network, 'switch', { id: 'S1' });
  connection(network, ['H1', 'eth0', 'R1', 'g0/0']).cut();
  network.connect('H1', 'S1');
  network.connect('H2', 'S1');
  network.connect('S1', 'R1', { bIface: 'g0/0' });
  device(network, 'ISP').addRoute(ip('192.168.10.0'), 24, ip('203.0.113.1'));
  const outsideEdge: Endpoints = index % 2 ? ['ISP', 'g0/1', 'SRV1', 'eth0'] : ['R1', 'g0/1', 'ISP', 'g0/0'];
  const outside = connection(network, outsideEdge);
  outside.cut();
  const names = { H1: 'Class computer', H2: 'Classmate', R1: 'School router', ISP: 'Outside router', S1: 'Switch', SRV1: 'Outside site' };
  const scene = sceneFor(network, 'D06', variant, names);
  let compared = false;
  return createActivity('At ' + school + ', check a classmate and the outside page. Keep the classroom connected.', names,
    () => ['Classroom path is connected.', names[outsideEdge[0] as keyof typeof names] + ' to ' + names[outsideEdge[2] as keyof typeof names] + (outside.connected() ? ' is connected.' : ' has a loose cable.')], [
      { id: 'compare', label: 'Test the classmate and page', run: () => {
        const local = ping(scene, 'H1', 'H2', 'Classmate');
        const remote = page(device(network, 'H1'), remoteAddress, 'outside.test', 'Outside page');
        compared ||= local.passed && !remote.passed;
        return result([local, remote], compared && local.passed && remote.passed);
      } },
      { id: 'repair', label: 'Reconnect the outside cable', run: () => {
        if (!compared) return result([{ label: 'Outside cable', passed: false, detail: 'Test the classmate and the outside page first. Find out which one still works.' }]);
        outside.restore();
        return result([{ label: 'Outside cable', passed: true, detail: 'The cable is connected. Try both tests again.' }]);
      } },
    ]);
}

function wireless(variant: CaseId, index: number, school: string): SchoolActivity {
  const { network } = buildBaseTopology('WIFI_LAN');
  const laptop = device(network, 'H1');
  const iface = laptop.getInterface('wlan0')!;
  const radio = network.devices.get('AP1') as ApDevice;
  const addressService = device(network, 'SRV1').dhcpServer!;
  const ssid = school.replaceAll(' ', '-') + '-WiFi';
  radio.ssid = ssid;
  const names = { H1: 'Laptop', AP1: 'Wi-Fi access point', H2: 'Classmate', S1: 'Switch', SRV1: 'Address service' };
  const scene = sceneFor(network, 'D07', variant, names);
  addressService.enabled = index % 4 !== 3;
  addressService.rangeStart = ip('192.168.30.' + (50 + index % 150));
  addressService.rangeEnd = addressService.rangeStart + 10;
  if (index % 2) laptop.wifiClient = { ssid, passphrase: radio.wifiPassphrase };
  return createActivity('At ' + school + ', get the laptop ready to reach a classmate.', names,
    () => [
      iface.operationalUp ? 'Wi-Fi joined.' : 'Wi-Fi disconnected.',
      iface.ip ? 'Laptop address ' + ipToString(iface.ip.addr) : 'Laptop has no address.',
      addressService.enabled ? 'Address service is on.' : 'Address service is off.',
    ], [
      { id: 'join', label: 'Join ' + ssid, run: () => {
        laptop.wifiClient = { ssid, passphrase: radio.wifiPassphrase };
        return result([{ label: 'Wi-Fi', passed: iface.operationalUp, detail: iface.operationalUp ? 'The laptop joined the school Wi-Fi.' : 'The laptop could not join.' }]);
      } },
      { id: 'request', label: 'Ask for an address', run: () => {
        runDhcpRenew(laptop, () => {}, () => {}, 'wlan0');
        network.scheduler.advanceTo(network.now + 2600);
        let detail = 'No address arrived. Check whether the laptop joined Wi-Fi.';
        if (iface.ip) detail = 'The address service gave the laptop ' + ipToString(iface.ip.addr) + '.';
        else if (iface.operationalUp) detail = 'Wi-Fi is connected. Check the address service.';
        return result([{ label: 'Address request', passed: Boolean(iface.ip), detail }]);
      } },
      ...(index % 4 === 3 ? [{ id: 'enable-address-service', label: 'Turn on the address service', run: () => {
        addressService.enabled = true;
        return result([{ label: 'Address service', passed: true, detail: 'The service is ready to give the laptop an address.' }]);
      } }] : []),
      { id: 'test', label: 'Test the classmate', run: () => {
        const check = ping(scene, 'H1', 'H2', 'Classmate');
        return result([check], check.passed && Boolean(laptop.dhcpBinding));
      } },
    ]);
}

function journey(variant: CaseId, index: number, school: string): SchoolActivity {
  const { network } = buildBaseTopology('B');
  const localRoom = index % 2 ? '2' : '1';
  const remoteRoom = localRoom === '1' ? '2' : '1';
  const from = 'H' + localRoom;
  const far = 'H' + remoteRoom;
  const local = createDevice(network, 'host', { id: 'H3' }) as IpDevice;
  local.setIp('eth0', ip('192.168.' + localRoom + '0.' + (30 + index % 90)), 24);
  network.connect('H3', 'S' + localRoom);
  const names = { H1: 'Art room computer', H2: 'Music room computer', H3: 'Classmate', S1: 'Art room switch', S2: 'Music room switch', R1: 'Router' };
  const scene = sceneFor(network, 'D08', variant, names);
  let localPassed = false;
  let remotePassed = false;
  return createActivity('At ' + school + ', send from the ' + (localRoom === '1' ? 'art room' : 'music room') + ' and compare the trips.', names,
    () => ['One journey stays in the room. The other crosses to a different room.'], [
      { id: 'local', label: 'Send inside this room', run: () => {
        const check = ping(scene, from, 'H3', 'Same room trip');
        localPassed = check.passed;
        return result([check], localPassed && remotePassed);
      } },
      { id: 'remote', label: 'Send to the other room', run: () => {
        const check = ping(scene, from, far, 'Across rooms trip');
        remotePassed = check.passed && Boolean(check.trip?.transfers.some((hop) => hop.kind === 'icmp' && hop.fromDeviceId === 'R1'));
        return result([check], localPassed && remotePassed);
      } },
    ]);
}

function nameBook(_variant: CaseId, index: number, school: string): SchoolActivity {
  const { network } = buildBaseTopology('SVC_WEB');
  const source = device(network, 'H1');
  const server = device(network, 'SRV1');
  const address = ip('192.168.10.' + (50 + index % 100));
  server.setIp('eth0', address, 24);
  source.nameserver = address;
  server.httpServer!.enabled = true;
  const records = server.dnsServer!.records;
  const name = school.replaceAll(' ', '-').toLowerCase() + '.test';
  if (index % 2) records.set(name, ip('192.168.10.250'));
  const names = { H1: 'Class computer', SRV1: 'School site', S1: 'Switch' };
  let direct = false;
  return createActivity('Find the page at ' + school + ' by its address and by its name.', names,
    () => ['Page address ' + ipToString(address), 'Page name ' + name, 'Name book entry ' + (records.has(name) ? ipToString(records.get(name)!) : 'missing')], [
      { id: 'direct', label: 'Open by address', run: () => {
        const check = page(source, address, ipToString(address), 'Page by address');
        direct = check.passed;
        return result([check]);
      } },
      { id: 'named', label: 'Look up the name and open the page', run: () => {
        const checks = namedPage(source, name);
        return result(checks, direct && checks.every((check) => check.passed));
      } },
      { id: 'add-name', label: 'Save the page address in the name book', run: () => {
        records.set(name, address);
        return result([{ label: 'Name book', passed: true, detail: 'Saved ' + name + ' with ' + ipToString(address) + '.' }]);
      } },
    ]);
}

function capstone(variant: CaseId, index: number, school: string): SchoolActivity {
  const { network } = buildBaseTopology('SOHO_HYBRID');
  const source = device(network, 'LAPTOP1');
  const server = device(network, 'SRV1');
  const names = { LAPTOP1: 'Laptop', PC1: 'Classmate', AP1: 'Wi-Fi access point', S1: 'Switch', R1: 'Router', SRV1: 'Library site' };
  const scene = sceneFor(network, 'D10', variant, names);
  const classCable = connection(network, ['PC1', 'eth0', 'S1', 'p2']);
  const libraryCable = connection(network, ['R1', 'g0/1', 'SRV1', 'eth0']);
  const records = server.dnsServer!.records;
  const address = server.getInterface('eth0')!.ip!.addr;
  const name = school.replaceAll(' ', '-').toLowerCase() + '-library.test';
  if (index % 3 !== 1) classCable.cut();
  if (index % 3 !== 2) libraryCable.cut();
  if (index % 3 === 1) records.set(name, address);
  return createActivity('At ' + school + ', connect the classroom and open ' + name + ' from the laptop.', names,
    () => ['Classmate cable ' + (classCable.connected() ? 'connected' : 'loose'), 'Library cable ' + (libraryCable.connected() ? 'connected' : 'loose'), 'Library name ' + (records.has(name) ? 'saved' : 'missing')], [
      { id: 'check', label: 'Test all three checks', run: () => {
        const checks = [ping(scene, 'LAPTOP1', 'PC1', 'Classmate'), ...namedPage(source, name)];
        return result(checks, checks.every((check) => check.passed));
      } },
      { id: 'wire-class', label: 'Connect classmate to switch', run: () => {
        classCable.restore();
        return result([{ label: 'Classmate cable', passed: true, detail: 'The classmate is wired to the switch.' }]);
      } },
      { id: 'wire-route', label: 'Connect library to router', run: () => {
        libraryCable.restore();
        return result([{ label: 'Library cable', passed: true, detail: 'The library is wired to the router.' }]);
      } },
      { id: 'school-name', label: 'Save library name', run: () => {
        records.set(name, address);
        return result([{ label: 'Library name', passed: true, detail: 'The name book now has the library address.' }]);
      } },
    ]);
}

export function buildSchoolActivity(id: SchoolMissionId, variant: CaseId, variation: number): SchoolActivity {
  const index = { guided: 0, a: 1, b: 2, review: 3 }[variant] + (variant === 'guided' ? 0 : variation * 4);
  const building = ['Oak School', 'Maple School', 'Cedar School', 'Pine School'][index % 4];
  const school = index < 4 ? building : building + ' Annex ' + (Math.floor(index / 4) + 1);
  const build = { D06: outsideSite, D07: wireless, D08: journey, D09: nameBook, D10: capstone }[id];
  return build(variant, index, school);
}
