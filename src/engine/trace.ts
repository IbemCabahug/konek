export type TraceProtocol =
  | 'ethernet'
  | 'wifi'
  | 'arp'
  | 'ipv4'
  | 'ipv6'
  | 'icmp'
  | 'icmpv6'
  | 'ndp'
  | 'stp'
  | 'dhcp'
  | 'dns'
  | 'tcp'
  | 'http'
  | 'rip'
  | 'ospf'
  | 'firewall'
  | 'nat'
  | 'sim';

export interface TraceEvent {
  id: number;
  t: number;
  deviceId: string;
  deviceName: string;
  iface?: string;
  protocol: TraceProtocol;
  action: string;
  correlationId?: string;
  srcIp?: string;
  translatedSrcIp?: string;
  dstIp?: string;
  srcMac?: string;
  dstMac?: string;
  ttl?: number;
  hopLimit?: number;
  ipProtocol?: number;
  icmpv6Type?: number;
  srcPort?: number;
  dstPort?: number;
  vlan?: number;
  medium?: 'ethernet' | 'wifi';
  ssid?: string;
  reason: string;
}
