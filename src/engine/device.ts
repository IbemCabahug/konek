import type { Network } from './network';
import type { EthernetFrame } from './types';
import type { U32 } from './ip';
import type { U128 } from './ipv6';

export type DeviceKind = 'host' | 'switch' | 'l3switch' | 'router' | 'firewall' | 'server' | 'ap';
export type LinkMedium = 'ethernet' | 'wifi';

export class NetInterface {
  link: Link | null = null;
  up = true;
  ip: { addr: U32; prefix: number } | null = null;
  ipv6: { addr: U128; prefix: number } | null = null;
  parent: NetInterface | null = null;
  vlanId: number | null = null;

  constructor(
    public device: Device,
    public name: string,
    public mac: string,
    public medium: LinkMedium = 'ethernet',
  ) {}

  get operationalUp(): boolean {
    if (this.parent) {
      return this.up && this.parent.operationalUp && this.vlanId !== null;
    }
    return this.up && !this.errDisabled && this.link !== null && this.link.other(this).up &&
      !this.link.other(this).errDisabled && this.link.associationStatus.ok;
  }

  get errDisabled(): boolean {
    return this.device.isInterfaceErrDisabled(this.name);
  }

  send(frame: EthernetFrame): void {
    if (!this.operationalUp) return;
    if (this.parent) {
      if (this.parent.link && this.vlanId !== null) {
        this.parent.link.transmit(this.parent, { ...frame, vlanTag: this.vlanId });
      }
      return;
    }
    if (this.link) this.link.transmit(this, frame);
  }
}

export abstract class Device {
  abstract readonly kind: DeviceKind;
  interfaces: NetInterface[] = [];
  startupConfig: string | null = null;

  constructor(
    public network: Network,
    public id: string,
    public name: string,
  ) {}

  protected addInterfaces(
    prefix: string,
    count: number,
    startIndex = 0,
    medium: LinkMedium = 'ethernet',
  ): void {
    for (let i = 0; i < count; i++) {
      this.interfaces.push(
        new NetInterface(this, `${prefix}${startIndex + i}`, this.network.nextMac(), medium),
      );
    }
  }

  getInterface(name: string): NetInterface | null {
    return this.interfaces.find((i) => i.name === name) ?? null;
  }

  freeInterface(preferredMedium?: LinkMedium): NetInterface | null {
    if (preferredMedium) {
      return (
        this.interfaces.find((i) => !i.link && !i.parent && i.medium === preferredMedium) ?? null
      );
    }
    return (
      this.interfaces.find((i) => !i.link && !i.parent && i.medium === 'ethernet') ??
      this.interfaces.find((i) => !i.link && !i.parent) ??
      null
    );
  }

  abstract receiveFrame(iface: NetInterface, frame: EthernetFrame): void;

  isInterfaceErrDisabled(_name: string): boolean {
    return false;
  }
}

export class Link {
  associationCheck: (() => { ok: boolean; reason: string }) | null = null;

  constructor(
    public network: Network,
    public id: string,
    public a: NetInterface,
    public b: NetInterface,
    public latency = 80,
    public medium: LinkMedium = 'ethernet',
  ) {
    a.link = this;
    b.link = this;
  }

  get associationStatus(): { ok: boolean; reason: string } {
    if (this.medium !== 'wifi') return { ok: true, reason: 'wired' };
    return this.associationCheck ? this.associationCheck() : { ok: true, reason: 'associated' };
  }

  other(i: NetInterface): NetInterface {
    return i === this.a ? this.b : this.a;
  }

  transmit(from: NetInterface, frame: EthernetFrame): void {
    if (!this.associationStatus.ok) return;
    const to = this.other(from);
    this.network.emitWire(this, from.device, to.device, frame);
    this.network.scheduler.schedule(this.latency, () => {
      if (
        from.up &&
        to.up &&
        !from.errDisabled &&
        !to.errDisabled &&
        from.link === this &&
        to.link === this &&
        this.associationStatus.ok
      ) {
        to.device.receiveFrame(to, frame);
      }
    });
  }

  detach(): void {
    this.a.link = null;
    this.b.link = null;
  }
}
