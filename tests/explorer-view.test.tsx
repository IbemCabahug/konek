import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ExplorerView, MissionView } from '../src/app/explorer/ExplorerView';
import { begin } from '../src/discovery/lesson';
import { ExplorerBoard } from '../src/app/explorer/ExplorerBoard';
import { TripPlayer } from '../src/app/explorer/TripPlayer';
import { buildScene, editScene } from '../src/discovery/scenes';
import { probe } from '../src/discovery/probe';
import { App } from '../src/app/App';
import { SkillMap } from '../src/app/explorer/SkillMap';

it('offers Explorer by default and reserves forms for the facilitator', () => {
  expect(renderToStaticMarkup(<App />).includes('New to networks?')).toBe(
    import.meta.env.VITE_EXPLORER !== '0',
  );
  const map = (pilot: boolean) =>
    renderToStaticMarkup(<SkillMap records={[]} start={() => {}} onForm={pilot ? () => {} : undefined} />);
  expect(map(false)).not.toContain('Form A');
  expect(map(true)).toContain('Form A');
});

it('introduces the goal and two named computers without technical controls or answers', () => {
  const props = { onHome: () => {}, onLab: () => {} };
  expect(renderToStaticMarkup(<ExplorerView {...props} />)).toContain('Guest practice');
  const html = renderToStaticMarkup(
    <MissionView
      {...props}
      initial={begin('D01', 'guided')}
      onMap={() => {}}
      onPractice={() => {}}
      onNext={() => {}}
      onRecord={async () => {}}
      guest
      busy={false}
      banner={null}
    />,
  );
  expect(html).toContain('A first hello');
  expect(html).toMatch(/Mia.*Carlo/);
  expect(html).toContain('I’m not sure');
  expect(html).not.toMatch(/Terminal|website|192\.168/);
});

it('offers a cable control and can replay evidence without motion or a new probe', () => {
  const scene = buildScene('D01', 'guided');
  const board = () => renderToStaticMarkup(<ExplorerBoard scene={scene} editable onEdit={() => {}} />);
  expect(board()).toContain('Connect');
  editScene(scene, { type: 'connect', a: 'PC1', b: 'PC2' });
  expect(board()).toContain('Unplug');
  const trip = probe(scene, 'PC1', 'PC2');
  const now = scene.network.now;
  const player = renderToStaticMarkup(<TripPlayer trip={trip} names={scene.names} reducedMotion />);
  expect(player).toContain('Next');
  expect(player).toContain('Previous');
  expect(scene.network.now).toBe(now);
});

it('offers device list selection without dragging or using the diagram', () => {
  const scene = buildScene('D03', 'a');
  const html = renderToStaticMarkup(<ExplorerBoard scene={scene} editable onEdit={() => {}} />);
  expect(html).toContain('Device list');
  expect(html).toContain('Choose Switch');
});
it('celebrates an independent review when the next case has rotated', () => {
  const html = renderToStaticMarkup(
    <MissionView
      onHome={() => {}}
      onLab={() => {}}
      onNext={() => {}}
      onPractice={() => {}}
      onRecord={async () => {}}
      onMap={() => {}}
      guest={false}
      busy={false}
      banner={null}
      initial={{ ...begin('D07', 'review'), stage: 'complete', firstCorrect: true }}
      record={{
        missionId: 'D07',
        version: 1,
        variation: 1,
        last: 'review',
        blocked: [],
        discovered: 1,
        understood: 2,
        applied: 3,
        reviewDay: 1,
      }}
    />,
  );
  expect(html).toContain('Review complete');
  expect(html).not.toContain('without clues');
});
