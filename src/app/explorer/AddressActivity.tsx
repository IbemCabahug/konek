import { useEffect, useRef, useState } from 'react';
import {
  buildAddressCase,
  runAddressChecks,
  type AddressEvidence,
  type AddressMissionId,
} from '../../discovery/addressWorld';
import type { CaseId } from '../../discovery/scenes';
import './address-world.css';

interface AddressActivityProps {
  id: AddressMissionId;
  variant: CaseId;
  variation: number;
  onSolved: () => void;
  onAssist: () => Promise<void>;
  busy: boolean;
}

export function AddressActivity(props: AddressActivityProps) {
  const { id, variant, variation } = props;
  return <AddressCaseActivity key={`${id}-${variant}-${variation}`} {...props} />;
}

function AddressCaseActivity({ id, variant, variation, onSolved, busy }: AddressActivityProps) {
  const scene = buildAddressCase(id, variant, variation);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [evidence, setEvidence] = useState<AddressEvidence>();
  const [started, setStarted] = useState(false);
  const [dirty, setDirty] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const guided = variant === 'guided';
  useEffect(() => {
    if (evidence) resultHeading.current?.focus();
  }, [evidence]);
  const run = () => {
    setEvidence(runAddressChecks(scene, choices));
    setStarted(true);
    setDirty(false);
  };
  const choose = (setting: string, value: string) => {
    setChoices((previous) => ({ ...previous, [setting]: value }));
    setEvidence(undefined);
    setDirty(true);
  };
  const noLease = evidence?.addresses[0].value === 'No address';
  const dhcp = id === 'D12' || id === 'D15';

  return (
    <section className="ex-address-activity" aria-label="Computer settings and test results">
      <ul className="ex-address-notes">
        {scene.notes.map((note) => <li key={note}>{note}</li>)}
      </ul>
      {(!guided || started) && (
        <div className="ex-address-settings">
          {scene.settings.map((setting) => (
            <div key={setting.id} role="group" aria-label={setting.label}>
              <p><strong>{setting.label}</strong></p>
              <div className="ex-row">
                {setting.options.map((option) => {
                  const selected = (choices[setting.id] ?? setting.initial) === option.value;
                  return (
                    <button
                      key={option.value}
                      disabled={busy}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => { if (!selected) choose(setting.id, option.value); }}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      {guided && !started && <p>Try the connections once with the starting settings.</p>}
      <div role="status" aria-atomic="true">
        {dirty && <p>Settings changed. Run the checks to see what happens.</p>}
        {evidence && (
          <>
            <h2 ref={resultHeading} tabIndex={-1}>What happened</h2>
            <ul className="ex-address-notes">
              {evidence.addresses.map(({ name, value }) => <li key={name}>{name} · {value}</li>)}
            </ul>
            {evidence.dhcpSteps.length > 0 && <p>{evidence.dhcpSteps.join(' → ')}</p>}
            <ul className="ex-address-notes">
              {evidence.checks.map((check) => (
                <li key={check.label}>
                  <strong>{check.ok ? 'Reply' : 'No reply'}</strong> · {check.label}
                  {check.ok && check.hops.includes('Router') && <small>Path · {check.hops.join(' → ')}</small>}
                </li>
              ))}
            </ul>
            {!evidence.solved && (
              <p className="ex-note">
                {dhcp && noLease
                  ? evidence.dhcpSteps.length
                    ? 'The computer asked for an address. The server did not confirm a loan.'
                    : 'The computer has no address yet. It has not asked the server.'
                  : 'Look at which trips got a reply. Change a setting and check again.'}
              </p>
            )}
          </>
        )}
      </div>
      {evidence?.solved ? (
        <button type="button" className="ex-main" disabled={busy} onClick={onSolved}>Explain what happened</button>
      ) : (
        <button type="button" className="ex-main" disabled={busy || (started && !dirty)} onClick={run}>
          Run the checks
        </button>
      )}
    </section>
  );
}
