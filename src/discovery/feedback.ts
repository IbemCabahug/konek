import type { Scene } from './scenes';
import type { Trip } from './probe';

export interface Feedback {
  observation: string;
  next: string;
}

export function explainTrip(scene: Scene, trip: Trip): Feedback {
  if (trip.interrupted) return { observation: 'Test interrupted.', next: 'Please try the test again.' };
  if (trip.result.ok)
    return {
      observation: scene.names[trip.to] + ' answered!',
      next: 'Your test got there and a reply came back.',
    };
  const loose = [trip.from, trip.to].some((id) => !scene.network.devices.get(id)?.getInterface('eth0')?.link);
  return {
    observation: 'No reply yet.',
    next:
      loose && scene.variant === 'guided'
        ? 'Look at the gap between the computers. Can you connect them?'
        : 'Which connection could we check?',
  };
}
