import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ExplorerView, MissionView } from '../src/app/explorer/ExplorerView';
import { begin } from '../src/discovery/lesson';
import { ExplorerBoard } from '../src/app/explorer/ExplorerBoard';
import { TripPlayer } from '../src/app/explorer/TripPlayer';
import { buildScene, editScene, missionIds, worlds } from '../src/discovery/scenes';
import { missionFor } from '../src/discovery/missions';
import { probe } from '../src/discovery/probe';
import { App } from '../src/app/App';
import { SkillMap } from '../src/app/explorer/SkillMap';

it('opens every activity, hides answers until explanation and connects every map step', () => {
  const empty = () => {};
  const map = renderToStaticMarkup(<SkillMap records={[]} start={empty} />);
  expect(map.match(/class="ex-world"/g)).toHaveLength(worlds.length);
  expect(map.match(/<article/g)).toHaveLength(missionIds.length);
  for (const [i, id] of missionIds.entries()) {
    const mission = missionFor(id);
    const render = (stage: 'predict' | 'experiment' | 'complete') =>
      renderToStaticMarkup(
        <MissionView
          onHome={empty}
          onLab={empty}
          onNext={empty}
          onPractice={empty}
          onRecord={async () => {}}
          onMap={empty}
          guest
          busy={false}
          banner={null}
          initial={{ ...begin(id, 'guided'), stage }}
        />,
      );
    const prediction = render('predict');
    expect(prediction).toContain('I’m not sure');
    expect(prediction).not.toContain('data-answer');
    const activity = render('experiment');
    if (i >= 20) expect(activity).toContain('data-action="test"');
    expect(activity).not.toContain('data-answer');
    const complete = render('complete');
    expect(complete).toContain('Practice in ' + mission.lab);
    expect(complete).toContain('All missions');
    expect(complete).toContain('Redo this activity');
    expect(complete).toContain('Try it on your own · ' + id);
    if (missionIds[i + 1]) expect(complete).toContain('Next · ' + missionIds[i + 1]);
    else expect(complete).not.toContain('Next · D');
  }
});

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
