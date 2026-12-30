import { buildScene, cable, type Scene } from './scenes';
import type { Trip } from './probe';

export const forms = {
  A: ['Sun', 'Moon', 'Star', 'Cloud'],
  B: ['Kite', 'Boat', 'Train', 'Bus'],
  C: ['Book', 'Pen', 'Bag', 'Ruler'],
} as const;
export type Form = keyof typeof forms;

export function buildPilotForm(form: Form): Scene {
  const s = buildScene('D04', 'guided');
  const [H1, H2, H3, H4] = forms[form];
  s.names = { H1, H2, H3, H4, S1: 'Switch' };
  s.goals = [
    ['H1', 'H2'],
    ['H3', 'H4'],
  ];
  s.layout = form === 'A' ? 'rows' : form === 'B' ? 'columns' : 'corners';
  for (const [host, sw] of s.allowed) s.network.connect(host, sw);
  s.network.disconnect(cable(s, form === 'B' ? 'H1' : 'H2', 'S1')!.id);
  return s;
}
export function formPassed(s: Scene, trips: Trip[]) {
  return s.goals.every(([a, b]) =>
    trips.some(
      (t) =>
        t.result.ok &&
        !t.interrupted &&
        t.revision === s.revision &&
        ((t.from === a && t.to === b) || (t.from === b && t.to === a)),
    ),
  );
}
