import { createDevice, ipToString } from '../engine';
import { filterRuleText } from '../engine/firewall-fmt';
import type { FilterRule } from '../engine/firewall';
import { addr, caseNumber, investigate, ip, page, pc, peer, ping, setup, type Change } from './investigation';
import type { Mission } from './missions';
import { cable, type Scene, type CaseId } from './scenes';

type Id = 'D36' | 'D37' | 'D40';
export const guardianMissions: Record<Id, Mission> = {
  D36: {
    title: 'The page still opens',
    lab: 'L15',
    story: 'A school page opens, but a short test message called a ping gets no reply.',
    prediction: 'Could the site still be working?',
    question: 'How do we know the page still works?',
    answers: [
      {
        id: 'page',
        text: 'We read the page and saw a rule stop the ping.',
        feedback: 'A firewall checks rules. The page request and the ping are different kinds of message.',
      },
      {
        id: 'ping',
        text: 'Silence means the site is off.',
        feedback: 'The page returned its own text even while the ping was stopped.',
      },
      {
        id: 'wire',
        text: 'A broken cable stopped only the ping.',
        feedback: 'The page used the same cable. The firewall recorded the stop.',
      },
    ],
    correct: 'page',
    clues: [
      'Compare the short test and the page.',
      'Keep the page available. Which message is the short test?',
      'Choose the ping-only rule. Test again and read both results.',
    ],
    bridge: 'Compare a ping and a web request in L15.',
  },
  D37: {
    title: 'The visitor pass',
    lab: 'L15',
    story: 'Visitors may read the timetable. Only staff may open the staff page on a second server.',
    prediction: 'Would closing both pages meet the school’s plan?',
    question: 'Which rule kept the timetable available?',
    answers: [
      { id: 'all', text: 'Close every page for visitors.', feedback: 'That would close the timetable too.' },
      {
        id: 'pair',
        text: 'Stop only visitor page requests to the private server.',
        feedback:
          'The rule checks the two computers and the kind of message. It does not read the title of the page.',
      },
      {
        id: 'name',
        text: 'Look for the word staff in the page title.',
        feedback: 'The two pages live on different servers. This rule checks server addresses.',
      },
    ],
    correct: 'pair',
    clues: [
      'Who needs to read each page?',
      'Compare the visitor trip and staff trip to the same server.',
      'Stop only visitor web visits to the private server. Test all three visits.',
    ],
    bridge: 'In the firewall lab, compare what a rule permits with what it stops.',
  },
  D40: {
    title: 'Open house',
    lab: 'L19',
    story: 'Guests need a public page. Staff need a private page. A cable has come loose too.',
    prediction: 'Does a failed visit prove that a rule stopped it?',
    question: 'How did you tell a rule from a loose cable?',
    answers: [
      {
        id: 'silence',
        text: 'Neither returned a page, so either was enough.',
        feedback: 'A request with no path might never reach the firewall.',
      },
      {
        id: 'staff',
        text: 'A staff member could read a page.',
        feedback: 'That checks one visit. It does not tell us what stopped a guest.',
      },
      {
        id: 'log',
        text: 'Both allowed visits worked and the firewall recorded the guest stop.',
        feedback:
          'The record identifies the rule and the trip. The working visits show the cables carry replies.',
      },
    ],
    correct: 'log',
    clues: [
      'Which visits still work?',
      'Look for a loose line and a missing rule.',
      'Reconnect the loose branch. Stop only guest visits to the private server, then retest.',
    ],
    bridge: 'In L19, check the routes as well as the firewall.',
  },
};

// The packet must match the specific rule installed for this case.
// A timeout, a broader drop policy or an old log entry cannot stand in for it.
export function schoolRule(s: Scene, from: string, to: string, pingOnly = false, firewall = 'FW1') {
  const fw = pc(s, firewall).fw;
  const match: FilterRule['match'] = {
    srcNet: { addr: addr(s, from), prefix: 32 },
    dstNet: { addr: addr(s, to), prefix: 32 },
    ...(pingOnly
      ? ({ proto: 'icmp', icmpType: 'echo-request' } as const)
      : ({ proto: 'tcp', dport: { from: 80, to: 80 } } as const)),
  };
  let handle: number | undefined;
  let description = '';
  return {
    installed: () => handle !== undefined,
    apply() {
      fw.tables.filter = true;
      fw.declareFilter('forward', 'forward', 'accept');
      handle = fw.addFilterRule('forward', match, 'drop');
      description = filterRuleText({ match, handle, verdict: 'drop' });
    },
    check(body: string) {
      const after = s.network.traceLog.at(-1)?.id ?? 0;
      const row = pingOnly ? ping(s, from, to) : page(s, from, to, body)[0];
      const hits = pingOnly ? row.trip!.events : s.network.traceLog;
      const denied =
        !row.ok &&
        fw.filter.forward.rules.some((r) => r.handle === handle && filterRuleText(r) === description) &&
        hits.some(
          (e) =>
            e.id > after &&
            e.protocol === 'firewall' &&
            e.action === 'acl-deny' &&
            e.deviceId === firewall &&
            e.srcIp === ipToString(addr(s, from)) &&
            e.dstIp === ipToString(addr(s, to)) &&
            (pingOnly ? !!e.correlationId : e.dstPort === 80) &&
            e.reason === 'Firewall drop (forward): ' + description,
        );
      row.label = s.names[from] + ' → ' + s.names[to] + (pingOnly ? ' · ping' : ' · page');
      if (denied) row.detail = 'Stopped by the school rule at ' + s.names[firewall];
      else if (!row.ok) row.detail = 'No reply · no matching rule recorded';
      return { row, denied };
    },
  };
}

function single(variant: CaseId, n: number) {
  const s = setup('D36', variant, 'FW_ACL', { FW1: 'Firewall' });
  const [client, site] = n % 2 ? ['SRV1', 'H1'] : ['H1', 'SRV1'];
  s.names[client] = 'Desk';
  s.names[site] = 'School site';
  const body = 'School news ' + (n + 1);
  pc(s, site).httpServer = { enabled: true, port: 80, body };
  pc(s, site).setIp('eth0', ip('192.168.' + (n % 2 ? 10 : 20) + '.' + (50 + (n % 100))), 24);
  const rule = schoolRule(s, client, site, true);
  const key = 'ping-' + client;
  const actions = [
    { key, label: 'Stop only pings from the desk to the site', apply: rule.apply },
    {
      key: 'web',
      label: 'Stop page requests to the site',
      reject: 'We need the school news to stay open.',
      apply: () => {},
    },
    {
      key: 'all',
      label: 'Stop all messages from this desk',
      reject: 'That would stop the page along with the ping.',
      apply: () => {},
    },
  ];
  return investigate(s, guardianMissions.D36, {
    task: 'Recreate the puzzle. Start with both trips open. Keep the school news available while stopping the ping.',
    status: () => [
      'Desk · ' + ipToString(addr(s, client)),
      'School site · ' + ipToString(addr(s, site)),
      rule.installed() ? 'Ping rule active' : 'Both trips allowed',
    ],
    choices: () => (rule.installed() ? [] : n % 2 ? actions.slice().reverse() : actions),
    cue: () => key,
    inspect() {
      const visit = page(s, client, site, body)[0];
      const { row, denied } = rule.check(body);
      return { rows: [visit, row], baseline: visit.ok && row.ok, solved: visit.ok && denied };
    },
  });
}

function visits(id: 'D37' | 'D40', variant: CaseId, n: number) {
  const cap = id === 'D40';
  const s = setup(id, variant, cap ? 'TS_OSPF_ACL' : 'FW_ACL', {
    S1: 'Desk switch',
    S2: 'Page switch',
    R1: 'School router',
    R2: 'Library router',
    FW1: 'Firewall',
  });
  const [visitor, staff] = n % 2 ? ['H2', 'H1'] : ['H1', 'H2'];
  const [pub, priv] = n % 4 >= 2 ? ['SRV2', 'SRV1'] : ['SRV1', 'SRV2'];
  Object.assign(s.names, {
    [visitor]: cap ? 'Guest' : 'Visitor',
    [staff]: 'Staff',
    [pub]: 'Timetable',
    [priv]: 'Staff server',
  });
  const net = s.network;
  for (const i of [1, 2]) {
    const host = i === 1 ? 'H1' : 'SRV1',
      sw = 'S' + i;
    const router = cap ? 'R' + i : 'FW1';
    net.disconnect(cable(s, host, router)!.id);
    createDevice(net, 'switch', { id: sw });
    net.connect(router, sw, { aIface: 'g0/' + (i - 1) });
    net.connect(host, sw);
    const peerId = i === 1 ? 'H2' : 'SRV2';
    const start = '192.168.' + i + '0.';
    peer(s, peerId, sw, start + (100 + (n % 40)));
    pc(s, peerId).addRoute(0, 0, ip(start + '1'));
    pc(s, host).setIp('eth0', ip(start + (50 + (n % 40))), 24);
  }
  if (cap) {
    pc(s, 'R1').enableOspf(true);
    net.scheduler.advanceTo(net.now + 8000);
  }
  const publicBody = 'Timetable · art at ten',
    privateBody = 'Staff room notes';
  pc(s, pub).httpServer = { enabled: true, port: 80, body: publicBody };
  pc(s, priv).httpServer = { enabled: true, port: 80, body: privateBody };
  const loose = n % 2 ? pub : visitor;
  const sw = n % 2 ? 'S2' : 'S1';
  if (cap) net.disconnect(cable(s, loose, sw)!.id);
  const wired = () => !cap || !!cable(s, loose, sw);
  const rule = schoolRule(s, visitor, priv);
  const audience = s.names[visitor];
  const key = 'limit-' + visitor + '-' + priv;
  function choices(): Change[] {
    const options: Change[] = [];
    if (!wired())
      options.push(
        ...[visitor, pub].map((h) => ({
          key: 'wire-' + h,
          label: 'Reconnect ' + s.names[h],
          reject: h === loose ? undefined : 'This cable is already connected.',
          apply: () => net.connect(h, sw),
        })),
      );
    if (!rule.installed())
      options.push(
        ...['SRV1', 'SRV2'].map((server) => ({
          key: 'limit-' + visitor + '-' + server,
          label: 'Stop ' + audience.toLowerCase() + ' web visits to ' + ipToString(addr(s, server)),
          reject: server === priv ? undefined : 'Visitors need the timetable to stay open.',
          apply: rule.apply,
        })),
        {
          key: 'all',
          label: 'Close the staff server for everyone',
          reject: 'Staff need their page. Limit only the visitor trip.',
          apply: () => {},
        },
      );
    return options;
  }
  return investigate(s, guardianMissions[id], {
    task:
      'Let ' +
      audience.toLowerCase() +
      's read the timetable. Reserve the staff server for staff.' +
      (cap ? ' Repair the loose cable too.' : ''),
    status: () => [
      ...[visitor, staff, pub, priv].map(
        (h) =>
          s.names[h] +
          ' · ' +
          ipToString(addr(s, h)) +
          (cap ? (h === loose && !wired() ? ' · loose' : ' · wired') : ''),
      ),
      rule.installed() ? 'Visitor rule active' : 'No visitor rule yet',
    ],
    choices,
    cue: () => (wired() ? key : 'wire-' + loose),
    inspect() {
      const open = page(s, visitor, pub, publicBody)[0],
        control = page(s, staff, priv, privateBody)[0];
      const { row, denied } = rule.check(privateBody);
      return {
        rows: [open, control, row],
        baseline: control.ok && (cap ? !open.ok && !wired() : open.ok && row.ok),
        solved: wired() && open.ok && control.ok && denied,
      };
    },
  });
}

export function guardians(id: Id, variant: CaseId, variation: number) {
  const n = caseNumber(variant, variation);
  return id === 'D36' ? single(variant, n) : visits(id, variant, n);
}
