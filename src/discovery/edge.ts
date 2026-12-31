import { createDevice, ipToString, type SwitchDevice, type TraceEvent } from '../engine';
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
import { cable, type CaseId, type Scene } from './scenes';

type EdgeId = 'D38' | 'D39';

export const edgeMissions: Record<EdgeId, Mission> = {
  D38: {
    lab: 'L16',
    title: 'One outside number',
    story:
      'Two school desks want different outside pages. Their router can give both requests one public address.',
    prediction: 'Can both desks share an outside number and still get their own pages?',
    question: 'How did each page get back to the right desk?',
    answers: [
      {
        id: 'guess',
        text: 'Each page guessed which desk asked for it.',
        feedback:
          'The pages saw the same outside address. The school router kept the details for both requests.',
      },
      {
        id: 'unplug',
        text: 'One desk had to unplug so the other could use the number.',
        feedback: 'The two requests ran together. The replies reached both desks.',
      },
      {
        id: 'translate',
        text: 'The router kept track of both trips and sent each reply to its desk.',
        feedback:
          'That is network address translation, or NAT. Check the addresses on both sides of the router.',
      },
    ],
    correct: 'translate',
    clues: [
      'Compare the desk addresses with the school’s outside address.',
      'Check which address the outside router sees for each request.',
      'Let both desks share the outside address. Retest and check where both replies go.',
    ],
    bridge: 'Set up address sharing at the school router in the NAT lab.',
  },
  D39: {
    lab: 'L18',
    title: 'A reserved socket',
    story:
      'The switch has a socket reserved for the library printer. A tablet is plugged in there by mistake.',
    prediction: 'Could the switch stop the tablet and keep the other desks connected?',
    question: 'What showed the reserved socket worked?',
    answers: [
      {
        id: 'reserve',
        text: 'The spare was stopped, the nearby desk worked, and the approved device worked again.',
        feedback:
          'The switch remembered which device used the socket first. Port security limited the change to that socket.',
      },
      {
        id: 'offline',
        text: 'Every device lost its connection.',
        feedback: 'The nearby desk still reached the library server. Only the reserved socket was closed.',
      },
      {
        id: 'plug',
        text: 'The approved device was unplugged.',
        feedback:
          'A missing cable explains a failed trip. To check the rule, we plugged in a different device and saw the switch close the socket.',
      },
    ],
    correct: 'reserve',
    clues: [
      'Check which device should use the reserved socket.',
      'Compare the reserved socket with the nearby desk’s connection.',
      'After the switch stops the substitute, put back the approved device, reopen the socket and retest.',
    ],
    bridge: 'Try a one-device port security rule on a switch in the course lab.',
  },
};

const wanPort = 'g0/1';

interface Visit {
  from: string;
  to: string;
  body: string;
}

function outsideVisits(scene: Scene, visits: Visit[], wan: number) {
  const traces: TraceEvent[] = [];
  const previous = scene.network.onTrace;
  scene.network.onTrace = (event) => {
    traces.push(event);
    previous?.(event);
  };
  const completed = new Set<string>();
  try {
    for (const { from, to, body } of visits) {
      const target = addr(scene, to);
      pc(scene, from).httpGet(target, 80, '/', ipToString(target), 3000, (response) => {
        if (response.ok && response.status === 200 && response.body === body) completed.add(from);
      });
    }
    scene.network.scheduler.advanceTo(scene.network.now + 3100);
  } finally {
    scene.network.onTrace = previous;
  }

  return visits.map(({ from, to, body }) => {
    const inside = ipToString(addr(scene, from));
    const target = ipToString(addr(scene, to));
    const outside = ipToString(wan);
    const translated = traces.some(
      (event) =>
        event.deviceId === 'R1' &&
        event.action === 'nat-snat' &&
        event.iface === wanPort &&
        event.srcIp === inside &&
        event.translatedSrcIp === outside &&
        event.dstIp === target &&
        event.ipProtocol === 6 &&
        event.dstPort === 80,
    );
    const outsideSaw = (source: string) =>
      traces.some(
        (event) =>
          event.deviceId === 'ISP' &&
          event.action === 'forward' &&
          event.iface === 'g0/1' &&
          event.srcIp === source &&
          event.dstIp === target,
      );
    const served = traces.some(
      (event) =>
        event.deviceId === to &&
        event.action === 'http-200' &&
        event.srcIp === outside &&
        event.dstIp === target,
    );
    const returned = traces.some(
      (event) =>
        event.deviceId === 'R1' &&
        event.action === 'nat-reply' &&
        event.iface === wanPort &&
        event.srcIp === target &&
        event.dstIp === inside,
    );
    const untranslated = outsideSaw(inside);
    const ok = translated && outsideSaw(outside) && served && returned && completed.has(from);
    const row: Row = {
      label: scene.names[from] + ' → ' + body,
      ok,
      detail: ok
        ? 'Inside ' + inside + ' → outside ' + outside + ' · Page returned to ' + scene.names[from]
        : (untranslated ? 'Outside saw ' + inside + ' · ' : '') +
          (completed.has(from) ? 'Page opened without verified address sharing' : 'Page did not open'),
    };
    return { row, untranslated };
  });
}

function outsideNumber(variant: CaseId, index: number) {
  const scene = setup('D38', variant, 'NAT_EDGE', {
    H1: index % 2 ? 'Music desk' : 'Art desk',
    H2: index % 2 ? 'Office desk' : 'Science desk',
    S1: 'School switch',
    S2: 'Outside switch',
    R1: 'School router',
    ISP: 'Outside router',
    SRV1: 'Garden page',
    SRV2: 'Weather page',
  });
  const { network } = scene;
  const router = pc(scene, 'R1');
  const isp = pc(scene, 'ISP');
  const inside = '192.168.' + (10 + (index % 120)) + '.';
  const wanOffset = 4 * (index % 60);
  const outside = ip('203.0.113.' + (wanOffset + 1));
  const next = ip('203.0.113.' + (wanOffset + 2));
  router.setIp('g0/0', ip(inside + '1'), 24);
  router.setIp(wanPort, outside, 30);
  isp.setIp('g0/0', next, 30);
  router.delRoute(0, 0);
  router.addRoute(0, 0, next, wanPort);
  network.disconnect(cable(scene, 'H1', 'R1')!.id);
  network.disconnect(cable(scene, 'ISP', 'SRV1')!.id);
  createDevice(network, 'switch', { id: 'S1' });
  createDevice(network, 'switch', { id: 'S2' });
  network.connect('H1', 'S1');
  peer(scene, 'H2', 'S1', inside + (20 + (index % 70)));
  network.connect('R1', 'S1', { aIface: 'g0/0' });
  network.connect('ISP', 'S2', { aIface: 'g0/1' });
  network.connect('SRV1', 'S2');
  pc(scene, 'H1').setIp('eth0', ip(inside + '10'), 24);
  for (const desk of ['H1', 'H2']) {
    pc(scene, desk).delRoute(0, 0);
    pc(scene, desk).addRoute(0, 0, ip(inside + '1'), 'eth0');
  }
  const second = createDevice(network, 'server', { id: 'SRV2' });
  network.connect(second.id, 'S2');
  pc(scene, second.id).setIp('eth0', ip('198.51.100.' + (60 + (index % 90))), 24);
  pc(scene, second.id).addRoute(0, 0, ip('198.51.100.1'), 'eth0');
  for (const id of ['SRV1', 'SRV2']) {
    pc(scene, id).httpServer = { enabled: true, body: scene.names[id], port: 80 };
  }
  const firstTarget = index % 2 ? 'SRV2' : 'SRV1';
  const secondTarget = index % 2 ? 'SRV1' : 'SRV2';
  const visits = [
    { from: 'H1', to: firstTarget, body: scene.names[firstTarget] },
    { from: 'H2', to: secondTarget, body: scene.names[secondTarget] },
  ];
  let shared = false;
  const enable: Change = {
    key: 'share-address',
    label: 'Share the school’s outside address',
    apply() {
      if (router.enableNatOverload(wanPort, { addr: ip(inside + '0'), prefix: 24 }) === null) shared = true;
    },
  };
  return investigate(scene, edgeMissions.D38, {
    task: 'Send both page requests together. Compare the addresses and check that each desk gets its page.',
    status: () => [
      ...visits.map(
        ({ from, body }) => scene.names[from] + ' · ' + ipToString(addr(scene, from)) + ' · ' + body,
      ),
      'School outside address · ' + ipToString(outside),
      'Address sharing · ' + (shared ? 'on' : 'off'),
    ],
    choices: () => (shared ? [] : [enable]),
    cue: () => (shared ? '' : enable.key),
    inspect() {
      const local = ping(scene, 'H1', 'H2');
      const pages = outsideVisits(scene, visits, outside);
      return {
        rows: [local, ...pages.map(({ row }) => row)],
        baseline: local.ok && !shared && pages.every((visit) => visit.untranslated && !visit.row.ok),
        solved: local.ok && shared && pages.every(({ row }) => row.ok),
      };
    },
  });
}

function reservedSocket(variant: CaseId, index: number) {
  const approved = index % 2 ? 'H2' : 'H1';
  const nearby = index % 2 ? 'H1' : 'H2';
  const scene = setup('D39', variant, 'PORT_SEC', {
    [approved]: ['Library printer', 'Class camera', 'Office printer', 'Reading kiosk'][index % 4],
    [nearby]: 'Nearby desk',
    EXTRA: 'Spare tablet',
    S1: 'Switch',
    SRV1: 'Library server',
  });
  const { network } = scene;
  const sw = network.devices.get('S1') as SwitchDevice;
  const approvedName = scene.names[approved];
  const old = cable(scene, approved, sw.id)!;
  const socket = ['p1', 'p2', 'p4', 'p5'][index % 4];
  if (old.other(pc(scene, approved).getInterface('eth0')!).name !== socket) {
    network.disconnect(old.id);
    network.connect(approved, sw.id, { aIface: 'eth0', bIface: socket });
  }
  createDevice(network, 'host', { id: 'EXTRA' });
  const substitute = pc(scene, 'EXTRA');
  substitute.setIp('eth0', ip('192.168.10.' + (80 + (index % 60))), 24);
  const body = 'Library device page';
  pc(scene, 'SRV1').httpServer = { enabled: true, port: 80, body };
  const port = sw.getInterface(socket)!;
  const security = sw.getPortSecurity(socket);
  const mac = pc(scene, approved).getInterface('eth0')!.mac;
  const replacementMac = substitute.getInterface('eth0')!.mac;
  const connected = () => port.link?.other(port).device.id;
  const learned = () => security.learnedMacs.length === 1 && security.learnedMacs[0] === mac;
  const enforcing = () => security.enabled && security.maxMacs === 1 && security.violation === 'shutdown';
  let ready = false;
  let violation = false;
  let startCount = 0;
  function swap(device: string) {
    if (port.link) network.disconnect(port.link.id);
    network.connect(device, sw.id, { aIface: 'eth0', bIface: socket });
  }
  function choices(): Change[] {
    if (!security.enabled)
      return [
        {
          key: 'reserve-socket',
          label: 'Reserve socket ' + socket + ' for one device',
          apply() {
            sw.setPortSecurityMax(socket, 1);
            sw.setPortSecurityViolation(socket, 'shutdown');
            sw.enablePortSecurity(socket, true);
          },
        },
      ];
    if (ready && !violation && connected() === approved)
      return [
        {
          key: 'swap-device',
          label: 'Try the spare tablet in socket ' + socket,
          apply() {
            startCount = security.violationCount;
            swap('EXTRA');
          },
        },
      ];
    if (!violation && connected() === 'EXTRA' && security.errDisabled)
      return [
        {
          key: 'retry-swap',
          label: 'Put ' + approvedName + ' back and reset the socket to repeat the test',
          apply() {
            swap(approved);
            sw.clearPortSecurityError(socket);
            ready = false;
          },
        },
      ];
    if (violation && connected() === 'EXTRA')
      return [
        {
          key: 'restore-device',
          label: 'Put ' + approvedName + ' back in socket ' + socket,
          apply: () => swap(approved),
        },
      ];
    if (violation && connected() === approved && security.errDisabled)
      return [
        {
          key: 'reopen-socket',
          label: 'Reopen socket ' + socket,
          apply: () => sw.clearPortSecurityError(socket),
        },
      ];
    return [];
  }

  return investigate(scene, edgeMissions.D39, {
    task:
      'Reserve ' +
      socket +
      ' for ' +
      approvedName +
      '. Test the spare tablet there and keep the nearby desk working.',
    status: () => [
      'Reserved device · ' + approvedName,
      'Socket ' +
        socket +
        ' · ' +
        (connected() ? scene.names[connected()!] : 'empty') +
        ' · ' +
        (security.errDisabled ? 'closed after a violation' : enforcing() ? 'one device allowed' : 'no limit'),
    ],
    choices,
    cue: () => choices()[0]?.key ?? '',
    clues: [
      'Compare the device in the reserved socket with the nearby desk.',
      'Test the approved device after setting the limit, then test the spare tablet in the same socket.',
      'Reserve the socket, test the swap, and put ' + approvedName + ' back before reopening it.',
    ],
    inspect() {
      const attached = connected();
      const observed = ping(scene, attached === 'EXTRA' ? attached : approved, 'SRV1');
      const control = page(scene, nearby, 'SRV1', body)[0];
      const localControl = control.ok && !!cable(scene, nearby, sw.id);
      const verifiedDevice = enforcing() && attached === approved && observed.ok && learned() && localControl;
      const sawViolation =
        attached === 'EXTRA' &&
        ready &&
        !observed.ok &&
        !observed.trip?.interrupted &&
        localControl &&
        security.errDisabled &&
        security.violationCount > startCount &&
        observed.trip!.events.some(
          (event) =>
            event.deviceId === sw.id &&
            event.iface === socket &&
            event.protocol === 'ethernet' &&
            event.action === 'drop' &&
            event.srcMac === replacementMac &&
            event.reason.startsWith('port-security violation (shutdown)'),
        );
      const rows = [observed, control];
      if (enforcing())
        rows.push({
          label: 'Socket ' + socket,
          ok: !security.errDisabled && learned(),
          detail: violation || sawViolation
            ? security.errDisabled
              ? 'Recorded a violation · socket closed'
              : 'Recorded a violation · socket reopened'
            : learned()
              ? 'The switch remembers ' + approvedName
              : 'Waiting for the first device',
        });
      return {
        rows,
        baseline: observed.ok && localControl && !security.enabled,
        commit() {
          if (verifiedDevice) ready = true;
          if (sawViolation) violation = true;
        },
        solved:
          enforcing() &&
          violation &&
          attached === approved &&
          !security.errDisabled &&
          learned() &&
          observed.ok &&
          localControl,
      };
    },
  });
}

export function edge(id: EdgeId, variant: CaseId, variation: number) {
  const index = caseNumber(variant, variation);
  return id === 'D38' ? outsideNumber(variant, index) : reservedSocket(variant, index);
}
