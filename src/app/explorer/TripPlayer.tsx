import { useEffect, useState } from 'react';
import type { Trip } from '../../discovery/probe';

export function TripPlayer({
  trip,
  names,
  reducedMotion,
}: {
  trip: Pick<Trip, 'to' | 'transfers'>;
  names: Record<string, string>;
  reducedMotion: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reducedMotion);
  const steps = trip.transfers;
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing || index >= last || reducedMotion) return;
    const timer = window.setTimeout(() => setIndex((i) => Math.min(i + 1, last)), 950);
    return () => window.clearTimeout(timer);
  }, [index, last, playing, reducedMotion]);
  if (!steps.length) return null;
  const step = steps[index];
  const returning = steps.slice(0, index + 1).some((t) => t.kind === 'icmp' && t.fromDeviceId === trip.to);
  const label =
    step.kind === 'tcp'
      ? 'Page connection'
      : step.kind === 'ndp'
        ? 'Finding a neighbor'
        : step.kind === 'arp'
          ? 'Finding an address'
          : returning
            ? 'Reply'
            : 'Test message';
  const jump = (i: number) => {
    setPlaying(false);
    setIndex(i);
  };
  return (
    <section className="ex-trip" aria-label="Message journey">
      <small>
        {label} · {index + 1} of {steps.length}
      </small>
      <div className="ex-route">
        {names[step.fromDeviceId] ?? step.fromDeviceId}
        <span className="ex-path" aria-label="to">
          <i key={index} className={playing && !reducedMotion ? 'moving' : ''}>
            ✉
          </i>
        </span>
        {names[step.toDeviceId] ?? step.toDeviceId}
      </div>
      <div className="ex-row">
        <button disabled={!index} onClick={() => jump(index - 1)}>
          Previous
        </button>
        <button
          onClick={() => {
            if (playing && index < last) setPlaying(false);
            else {
              setIndex(0);
              setPlaying(!reducedMotion);
            }
          }}
        >
          {playing && index < last ? 'Pause' : 'Replay'}
        </button>
        <button disabled={index >= last} onClick={() => jump(index + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
