import type { Device } from '../engine/device';
import { Host, ServerDevice } from '../engine/ipdevice';
import { HostCliSession } from './host-cli';
import { IosCliSession } from './ios-cli';
import type { CliSession } from './types';

export * from './types';
export * from './host-cli';
export * from './ios-cli';
export * from './traceroute-runner';
export * from './service-runners';

export function createCliSession(device: Device): CliSession {
  if (device instanceof Host || device instanceof ServerDevice) {
    return new HostCliSession(device);
  }
  return new IosCliSession(device);
}
