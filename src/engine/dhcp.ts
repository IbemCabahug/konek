import type { IpDevice } from './ipdevice';
import type { DhcpApp } from './types';
import { ipToString } from './ip';

const DHCP_TIMEOUT_MS = 2500;

export function runDhcpRenew(
  device: IpDevice,
  write: (message: string) => void,
  done: () => void,
  port = device.dhcpClientPort,
): { cancel: () => void } | null {
  if (device.dhcpRequest) {
    write('A DHCP request is already running on this device.\n');
    done();
    return null;
  }
  const iface = port
    ? device.getInterface(port)
    : device.interfaces.find((i) => !i.parent && i.operationalUp);
  if (!iface?.operationalUp || iface.parent) {
    write('DHCP needs an active Ethernet connection or Wi-Fi association.\n');
    done();
    return null;
  }

  const scheduler = device.network.scheduler;
  const xid = device.nextDhcpXid();
  let offer: DhcpApp | null = null;
  const finish = (message: string) => {
    if (device.dhcpRequest !== request) return;
    device.dhcpRequest = null;
    device.dhcpListeners.delete(receive);
    scheduler.cancel(timer);
    write(message);
    done();
  };
  const receive = (app: DhcpApp) => {
    if (app.xid !== xid || app.clientMac !== iface.mac || app.yourIp === undefined ||
      app.serverIp === undefined || app.prefix === undefined) return;
    if (!offer && app.op === 'offer') {
      offer = app;
      write(`DHCPOFFER: ${ipToString(app.yourIp)}/${app.prefix} from ${ipToString(app.serverIp)}\n`);
      device.sendDhcpClient(iface, { ...app, op: 'request' });
    } else if (app.op === 'ack' && app.serverIp === offer?.serverIp && app.yourIp === offer.yourIp) {
      device.bindDhcp(iface.name, app);
      finish(`DHCPACK: bound ${ipToString(app.yourIp)}/${app.prefix}` +
        (app.router != null ? ` gw=${ipToString(app.router)}` : '') +
        (app.dns != null ? ` dns=${ipToString(app.dns)}` : '') + '\n');
    }
  };

  const request = { port: iface.name, cancel: () => finish('DHCP request cancelled.\n') };
  const timer = scheduler.schedule(DHCP_TIMEOUT_MS, () => {
    finish('DHCP timed out. Check the client link, VLAN and server pool.\n');
  });
  device.dhcpRequest = request;
  device.dhcpListeners.add(receive);
  write(`DHCPDISCOVER on ${iface.name} (${iface.mac})...\n`);
  if (!device.sendDhcpClient(iface, { kind: 'dhcp', op: 'discover', xid, clientMac: iface.mac })) {
    finish('DHCP failed: unable to send the request.\n');
    return null;
  }
  return request;
}
