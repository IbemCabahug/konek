import { useState } from 'react';
import { buildPilotForm, formPassed, type Form } from '../../discovery/pilotForms';
import { probe, type Trip } from '../../discovery/probe';
import { editScene } from '../../discovery/scenes';
import { ExplorerBoard } from './ExplorerBoard';

export function PilotView({ form, exit }: { form: Form; exit: () => void }) {
  const [scene] = useState(() => buildPilotForm(form));
  const [trips, setTrips] = useState<Trip[]>([]);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState('');
  const [a, b] = scene.goals.map((pair) => pair.map((id) => scene.names[id]).join(' and '));
  return (
    <main className="explorer">
      <div className="ex-wrap">
        <header>
          <strong>Form {form} · Guest</strong>
          <button onClick={exit}>Exit form</button>
        </header>
        <section className="ex-card">
          <h1>Can they talk?</h1>
          <p>
            Help {a} talk. Keep {b} connected.
          </p>
          <ExplorerBoard
            scene={scene}
            editable={!done}
            onEdit={(edit) => {
              if (!editScene(scene, edit)) return setNotice('That connection is unavailable.');
              setNotice('Network changed.');
              setTrips([]);
            }}
          />
          {done ? (
            <p role="status">
              {formPassed(scene, trips) ? 'Both pairs replied.' : 'Two replies have not been confirmed.'}
            </p>
          ) : (
            <>
              <div className="ex-answers">
                {scene.goals.map(([from, to]) => (
                  <button
                    key={from}
                    onClick={() => {
                      const t = probe(scene, from, to);
                      setNotice(
                        t.interrupted
                          ? 'Try again.'
                          : scene.names[to] + (t.result.ok ? ' replied.' : ' did not reply.'),
                      );
                      setTrips((old) => [...old.filter((x) => x.to !== to), t]);
                    }}
                  >
                    Test {scene.names[from]} → {scene.names[to]}
                  </button>
                ))}
              </div>
              <p role="status">{notice}</p>
              <button onClick={() => setDone(true)}>Finish assessment</button>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
