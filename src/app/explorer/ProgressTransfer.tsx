import { useState } from 'react';
import { exportSkills, importSkills, readSkills } from '../../storage/discovery';
import type { SkillRecord } from '../../discovery/progress';
import { copyJsonToClipboard } from '../../storage/file-io';

export function ProgressTransfer({
  records,
  onChange,
}: {
  records: SkillRecord[];
  onChange: (skills: SkillRecord[]) => void;
}) {
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const copy = async () => {
    setBusy(true);
    try {
      const text = exportSkills(await readSkills());
      setCode(text);
      setNotice(
        (await copyJsonToClipboard(text))
          ? 'Copied. Paste this code into Explorer on your other app.'
          : 'Select the code below and copy it.',
      );
    } catch {
      setNotice('Could not read saved progress. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  async function restore() {
    setBusy(true);
    try {
      const count = await importSkills(code);
      onChange(await readSkills());
      setCode('');
      setNotice(
        count
          ? 'Imported progress for ' + count + ' missions. Your existing attempts were kept.'
          : 'These missions already have progress here. Nothing changed.',
      );
    } catch {
      setNotice('Could not import. Check the whole Explorer code and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="ex-transfer">
      <summary>Move saved progress</summary>
      <p>
        Copy your progress code here, then paste it in the other app under On this device. It adds missing
        missions only. Keep this code private on shared phones.
      </p>
      <button disabled={busy || !records.length} onClick={copy}>
        Copy my progress
      </button>
      <p>
        <label>
          Explorer progress code
          <textarea
            maxLength={24000}
            spellCheck={false}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setNotice('');
            }}
          />
        </label>
      </p>
      <button disabled={busy || !code.trim()} onClick={restore}>
        Import missing missions
      </button>
      <p role="status">{notice}</p>
    </details>
  );
}
