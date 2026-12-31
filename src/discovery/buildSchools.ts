import { ApDevice, createDevice, ipToString, type Link } from '../engine';
import { runDhcpRenew } from '../engine/dhcp';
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
} from './investigation';
import type { Mission } from './missions';
import { cable, type CaseId, type Scene } from './scenes';
import type { Trip } from './probe';

type SchoolBuildId = 'D47' | 'D48';

export const schoolBuildMissions: Record<SchoolBuildId, Mission> = {
  D47: {
    lab: 'L21',
    title: 'Build the school',
    story: 'A wired computer and a tablet need the same library page. The tablet can join the school Wi-Fi.',
    prediction: 'Can both devices open the same page even if they connect different ways?',
    question: 'What did both devices need to open the same library page?',
    answers: [
      {
        id: 'wire',
        text: 'An Ethernet cable to each device.',
        feedback: 'The wired desk used a cable. The other device joined Wi-Fi and asked for an address.',
      },
      {
        id: 'different',
        text: 'A separate copy of the library for each device.',
        feedback: 'Both requests reached the same library server.',
      },
      {
        id: 'shared',
        text: 'A working connection, its own address and the library’s page name.',
        feedback:
          'The connection carries messages. An address loan gets the wireless device ready, and the name book tells both devices where the page is.',
      },
    ],
    correct: 'shared',
    clues: [
      'Compare the cable and the Wi-Fi connection.',
      'The wireless device needs its own address after joining.',
      'Connect the wired desk, join Wi-Fi, ask for an address and test both page visits.',
    ],
    bridge: 'Build the wired and wireless paths in the office network lab.',
  },
  D48: {
    lab: 'L22',
    title: 'Connect a branch',
    story: 'The branch can reach its own desks. A school on the other side of the link has a library page.',
    prediction: 'Will a working trip inside the branch prove that the library can reply?',
    question: 'What showed the two schools had a way there and back?',
    answers: [
      {
        id: 'both-ways',
        text: 'The local trips still worked, both cross-school tests replied, and the page opened by name.',
        feedback:
          'The two routers need directions for the request and the reply. The local trips are comparisons.',
      },
      {
        id: 'local',
        text: 'The desks in one school could talk.',
        feedback: 'Those trips worked before joining the schools. They stay inside one school.',
      },
      {
        id: 'cable',
        text: 'The cable between the schools was plugged in.',
        feedback: 'A cable gives the routers a link. Both routers still need directions to the other school.',
      },
    ],
    correct: 'both-ways',
    clues: [
      'Compare the local replies with the trips across schools.',
      'After joining the link, see which request arrives without a reply.',
      'Give the router missing directions, then test both ways and open the named page.',
    ],
    bridge: 'Check the wired path and routing directions in the branch office lab.',
  },
};

function hasRoundTrip(transfers: Trip['transfers'], link: Link, kind: 'tcp' | 'icmp') {
  return [link.a.device.id, link.b.device.id].every((device) =>
    transfers.some((hop) => hop.kind === kind && hop.linkId === link.id && hop.fromDeviceId === device),
  );
}

function namedVisit(
  scene: Scene,
  from: string,
  server: string,
  name: string,
  body: string,
  path: (Link | undefined)[],
) {
  const rows = page(scene, from, server, body, name);
  rows[0].label = scene.names[from] + ' · Look up ' + name;
  const response = rows[1];
  const tcp = response?.replay;
  const reached =
    rows.length === 2 &&
    rows.every((row) => row.ok) &&
    pc(scene, from).nameserver === addr(scene, server) &&
    !!tcp &&
    path.every((link) => !!link && hasRoundTrip(tcp.transfers, link, 'tcp'));
  return { rows, reached };
}

function school(variant: CaseId, index: number) {
  const [wired, wireless] = index % 2 ? ['LAPTOP1', 'PC1'] : ['PC1', 'LAPTOP1'];
  const scene = setup('D47', variant, 'SOHO_HYBRID', {
    [wired]: 'Wired computer',
    [wireless]: index % 2 ? 'School laptop' : 'Tablet',
    AP1: 'Wi-Fi access point',
    S1: 'Class switch',
    R1: 'School router',
    SRV1: 'Library',
    CHECK: 'Office desk',
  });
  const { network } = scene;
  network.disconnect(cable(scene, 'PC1', 'S1')!.id);
  network.disconnect(cable(scene, 'LAPTOP1', 'AP1')!.id);
  const wiredDesk = pc(scene, wired);
  const mobile = pc(scene, wireless);
  const router = pc(scene, 'R1');
  const accessPoint = network.devices.get('AP1') as ApDevice;
  const server = pc(scene, 'SRV1');
  const wirelessPort = mobile.getInterface('wlan0')!;
  const gateway = ip('192.168.10.1');
  const dns = addr(scene, 'SRV1');
  const name = index ? 'school-library-' + index + '.test' : 'library.test';
  const body = 'Reading list · ' + name;
  server.dnsServer = { enabled: true, records: new Map([[name, dns]]) };
  server.httpServer = { enabled: true, port: 80, body };
  for (const desk of [wiredDesk, mobile]) {
    desk.delRoute(0, 0);
    desk.setIp('eth0', null);
    desk.setIp('wlan0', null);
    desk.nameserver = null;
  }
  wiredDesk.setIp('eth0', ip('192.168.10.10'), 24);
  wiredDesk.addRoute(0, 0, gateway, 'eth0');
  wiredDesk.nameserver = dns;
  accessPoint.ssid = index ? 'School-' + index + '-WiFi' : 'School Wi-Fi';
  mobile.wifiClient = { ssid: '', passphrase: '' };
  const wirelessLink = network.connect(wireless, 'AP1', { aIface: 'wlan0', bIface: 'wlan1' });
  const range = ip('192.168.10.' + (50 + (index % 120)));
  const dhcp = {
    enabled: true,
    rangeStart: range,
    rangeEnd: range + 5,
    router: gateway,
    dns,
    leases: new Map<string, number>(),
  };
  router.dhcpServer = dhcp;
  createDevice(network, 'host', { id: 'CHECK' });
  network.connect('CHECK', 'S1', { aIface: 'eth0', bIface: 'p4' });
  const check = pc(scene, 'CHECK');
  check.setIp('eth0', ip('192.168.10.8'), 24);
  check.addRoute(0, 0, gateway, 'eth0');
  const leads = () => cable(scene, wired, 'S1');
  const joined = () =>
    wirelessPort.link === wirelessLink && wirelessPort.operationalUp && wirelessLink.associationStatus.ok;
  const addressLoan = () => {
    const binding = mobile.dhcpBinding;
    return (
      !!binding &&
      binding.port === 'wlan0' &&
      binding.prefix === 24 &&
      binding.serverIp === gateway &&
      binding.address === wirelessPort.ip?.addr &&
      binding.address === dhcp.leases.get(wirelessPort.mac) &&
      binding.address >= dhcp.rangeStart &&
      binding.address <= dhcp.rangeEnd &&
      binding.dns === dns
    );
  };
  function choices(): Change[] {
    const actions: Change[] = [];
    if (!leads())
      actions.push({
        key: 'wire-class',
        label: 'Connect the wired computer to the class switch',
        apply: () => {
          network.connect(wired, 'S1', { aIface: 'eth0', bIface: 'p2' });
        },
      });
    if (!joined())
      actions.push({
        key: 'join-wifi',
        label: 'Join ' + accessPoint.ssid,
        apply: () => {
          mobile.wifiClient = { ssid: accessPoint.ssid, passphrase: accessPoint.wifiPassphrase };
        },
      });
    if (joined() && !addressLoan())
      actions.push({
        key: 'lease',
        label: 'Ask for a wireless address',
        apply() {
          runDhcpRenew(
            mobile,
            () => {},
            () => {},
            'wlan0',
          );
          network.scheduler.advanceTo(network.now + 2600);
        },
      });
    return actions;
  }
  return investigate(scene, schoolBuildMissions.D47, {
    task: 'Connect both devices and open ' + name + ' from each one.',
    status: () => [
      'Wired computer · ' + (leads() ? 'plugged in' : 'unplugged'),
      scene.names[wireless] + ' · Wi-Fi ' + (joined() ? 'joined' : 'waiting to join'),
      'Wireless address · ' + (addressLoan() ? ipToString(wirelessPort.ip!.addr) : 'waiting for a loan'),
    ],
    choices,
    cue: () => choices()[0]?.key ?? '',
    inspect() {
      const control = ping(scene, 'CHECK', 'SRV1');
      const common = [cable(scene, 'S1', 'R1'), cable(scene, 'R1', 'SRV1')];
      const wiredPage = namedVisit(scene, wired, 'SRV1', name, body, [leads(), ...common]);
      const mobilePage = namedVisit(scene, wireless, 'SRV1', name, body, [
        wirelessLink,
        cable(scene, 'AP1', 'S1'),
        ...common,
      ]);
      return {
        rows: [control, ...wiredPage.rows, ...mobilePage.rows],
        baseline: control.ok && !leads() && !joined() && !wiredPage.reached && !mobilePage.reached,
        solved: control.ok && joined() && addressLoan() && wiredPage.reached && mobilePage.reached,
      };
    },
  });
}

function branch(variant: CaseId, index: number) {
  const scene = setup('D48', variant, 'BRANCH_CAP', {
    PC1: 'Branch desk',
    PARTNER: 'Branch partner',
    S1: 'Branch switch',
    FW1: 'Branch router',
    ISP: 'Main router',
    S2: 'Main switch',
    MAIN: 'Main desk',
    WEB1: 'Main partner',
  });
  const { network } = scene;
  const branchGateway = ip('192.168.10.1');
  const mainGateway = ip('203.0.113.1');
  const partner = peer(scene, 'PARTNER', 'S1', '192.168.10.12');
  partner.addRoute(0, 0, branchGateway, 'eth0');
  network.disconnect(cable(scene, 'ISP', 'WEB1')!.id);
  createDevice(network, 'switch', { id: 'S2' });
  network.connect('ISP', 'S2', { aIface: 'g0/1' });
  network.connect('WEB1', 'S2');
  const main = peer(scene, 'MAIN', 'S2', '203.0.113.11');
  main.addRoute(0, 0, mainGateway, 'eth0');
  const uplink = cable(scene, 'FW1', 'ISP')!;
  network.disconnect(uplink.id);
  const link = () => cable(scene, 'FW1', 'ISP');

  const routes = [
    {
      router: 'ISP',
      dest: ip('192.168.10.0'),
      via: ip('198.51.100.2'),
      port: 'g0/0',
      school: 'Branch school',
    },
    { router: 'FW1', dest: ip('203.0.113.0'), via: ip('198.51.100.1'), port: 'g0/1', school: 'Main school' },
  ];
  const missingIndex = [0, 1, 1, 0][index % 4];
  const missing = routes[missingIndex];
  const putRoute = ({ router, dest, via, port }: (typeof routes)[number]) =>
    pc(scene, router).addRoute(dest, 24, via, port);
  pc(scene, 'FW1').delRoute(0, 0);
  putRoute(routes[1 - missingIndex]);
  const installed = ({ router, dest, via, port }: (typeof routes)[number]) =>
    pc(scene, router).staticRoutes.some(
      (route) => route.dest === dest && route.prefix === 24 && route.via === via && route.ifaceName === port,
    );
  const service = index % 2 ? 'PARTNER' : 'WEB1';
  const visitor = index % 2 ? 'MAIN' : 'PC1';
  const name = index ? 'branch-library-' + index + '.test' : 'main-library.test';
  const body = (service === 'WEB1' ? 'Main' : 'Branch') + ' library · ' + name;
  const libraryAddress = addr(scene, service);
  pc(scene, service).dnsServer = { enabled: true, records: new Map([[name, libraryAddress]]) };
  pc(scene, service).httpServer = { enabled: true, port: 80, body };
  pc(scene, visitor).nameserver = libraryAddress;
  let comparedDirections = false;
  function choices(): Change[] {
    if (!link())
      return [
        {
          key: 'connect-branch',
          label: 'Connect the two school routers',
          apply() {
            network.connect('FW1', 'ISP', { aIface: 'g0/1', bIface: 'g0/0' });
          },
        },
      ];
    if (comparedDirections && !installed(missing))
      return [
        {
          key: 'restore-route',
          label: 'Give ' + scene.names[missing.router] + ' directions to ' + missing.school,
          apply: () => {
            putRoute(missing);
          },
        },
      ];
    return [];
  }

  function deliveredRequest(trip: Trip) {
    const from = ipToString(addr(scene, trip.from));
    const to = ipToString(addr(scene, trip.to));
    return trip.events.find(
      (event) =>
        event.deviceId === trip.to &&
        event.protocol === 'icmp' &&
        event.action === 'deliver-echo-request' &&
        event.srcIp === from &&
        event.dstIp === to,
    );
  }

  return investigate(scene, schoolBuildMissions.D48, {
    task: 'Join the schools. Check both local pairs, send both ways across the link and open ' + name + '.',
    status: () => [
      'Link between schools · ' + (link() ? 'connected' : 'unplugged'),
      ...routes.map(
        (r) =>
          scene.names[r.router] + ' · directions to ' + r.school + ' ' + (installed(r) ? 'set' : 'missing'),
      ),
      'Library site · ' + (service === 'WEB1' ? 'Main school' : 'Branch school'),
    ],
    choices,
    cue: () => choices()[0]?.key ?? '',
    inspect() {
      const locals = [ping(scene, 'PC1', 'PARTNER'), ping(scene, 'MAIN', 'WEB1')];
      const crossed = [ping(scene, 'PC1', 'MAIN'), ping(scene, 'MAIN', 'PC1')];
      const transit = link();
      const path = transit && [transit, cable(scene, 'FW1', 'S1'), cable(scene, 'ISP', 'S2')];
      const nameAndPage = namedVisit(scene, visitor, service, name, body, path ?? []);
      const localStays = locals.every(
        (row) =>
          row.ok &&
          (!transit || !row.trip!.transfers.some((hop) => hop.kind === 'icmp' && hop.linkId === transit.id)),
      );
      let sawMissingReturn = false;
      if (transit && !installed(missing) && localStays) {
        for (const row of crossed) {
          const trip = row.trip!;
          const request = deliveredRequest(trip);
          if (
            !row.ok &&
            !trip.interrupted &&
            request &&
            trip.events.some(
              (event) =>
                event.deviceId === missing.router &&
                event.action === 'route-miss' &&
                event.correlationId === request.correlationId &&
                event.srcIp === request.dstIp &&
                event.dstIp === request.srcIp,
            )
          ) {
            sawMissingReturn = true;
            row.detail = 'Message arrived · reply had no route back';
          }
        }
      }
      const bothWays =
        !!path &&
        crossed.every(
          (row) =>
            row.ok &&
            !!deliveredRequest(row.trip!) &&
            path.every((edge) => !!edge && hasRoundTrip(row.trip!.transfers, edge, 'icmp')),
        );
      return {
        rows: [...locals, ...crossed, ...nameAndPage.rows],
        commit() {
          if (sawMissingReturn) comparedDirections = true;
        },
        baseline: !transit && localStays && crossed.every((row) => !row.ok) && !nameAndPage.reached,
        solved:
          comparedDirections && localStays && bothWays && routes.every(installed) && nameAndPage.reached,
      };
    },
  });
}

export function buildSchools(id: SchoolBuildId, variant: CaseId, variation: number) {
  const index = caseNumber(variant, variation);
  return id === 'D47' ? school(variant, index) : branch(variant, index);
}
