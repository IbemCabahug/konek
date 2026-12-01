export type TraceProtocol =
  | 'ethernet'
  | 'arp'
  | 'ipv4'
  | 'icmp'
  | 'stp'
  | 'dhcp'
  | 'dns'
  | 'tcp'
  | 'http'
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
  dstIp?: string;
  srcMac?: string;
  dstMac?: string;
  ttl?: number;
  vlan?: number;
  reason: string;
}
