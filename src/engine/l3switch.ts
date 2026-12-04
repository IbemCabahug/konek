import type { NetInterface } from './device';
import { BROADCAST_MAC, ipToString, networkOf, type U32 } from './ip';
import { DEFAULT_TTL } from './ipdevice';
import type { Network } from './network';
import type { ScheduledEvent } from './scheduler';
import { SwitchDevice, isValidVlanId } from './switch';
import type { ArpPayload, EthernetFrame, Ipv4Packet } from './types';

export interface SviInterface {
  vlanId: number;
  ip: { addr: U32; prefix: number } | null;
  up: boolean;
}

export interface L3StaticRoute {
  dest: U32;
  prefix: number;
  via: U32;
}

export interface L3ResolvedRoute {
  kind: 'connected' | 'static';
  vlanId: number;
  via: U32 | null;
  dest: U32;
  prefix: number;
}

interface PendingL3Arp {
  vlanId: number;
  targetIp: U32;
  queue: Ipv4Packet[];
  tries: number;
  timer: ScheduledEvent | null;
}

const ARP_AGE_MS = 60_000;
const ARP_RETRY_MS = 500;
const ARP_MAX_TRIES = 3;

export class L3SwitchDevice extends SwitchDevice {
  ipRoutingEnabled = false;
  svis = new Map<number, SviInterface>();
  staticRoutes: L3StaticRoute[] = [];
  arpTable = new Map<string, { mac: string; learnedAt: number }>();
  private pendingArp = new Map<string, PendingL3Arp>();

  constructor(network: Network, id: string, name: string, portCount = 8) {
    super(network, id, name, 'l3switch', portCount);
  }

  setSvi(vlanId: number, ip: { addr: U32; prefix: number } | null, up?: boolean): string | null {
    if (!isValidVlanId(vlanId)) return `Invalid VLAN id ${vlanId} (expected 1-4094)`;
    this.createdVlans.add(vlanId);
    const existing = this.svis.get(vlanId);
    this.svis.set(vlanId, {
      vlanId,
      ip,
      up: up ?? existing?.up ?? true,
    });
    return null;
  }

  setSviUp(vlanId: number, up: boolean): string | null {
    const svi = this.svis.get(vlanId);
    if (!svi) return `Interface Vlan${vlanId} does not exist`;
    svi.up = up;
    return null;
  }

  deleteSvi(vlanId: number): boolean {
    return this.svis.delete(vlanId);
  }

  getSvi(vlanId: number): SviInterface | null {
    return this.svis.get(vlanId) ?? null;
  }

  hasOperationalPortInVlan(vlanId: number): boolean {
    return this.interfaces.some(
      (i) =>
        i.operationalUp &&
        (!this.stpEnabled || this.getStpPort(i.name).state === 'forwarding') &&
        this.isVlanAllowed(i.name, vlanId),
    );
  }

  isSviOperational(vlanId: number): boolean {
    const svi = this.svis.get(vlanId);
    if (!svi || !svi.up || !svi.ip) return false;
    return this.hasOperationalPortInVlan(vlanId);
  }

  addStaticRoute(dest: U32, prefix: number, via: U32): void {
    const net = networkOf(dest, prefix);
    const idx = this.staticRoutes.findIndex((r) => r.dest === net && r.prefix === prefix);
    const entry: L3StaticRoute = { dest: net, prefix, via };
    if (idx >= 0) this.staticRoutes[idx] = entry;
    else this.staticRoutes.push(entry);
  }

  delStaticRoute(dest: U32, prefix: number): boolean {
    const net = networkOf(dest, prefix);
    const before = this.staticRoutes.length;
    this.staticRoutes = this.staticRoutes.filter((r) => !(r.dest === net && r.prefix === prefix));
    return this.staticRoutes.length < before;
  }

  findOperationalSviByIp(addr: U32): SviInterface | null {
    for (const svi of this.svis.values()) {
      if (this.isSviOperational(svi.vlanId) && svi.ip && svi.ip.addr === addr) {
        return svi;
      }
    }
    return null;
  }

  private findConnectedSviForTarget(targetIp: U32): SviInterface | null {
    for (const svi of this.svis.values()) {
      if (!this.isSviOperational(svi.vlanId) || !svi.ip) continue;
      if (networkOf(targetIp, svi.ip.prefix) === networkOf(svi.ip.addr, svi.ip.prefix)) {
        return svi;
      }
    }
    return null;
  }

  lookupRoute(dstIp: U32): L3ResolvedRoute | null {
    let best: L3ResolvedRoute | null = null;

    for (const svi of this.svis.values()) {
      if (!this.isSviOperational(svi.vlanId) || !svi.ip) continue;
      const net = networkOf(svi.ip.addr, svi.ip.prefix);
      if (networkOf(dstIp, svi.ip.prefix) === net) {
        if (!best || svi.ip.prefix > best.prefix) {
          best = {
            kind: 'connected',
            vlanId: svi.vlanId,
            via: null,
            dest: net,
            prefix: svi.ip.prefix,
          };
        }
      }
    }

    for (const sr of this.staticRoutes) {
      if (networkOf(dstIp, sr.prefix) !== sr.dest) continue;
      const nhSvi = this.findConnectedSviForTarget(sr.via);
      if (!nhSvi) continue;
      if (!best || sr.prefix > best.prefix) {
        best = {
          kind: 'static',
          vlanId: nhSvi.vlanId,
          via: sr.via,
          dest: sr.dest,
          prefix: sr.prefix,
        };
      }
    }

    return best;
  }

  override clearDynamicState(): void {
    super.clearDynamicState();
    this.arpTable.clear();
    for (const p of this.pendingArp.values()) {
      if (p.timer) this.network.scheduler.cancel(p.timer);
    }
    this.pendingArp.clear();
  }

  private getFreshArp(vlanId: number, ip: U32): string | null {
    const key = `${vlanId}|${ip}`;
    const entry = this.arpTable.get(key);
    if (!entry) return null;
    if (this.network.now - entry.learnedAt >= ARP_AGE_MS) {
      this.arpTable.delete(key);
      return null;
    }
    return entry.mac;
  }

  private sendInVlan(vlanId: number, dstMac: string, framePayload: EthernetFrame['payload']): void {
    const frame: EthernetFrame = {
      srcMac: this.bridgeMac,
      dstMac,
      payload: framePayload,
    };
    if (dstMac !== BROADCAST_MAC) {
      const macKey = `${vlanId}|${dstMac}`;
      const entry = this.macTable.get(macKey);
      if (
        entry &&
        entry.iface.operationalUp &&
        this.isVlanAllowed(entry.iface.name, vlanId) &&
        (!this.stpEnabled || this.getStpPort(entry.iface.name).state === 'forwarding')
      ) {
        this.sendOnPort(entry.iface, vlanId, frame);
        return;
      }
    }
    for (const p of this.interfaces) {
      if (
        p.operationalUp &&
        this.isVlanAllowed(p.name, vlanId) &&
        (!this.stpEnabled || this.getStpPort(p.name).state === 'forwarding')
      ) {
        this.sendOnPort(p, vlanId, frame);
      }
    }
  }

  private resolveAndSendIpv4(vlanId: number, nextHopIp: U32, pkt: Ipv4Packet): void {
    const svi = this.svis.get(vlanId);
    if (!svi || !svi.ip || !this.isSviOperational(vlanId)) return;

    const cachedMac = this.getFreshArp(vlanId, nextHopIp);
    if (cachedMac) {
      this.sendInVlan(vlanId, cachedMac, pkt);
      return;
    }

    const key = `${vlanId}|${nextHopIp}`;
    let pending = this.pendingArp.get(key);
    if (!pending) {
      pending = { vlanId, targetIp: nextHopIp, queue: [], tries: 0, timer: null };
      this.pendingArp.set(key, pending);
      const sendReq = () => {
        const cur = this.pendingArp.get(key);
        if (!cur) return;
        if (cur.tries >= ARP_MAX_TRIES) {
          this.pendingArp.delete(key);
          this.network.emitTrace({
            deviceId: this.id,
            deviceName: this.name,
            iface: `Vlan${vlanId}`,
            protocol: 'arp',
            action: 'arp-timeout',
            vlan: vlanId,
            dstIp: ipToString(nextHopIp),
            reason: `ARP timed out for ${ipToString(nextHopIp)} on Vlan${vlanId}`,
          });
          return;
        }
        cur.tries++;
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: `Vlan${vlanId}`,
          protocol: 'arp',
          action: 'arp-request',
          vlan: vlanId,
          srcIp: ipToString(svi.ip!.addr),
          dstIp: ipToString(nextHopIp),
          reason: `Vlan${vlanId} asks who-has ${ipToString(nextHopIp)}`,
        });
        const req: ArpPayload = {
          kind: 'arp',
          op: 'request',
          senderIp: svi.ip!.addr,
          senderMac: this.bridgeMac,
          targetIp: nextHopIp,
          targetMac: null,
        };
        this.sendInVlan(vlanId, BROADCAST_MAC, req);
        cur.timer = this.network.scheduler.schedule(ARP_RETRY_MS, sendReq);
      };
      pending.queue.push(pkt);
      sendReq();
    } else {
      pending.queue.push(pkt);
    }
  }

  private forwardRoutedIpv4(pkt: Ipv4Packet, inVlan: number): void {
    const route = this.lookupRoute(pkt.dst);
    if (!route) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: `Vlan${inVlan}`,
        protocol: 'ipv4',
        action: 'route-miss',
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        vlan: inVlan,
        ttl: pkt.ttl,
        reason: `no route to ${ipToString(pkt.dst)}`,
      });
      return;
    }
    const nextHop = route.via ?? pkt.dst;
    this.network.emitTrace({
      deviceId: this.id,
      deviceName: this.name,
      iface: `Vlan${route.vlanId}`,
      protocol: 'ipv4',
      action: 'forward',
      srcIp: ipToString(pkt.src),
      dstIp: ipToString(pkt.dst),
      vlan: route.vlanId,
      ttl: pkt.ttl,
      reason: `routed VLAN ${inVlan} → VLAN ${route.vlanId} toward ${ipToString(nextHop)}`,
    });
    this.resolveAndSendIpv4(route.vlanId, nextHop, pkt);
  }

  protected override onSwitchFrame(iface: NetInterface, vlan: number, frame: EthernetFrame): boolean {
    const payload = frame.payload;

    if (payload.kind === 'arp') {
      const svi = this.svis.get(vlan);
      if (svi && this.isSviOperational(vlan) && svi.ip) {
        if (payload.op === 'request' && payload.targetIp === svi.ip.addr) {
          this.arpTable.set(`${vlan}|${payload.senderIp}`, {
            mac: payload.senderMac,
            learnedAt: this.network.now,
          });
          this.network.emitTrace({
            deviceId: this.id,
            deviceName: this.name,
            iface: `Vlan${vlan}`,
            protocol: 'arp',
            action: 'arp-reply',
            vlan,
            srcIp: ipToString(svi.ip.addr),
            dstIp: ipToString(payload.senderIp),
            reason: `Vlan${vlan} replied ${ipToString(svi.ip.addr)} is-at ${this.bridgeMac}`,
          });
          const reply: ArpPayload = {
            kind: 'arp',
            op: 'reply',
            senderIp: svi.ip.addr,
            senderMac: this.bridgeMac,
            targetIp: payload.senderIp,
            targetMac: payload.senderMac,
          };
          this.sendOnPort(iface, vlan, {
            srcMac: this.bridgeMac,
            dstMac: payload.senderMac,
            payload: reply,
          });
          return false;
        }
        if (payload.op === 'reply' && frame.dstMac === this.bridgeMac) {
          const key = `${vlan}|${payload.senderIp}`;
          this.arpTable.set(key, {
            mac: payload.senderMac,
            learnedAt: this.network.now,
          });
          const pending = this.pendingArp.get(key);
          if (pending) {
            if (pending.timer) this.network.scheduler.cancel(pending.timer);
            this.pendingArp.delete(key);
            for (const queued of pending.queue) {
              this.sendInVlan(vlan, payload.senderMac, queued);
            }
          }
          return true;
        }
      }
      return false;
    }

    if (frame.dstMac !== this.bridgeMac || payload.kind !== 'ipv4' || !('l4' in payload)) {
      return false;
    }

    const pkt = payload;
    const localSvi = this.findOperationalSviByIp(pkt.dst);
    if (localSvi && localSvi.ip) {
      if (pkt.l4.kind === 'icmp' && pkt.l4.msg.type === 'echo-request') {
        const msg = pkt.l4.msg;
        this.network.emitTrace({
          deviceId: this.id,
          deviceName: this.name,
          iface: `Vlan${localSvi.vlanId}`,
          protocol: 'icmp',
          action: 'echo-reply',
          srcIp: ipToString(localSvi.ip.addr),
          dstIp: ipToString(pkt.src),
          vlan: localSvi.vlanId,
          ttl: DEFAULT_TTL,
          correlationId: `icmp:${msg.id}:${msg.seq}`,
          reason: `Vlan${localSvi.vlanId} echo-reply to ${ipToString(pkt.src)} seq=${msg.seq}`,
        });
        const reply: Ipv4Packet = {
          kind: 'ipv4',
          src: localSvi.ip.addr,
          dst: pkt.src,
          ttl: DEFAULT_TTL,
          l4: { kind: 'icmp', msg: { type: 'echo-reply', id: msg.id, seq: msg.seq } },
        };
        const route = this.lookupRoute(pkt.src);
        if (route) {
          this.resolveAndSendIpv4(route.vlanId, route.via ?? pkt.src, reply);
        } else {
          this.sendOnPort(iface, vlan, {
            srcMac: this.bridgeMac,
            dstMac: frame.srcMac,
            payload: reply,
          });
        }
      }
      return true;
    }

    if (!this.ipRoutingEnabled) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: `Vlan${vlan}`,
        protocol: 'ipv4',
        action: 'drop',
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        vlan,
        ttl: pkt.ttl,
        reason: 'Layer 3 routing disabled (enable `ip routing`)',
      });
      return true;
    }

    if (pkt.ttl <= 1) {
      this.network.emitTrace({
        deviceId: this.id,
        deviceName: this.name,
        iface: `Vlan${vlan}`,
        protocol: 'icmp',
        action: 'ttl-exceeded',
        srcIp: ipToString(pkt.src),
        dstIp: ipToString(pkt.dst),
        vlan,
        ttl: pkt.ttl,
        reason: 'TTL exceeded in transit on L3 switch',
      });
      return true;
    }

    this.forwardRoutedIpv4({ ...pkt, ttl: pkt.ttl - 1 }, vlan);
    return true;
  }
}
