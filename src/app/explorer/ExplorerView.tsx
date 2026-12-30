import { useEffect, useRef, useState } from 'react';
import { advance, begin, canEdit, type Attempt, type LessonAction } from '../../discovery/lesson';
import { nextCase, recordAttempt, type SkillRecord } from '../../discovery/progress';
import { readSkills, writeSkill } from '../../storage/discovery';
import { SkillMap, milestone } from './SkillMap';
import type { Form } from '../../discovery/pilotForms';
import { PilotView } from './PilotView';
import { explainTrip } from '../../discovery/feedback';
import { missionFor } from '../../discovery/missions';
import { probe } from '../../discovery/probe';
import {
  buildScene,
  editScene,
  evaluateGoal,
  type CableEdit,
  type MissionId,
  type CaseId,
  type Pair,
} from '../../discovery/scenes';
import { address, ExplorerBoard } from './ExplorerBoard';
import { TripPlayer } from './TripPlayer';
import './explorer.css';

export interface ExplorerProps {
  onHome: () => void;
  onStartB01: () => void;
}

export function ExplorerView({ onHome, onStartB01 }: ExplorerProps) {
  const [mode, setMode] = useState<'guest' | 'device' | 'temporary' | 'loading'>();
  const [records, setRecords] = useState<SkillRecord[]>([]);
  const [form, setForm] = useState<Form>();
  const [current, setCurrent] = useState<Attempt>();
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const saving = useRef(false);
  const enter = async () => {
    setMode('loading');
    try {
      setRecords(await readSkills());
      setMode('device');
    } catch {
      setMode('temporary');
    }
  };
  const start = (id: MissionId, variant: CaseId) => {
    const r = records.find((item) => item.missionId === id);
    setCurrent(begin(id, variant, r?.variation));
  };
  const save = async (s: Attempt) => {
    if (saving.current) return;
    const now = Date.now();
    const update = (record: SkillRecord) =>
      setRecords((prev) => [...prev.filter((r) => r.missionId !== s.id), record]);
    const local = () =>
      update(
        recordAttempt(
          records.find((r) => r.missionId === s.id),
          s,
          now,
        ),
      );
    if (mode !== 'device') return local();
    saving.current = true;
    setBusy(true);
    try {
      update(await writeSkill(s, now));
    } catch {
      setMode('temporary');
      // Never disclose a saved challenge's answer if its assistance mark
      // could not be committed. Offer help on a separate guided example.
      if (s.variant !== 'guided' && (s.hints || s.firstCorrect === false)) {
        setFallback(true);
        setCurrent(begin(s.id, 'guided', s.variation));
      } else local();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const banner =
    mode === 'temporary' ? (
      <p role="alert">
        Progress is temporary. Offline storage is unavailable.
        {fallback && ' We opened a guided example so you can get help without changing your saved challenge.'}
      </p>
    ) : null;
  if (form) return <PilotView form={form} exit={() => setForm(undefined)} />;
  if (current)
    return (
      <MissionView
        key={current.id + current.variant + current.variation}
        initial={current}
        onHome={onHome}
        onStartB01={onStartB01}
        onMap={() => {
          setCurrent(undefined);
          setFallback(false);
        }}
        onRecord={save}
        guest={mode === 'guest'}
        busy={busy}
        record={records.find((r) => r.missionId === current.id)}
        onPractice={() =>
          start(current.id, nextCase(records.find((r) => r.missionId === current.id)!, Date.now()))
        }
        banner={banner}
      />
    );
  return (
    <main className="explorer">
      <div className="ex-wrap">
        <header>
          <button onClick={onHome}>‹ Home</button>
          <strong>Explorer</strong>
        </header>
        <section className="ex-card">
          <small>Network discovery</small>
          <h1>Start with a cable</h1>
          {!mode ? (
            <>
              <p>Help two computers talk. Make a guess, try it and see what happens.</p>
              <button className="ex-main" onClick={enter}>
                On this device
              </button>
              <p className="ex-note">Save progress here. Anyone using this device can see it.</p>
              <button style={{ width: '100%' }} onClick={() => setMode('guest')}>
                Guest practice
              </button>
              <p className="ex-note">Sharing a phone? Leave no progress when you go Home.</p>
            </>
          ) : mode === 'loading' ? (
            <p role="status">Opening missions…</p>
          ) : (
            <>
              {banner}
              <p>
                {mode === 'guest' ? 'Guest practice · progress clears on Home' : 'Practice at your own pace.'}
              </p>
              <SkillMap
                records={records}
                start={start}
                onForm={mode === 'guest' && import.meta.env.VITE_EXPLORER_PILOT === '1' ? setForm : undefined}
              />
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export function MissionView({
  initial,
  onHome,
  onStartB01,
  onPractice,
  onRecord,
  guest,
  busy,
  record,
  onMap,
  banner,
}: ExplorerProps & {
  initial: Attempt;
  onPractice: () => void;
  onRecord: (s: Attempt) => Promise<void>;
  guest: boolean;
  busy: boolean;
  record?: SkillRecord;
  onMap: () => void;
  banner: React.ReactNode;
}) {
  const [s, setState] = useState(initial);
  const [scene, setScene] = useState(() => buildScene(s.id, s.variant, s.variation));
  const [notice, setNotice] = useState('');
  const mission = missionFor(s.id);
  const [from, to] = scene.goals[0];
  const guided = s.variant === 'guided';
  const comparing = s.id === 'D03' || s.id === 'D05';
  const beforeCut = s.baseline && s.revision === 0 && scene.breakPair;
  const heading = useRef<HTMLHeadingElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const feedback = s.trip && explainTrip(scene, s.trip);
  const answer = mission.answers.find((a) => a.id === s.answer);
  const predicting = s.stage === 'predict';
  const testing = s.stage === 'experiment' || s.stage === 'observe';
  useEffect(() => {
    if (s.stage === 'explain') question.current?.focus();
    else if (s.stage === 'predict' || s.stage === 'complete' || (s.seq === 0 && s.revision === 0))
      heading.current?.focus();
  }, [s.stage, s.attempt, s.seq, s.revision]);
  const send = async (action: LessonAction) => {
    if (busy) return;
    const next = advance(s, action);
    if (next.attempt !== s.attempt) setScene(buildScene(next.id, next.variant, next.variation));
    if (
      next !== s &&
      (next.hints > s.hints ||
        (next.stage === 'explain' && (guided || next.firstCorrect === false)) ||
        next.stage === 'complete')
    )
      await onRecord(next);
    setNotice('');
    setState(next);
  };
  const edit = (action: CableEdit) => {
    if (!editScene(scene, action)) {
      setNotice('That connection is unavailable. Unplug a cable first.');
      return;
    }
    send({ type: 'edit', revision: scene.revision });
  };
  const test = (pairs: Pair[] = scene.goals) => {
    const trips = pairs.map(([a, b]) => probe(scene, a, b));
    if (trips.some((t) => t.interrupted)) return setNotice('The test stopped. Try again.');
    send({
      type: 'observe',
      trip: trips[0],
      trips,
      metGoal: evaluateGoal(scene, trips).passed,
      attempt: s.attempt,
      seq: s.seq + 1,
    });
  };
  const goal = scene.goals.map(([, dest]) => scene.names[dest]).join(' and ');
  const task = 'Help ' + scene.names[from] + ' get a reply from ' + goal + '.';
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <main className="explorer">
      <div className="ex-wrap">
        <header>
          <button onClick={onHome}>‹ Home</button>
          <strong>Explorer</strong>
          <button onClick={() => send({ type: 'retry' })}>Retry</button>
        </header>
        {banner}
        <fieldset disabled={busy} className="ex-card">
          <small>
            {guided ? 'Discover' : s.variant === 'review' ? 'Review' : 'Your turn'} · {s.id}
          </small>
          <h1 tabIndex={-1} ref={heading}>
            {mission.title}
          </h1>
          <p>{guided ? mission.story : task}</p>
          {guided && !predicting && s.id !== 'D01' && <p>{task}</p>}
          <ExplorerBoard
            key={s.attempt}
            scene={scene}
            editable={testing && canEdit(s) && !beforeCut}
            onEdit={edit}
          />
          <div role="status">
            {notice && <p>{notice}</p>}
            {s.trips.length > 1 ? (
              <ul className="ex-scores">
                {s.trips.map((t) => (
                  <li key={t.to}>
                    {scene.names[t.from]} → {scene.names[t.to]} · {t.result.ok ? 'Reply' : 'No reply'}
                  </li>
                ))}
              </ul>
            ) : (
              feedback && (
                <p className="ex-feedback">
                  <strong>{feedback.observation}</strong>{' '}
                  {s.id === 'D02' && s.trip?.to !== to
                    ? 'That message reached the wrong person. Try another address.'
                    : feedback.next}
                </p>
              )
            )}
            {answer && <p className="ex-feedback">{answer.feedback}</p>}
          </div>
          {predicting && (
            <>
              <h2>{mission.prediction}</h2>
              <div className="ex-row">
                {(['yes', 'no', 'unsure'] as const).map((choice, i) => (
                  <button key={choice} onClick={() => send({ type: 'predict', choice })}>
                    {['Yes', 'No', 'I’m not sure'][i]}
                  </button>
                ))}
              </div>
              <p className="ex-note">Make a guess. You can’t lose points.</p>
            </>
          )}
          {testing && (
            <>
              {s.id === 'D02' ? (
                <>
                  <h2>Which address belongs to {scene.names[to]}?</h2>
                  <div className="ex-answers">
                    {['H2', 'H3']
                      .sort((a, b) => address(scene, a).localeCompare(address(scene, b)))
                      .map((id) => (
                        <button key={id} onClick={() => test([['H1', id]])}>
                          {address(scene, id)}
                        </button>
                      ))}
                  </div>
                </>
              ) : beforeCut ? (
                <button
                  className="ex-main"
                  onClick={() => edit({ type: 'disconnect', a: beforeCut[0], b: beforeCut[1] })}
                >
                  Unplug {scene.names[beforeCut[0]]} from {scene.names[beforeCut[1]]}
                </button>
              ) : (
                <>
                  {guided && !canEdit(s) && (
                    <p>
                      {s.revision
                        ? 'Which trip still works?'
                        : 'Let’s find out. Try sending a message first.'}
                    </p>
                  )}
                  {comparing && s.compared && <p>Can you get both replies?</p>}
                  <button className="ex-main" onClick={() => test()}>
                    {scene.goals.length > 1 ? 'Test all trips' : 'Send a test'}
                  </button>
                </>
              )}
            </>
          )}
          {s.trip && s.stage !== 'complete' && (
            <TripPlayer key={s.seq} names={scene.names} trip={s.trip} reducedMotion={reduced} />
          )}
          {s.stage === 'explain' && (
            <>
              <h2 ref={question} tabIndex={-1}>
                {mission.question}
              </h2>
              <div className="ex-answers">
                {mission.answers.map((a) => (
                  <button key={a.id} onClick={() => send({ type: 'explain', choice: a.id })}>
                    {a.text}
                  </button>
                ))}
              </div>
            </>
          )}
          {s.stage === 'complete' && (
            <>
              <h2>{guided ? 'You figured it out!' : 'You finished the challenge!'}</h2>
              <p>
                {milestone(record)} ·{' '}
                {guided
                  ? 'Try a different setup.'
                  : s.hints ||
                      !s.firstCorrect ||
                      record?.blocked.includes(s.variant) ||
                      record?.variation !== s.variation
                    ? 'Try a fresh challenge without clues.'
                    : 'You solved a new case.'}
              </p>
              {guided ? (
                <button className="ex-main" onClick={onPractice}>
                  Try it on your own
                </button>
              ) : (
                <>
                  <p>{mission.bridge}</p>
                  {guest && <p>Leaving Guest practice opens a regular lab that saves on this device.</p>}
                  <button className="ex-main" onClick={onStartB01}>
                    Try B01
                  </button>
                </>
              )}
            </>
          )}
        </fieldset>
        <button className="ex-map-back" disabled={busy} onClick={onMap}>
          All missions
        </button>
        {testing && (
          <aside>
            {s.hints > 0 && (
              <p role="status">
                {s.hints === 3 ? 'Show me · ' : ''}
                {mission.clues[s.hints - 1]}
              </p>
            )}
            {s.hints < 3 && (
              <div className="ex-row">
                {s.hints < 2 && (
                  <button onClick={() => send({ type: 'hint' })}>{s.hints ? 'Another hint' : 'Hint'}</button>
                )}
                <button onClick={() => send({ type: 'reveal' })}>Show me</button>
              </div>
            )}
          </aside>
        )}
      </div>
    </main>
  );
}
