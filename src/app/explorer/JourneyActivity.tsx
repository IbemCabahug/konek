import { useEffect, useRef, useState } from 'react';
import {
  buildJourney, readJourney, repairJourney, runJourney, type JourneyId,
} from '../../discovery/journeyWorld';
import type { CaseId } from '../../discovery/scenes';
import { TripPlayer } from './TripPlayer';

interface JourneyProps {
  id: JourneyId;
  variant: CaseId;
  variation: number;
  onSolved: () => void;
  onAssist: () => Promise<void>;
  busy: boolean;
}

export function JourneyActivity({ id, variant, variation, onSolved, onAssist, busy }: JourneyProps) {
  const [journey] = useState(() => buildJourney(id, variant, variation));
  const [result, setResult] = useState<ReturnType<typeof runJourney>>();
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [assisting, setAssisting] = useState(false);
  const pending = useRef(false);
  const prompt = useRef<HTMLHeadingElement>(null);
  const { names, revision } = journey.scene;
  const evidence = result && readJourney(journey, result);
  const check = evidence && evidence.checks[step];
  const school = id === 'D20';
  const freshResult = result?.trip.revision === revision;
  const reducedMotion = typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (check) prompt.current?.focus();
  }, [check?.question]);

  const run = () => {
    const next = runJourney(journey);
    setResult(next);
    setNotice(next.trip.interrupted ? 'The test stopped. Try again.' : '');
  };

  const choose = async (choice: string) => {
    if (busy || pending.current || !check || tried.includes(choice)) return;
    if (choice === check.correct) {
      setTried([]);
      setNotice('');
      if (step === evidence!.checks.length - 1) onSolved();
      else setStep(step + 1);
      return;
    }
    pending.current = true;
    setAssisting(true);
    try {
      await onAssist();
      setTried((previous) => [...previous, choice]);
      setNotice(check.retry);
    } finally {
      pending.current = false;
      setAssisting(false);
    }
  };

  return (
    <section aria-label="Message experiment">
      <p>Send a test from {names[journey.from]} to {names[journey.to]}.</p>
      {journey.cachedFirst && <p>{names[journey.from]} already sent a message. The second test clears the saved addresses before sending.</p>}
      {school && <p>Also test {names[journey.from]} to {names[journey.nearby]} to check the nearby connection.</p>}
      <div className="ex-row">
        <button className="ex-main" disabled={busy || assisting || (freshResult && !result?.trip.interrupted)} onClick={run}>
          {school ? 'Test near and far' : id === 'D16' ? 'Compare two tests' : 'Send a test'}
        </button>
      </div>
      {freshResult && result && (
        <div role="status">
          {school && <p>Nearby trip · {result.control?.result.ok ? 'Reply' : 'No reply'}</p>}
          <p>{school ? 'Far trip · ' : ''}{result.trip.result.ok ? names[journey.to] + ' replied.' : 'No reply.'}</p>
        </div>
      )}
      {school && result && (
        <>
          <h2>Cables to the router</h2>
          <ul className="ex-scores">
            {journey.links.map((link) => (
              <li key={link.id}>{names[link.a]} ↔ {names[link.b]} · {link.connected ? 'Connected' : 'Unplugged'}</li>
            ))}
          </ul>
          {journey.links.filter((link) => !link.connected).map((link) => (
            <button key={link.id} disabled={busy} onClick={() => {
              if (repairJourney(journey, link.id)) setNotice('Cable connected. Test both trips again.');
            }}>
              Connect {names[link.a]} to {names[link.b]}
            </button>
          ))}
        </>
      )}
      {freshResult && result && (
        <TripPlayer key={revision} trip={result.trip} names={names} reducedMotion={reducedMotion} />
      )}
      {evidence && check && (
        <>
          <h2>What the test recorded</h2>
          <ol className="ex-scores">{evidence.records.map((record, i) => <li key={i}>{record}</li>)}</ol>
          <h2 tabIndex={-1} ref={prompt}>{check.question}</h2>
          <div className="ex-answers">
            {check.options.map((option) => (
              <button key={option} disabled={busy || assisting || tried.includes(option)} onClick={() => void choose(option)}>
                {option}{tried.includes(option) && ' · Already tried'}
              </button>
            ))}
          </div>
        </>
      )}
      {notice && <p role="status" className="ex-feedback">{notice}</p>}
    </section>
  );
}
