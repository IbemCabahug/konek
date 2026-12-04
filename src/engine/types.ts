import type { U32 } from './ip';
import type { U128 } from './ipv6';

export interface ArpPayload {
  kind: 'arp';
  op: 'request' | 'reply';
  senderIp: U32;
  senderMac: string;
  targetIp: U32;
  targetMac: string | null;
}

export interface BpduPayload {
  kind: 'bpdu';
  rootPriority: number;
  rootMac: string;
  rootPathCost: number;
  senderPriority: number;
  senderMac: string;
  senderPortNum: number;
}

// Reference back to the packet that triggered an ICMP error, so the
// original sender's ping/traceroute/socket session can be matched.
export interface OriginalRef {
  src: U32;
  dst: U32;
  proto: 'icmp' | 'tcp' | 'udp';
  icmpId: number | null;
  icmpSeq: number | null;
  srcPort: number | null;
  dstPort: number | null;
}

export interface IcmpEchoRequest {
  type: 'echo-request';
  id: number;
  seq: number;
}

export interface IcmpEchoReply {
  type: 'echo-reply';
  id: number;
  seq: number;
}

export interface IcmpTimeExceeded {
  type: 'time-exceeded';
  original: OriginalRef;
}

export interface IcmpUnreachable {
  type: 'dest-unreachable';
  code: 'net' | 'host' | 'port';
  original: OriginalRef;
}

export type IcmpMessage = IcmpEchoRequest | IcmpEchoReply | IcmpTimeExceeded | IcmpUnreachable;

export interface IcmpL4 {
  kind: 'icmp';
  msg: IcmpMessage;
}

// Application payloads carried inside TCP/UDP. These ride real simulated
// packets, so DHCP/DNS/HTTP traffic animates on the wire and can be
// firewalled like anything else.
export type DhcpOp = 'discover' | 'offer' | 'request' | 'ack' | 'release';

export interface DhcpApp {
  kind: 'dhcp';
  op: DhcpOp;
  xid: number;
  clientMac: string;
  yourIp?: U32;
  prefix?: number;
  router?: U32 | null;
  dns?: U32 | null;
  serverIp?: U32;
}

export interface DnsQueryApp {
  kind: 'dns-query';
  qid: number;
  qname: string;
}

export interface DnsAnswerApp {
  kind: 'dns-answer';
  qid: number;
  qname: string;
  addr: U32 | null; // null = NXDOMAIN
}

export interface HttpRequestApp {
  kind: 'http-request';
  method: 'GET';
  path: string;
  host: string;
}

export interface HttpResponseApp {
  kind: 'http-response';
  status: number;
  reason: string;
  body: string;
}

export interface RipApp {
  kind: 'rip';
  routes: { dest: U32; prefix: number; metric: number }[];
}

export interface OspfLinkInfo {
  network: U32;
  prefix: number;
  neighborRouterId: string | null;
  cost: number;
}

export interface OspfHelloApp {
  kind: 'ospf-hello';
  routerId: string;
  area: number;
  seenNeighbors: string[];
}

export interface OspfLsaApp {
  kind: 'ospf-lsa';
  originRouterId: string;
  area: number;
  seq: number;
  links: OspfLinkInfo[];
}

export type AppData =
  | DhcpApp
  | DnsQueryApp
  | DnsAnswerApp
  | HttpRequestApp
  | HttpResponseApp
  | RipApp;

export interface TcpSegment {
  kind: 'tcp';
  srcPort: number;
  dstPort: number;
  syn: boolean;
  ack: boolean;
  rst: boolean;
  fin: boolean;
  app?: AppData;
}

export interface UdpDatagram {
  kind: 'udp';
  srcPort: number;
  dstPort: number;
  app?: AppData;
}

export type L4 = IcmpL4 | TcpSegment | UdpDatagram;

export interface Ipv4Packet {
  kind: 'ipv4';
  src: U32;
  dst: U32;
  ttl: number;
  l4: L4;
}

export interface OspfIpv4Packet {
  kind: 'ipv4';
  src: U32;
  dst: U32;
  ttl: number;
  protocol: 89;
  ospf: OspfHelloApp | OspfLsaApp;
}

export type Icmpv6Message =
  | { type: 'echo-request'; id: number; seq: number }
  | { type: 'echo-reply'; id: number; seq: number }
  | { type: 'time-exceeded'; origDst: U128; id: number; seq: number }
  | { type: 'dest-unreachable'; code: 'net' | 'host'; origDst: U128; id: number; seq: number }
  | { type: 'ndp-ns'; code: 0; target: U128; senderMac: string }
  | { type: 'ndp-na'; code: 0; target: U128; targetMac: string; solicited: true; router: boolean; override: true };

export interface Ipv6Packet {
  kind: 'ipv6';
  src: U128;
  dst: U128;
  hopLimit: number;
  icmpv6: Icmpv6Message;
}

export type FramePayload = ArpPayload | Ipv4Packet | OspfIpv4Packet | Ipv6Packet | BpduPayload;

export interface EthernetFrame {
  srcMac: string;
  dstMac: string;
  vlanTag?: number;
  payload: FramePayload;
}
