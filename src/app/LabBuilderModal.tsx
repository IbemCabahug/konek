import { useState } from 'react';
import { serializeNetwork, type Network } from '../engine';
import type { CustomLabFile, LabCheck } from '../labs';
import {
  buildStarterCustomLab,
  copyJsonToClipboard,
  downloadOrShareJson,
  exportCustomLabJson,
  validateLabCheckReferences,
} from '../storage';

interface LabBuilderModalProps {
  network: Network;
  positions: Record<string, { x: number; y: number }>;
  defaultTitle: string;
  onSaveCustomLab: (file: CustomLabFile) => Promise<void>;
  onNotify: (text: string, error?: boolean) => void;
  onClose: () => void;
}

type BuilderCheckKind =
  | 'ping'
  | 'ping6'
  | 'interfaceIPv4'
  | 'interfaceUp'
  | 'switchPortVlan'
  | 'wifiAssociated'
  | 'aclRulePresent'
  | 'natEnabled'
  | 'portSecurity';

export function LabBuilderModal({
  network,
  positions,
  defaultTitle,
  onSaveCustomLab,
  onNotify,
  onClose,
}: LabBuilderModalProps) {
  const starter = useState(() =>
    buildStarterCustomLab(defaultTitle, 'learning', serializeNetwork(network, positions), network),
  )[0];

  const [labId] = useState(starter.id);
  const [title, setTitle] = useState(starter.title);
  const [mode, setMode] = useState<'learning' | 'troubleshooting'>(starter.mode);
  const [objectivesText, setObjectivesText] = useState(starter.objectives.join('\n'));
  const [hintsText, setHintsText] = useState(starter.hints.join('\n'));
  const [explanation, setExplanation] = useState(starter.explanation);
  const [checks, setChecks] = useState<LabCheck[]>(starter.checks);
  const [err, setErr] = useState<string | null>(null);

  const devices = [...network.devices.values()];
  const firstDev = devices[0]?.id ?? 'H1';
  const secondDev = devices[1]?.id ?? firstDev;

  const [checkKind, setCheckKind] = useState<BuilderCheckKind>('ping');
  const [devA, setDevA] = useState(firstDev);
  const [devB, setDevB] = useState(secondDev);
  const [portA, setPortA] = useState(devices[0]?.interfaces[0]?.name ?? 'eth0');
  const [valA, setValA] = useState('192.168.10.10/24');
  const [valB, setValB] = useState('10');
  const refErrors = validateLabCheckReferences(checks, network);

  const portsFor = (devId: string) =>
    network.devices.get(devId)?.interfaces.map((i) => i.name) ?? ['eth0'];

  const handleSelectDevA = (nextId: string) => {
    setDevA(nextId);
    const ports = portsFor(nextId);
    setPortA(ports[0] ?? 'eth0');
  };

  const addCheck = () => {
    setErr(null);
    let next: LabCheck | null = null;
    if (checkKind === 'ping' || checkKind === 'ping6') {
      next = { check: checkKind, source: devA, destination: devB, success: true };
    } else if (checkKind === 'interfaceUp') {
      next = { check: 'interfaceUp', device: devA, port: portA };
    } else if (checkKind === 'interfaceIPv4') {
      const [addr, prefStr] = valA.trim().split('/');
      const prefix = Number(prefStr ?? 24);
      if (!addr || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
        setErr('Enter IPv4 CIDR like 192.168.10.10/24');
        return;
      }
      next = { check: 'interfaceIPv4', device: devA, port: portA, address: addr, prefix };
    } else if (checkKind === 'switchPortVlan') {
      const vid = Number(valB.trim());
      if (!Number.isInteger(vid) || vid < 1 || vid > 4094) {
        setErr('Enter a valid VLAN ID (1..4094)');
        return;
      }
      next = { check: 'switchPortVlan', device: devA, port: portA, mode: 'access', accessVlan: vid };
    } else if (checkKind === 'wifiAssociated') {
      next = { check: 'wifiAssociated', client: devA, ap: devB, ssid: valA.trim() || 'KONEK-Lab' };
    } else if (checkKind === 'aclRulePresent') {
      next = { check: 'aclRulePresent', device: devA, verdict: 'drop', proto: 'icmp' };
    } else if (checkKind === 'natEnabled') {
      next = { check: 'natEnabled', device: devA, outIface: portA };
    } else if (checkKind === 'portSecurity') {
      const max = Number(valB.trim() || '1');
      if (!Number.isInteger(max) || max < 1 || max > 16) {
        setErr('Enter Port Security Max MACs (1..16)');
        return;
      }
      next = { check: 'portSecurity', device: devA, port: portA, maxMacs: max };
    }
    if (next) setChecks((prev) => [...prev, next!]);
  };

  const buildFile = (): CustomLabFile | null => {
    const cleanTitle = title.trim();
    const objs = objectivesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const hints = hintsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!cleanTitle) {
      setErr('Title cannot be empty.');
      return null;
    }
    if (objs.length === 0) {
      setErr('Add at least one objective.');
      return null;
    }
    if (checks.length === 0) {
      setErr('Add at least one graded check.');
      return null;
    }
    if (refErrors.length > 0) {
      setErr(refErrors[0].message);
      return null;
    }
    return {
      schema: 'konek-lab',
      schemaVersion: 1,
      id: labId,
      mode,
      title: cleanTitle,
      objectives: objs,
      hints,
      explanation: explanation.trim() || `Custom exercise "${cleanTitle}".`,
      checks,
      project: serializeNetwork(network, positions),
    };
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Teacher Lab Builder">
      <div className="modal-box">
        <strong>Interactive Teacher Lab Builder</strong>
        <div className="muted">
          Configure objectives, hints, and graded checks for the current topology (`konek-lab` v1).
        </div>
        {err && <div className="status-banner error">{err}</div>}

        <div className="row">
          <input
            type="text"
            style={{ flex: 1 }}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Lab title"
            placeholder="Lab title"
          />
          <select
            aria-label="Lab mode"
            value={mode}
            onChange={(e) =>
              setMode(e.target.value === 'troubleshooting' ? 'troubleshooting' : 'learning')
            }
          >
            <option value="learning">Learning</option>
            <option value="troubleshooting">Troubleshooting</option>
          </select>
        </div>

        <label>
          <span className="muted">Objectives (one per line)</span>
          <textarea
            style={{ minHeight: 72 }}
            value={objectivesText}
            onChange={(e) => setObjectivesText(e.target.value)}
            aria-label="Lab objectives"
          />
        </label>

        <label>
          <span className="muted">Hints (one per line)</span>
          <textarea
            style={{ minHeight: 60 }}
            value={hintsText}
            onChange={(e) => setHintsText(e.target.value)}
            aria-label="Lab hints"
          />
        </label>

        <label>
          <span className="muted">Solution explanation</span>
          <input
            type="text"
            style={{ width: '100%' }}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            aria-label="Solution explanation"
          />
        </label>

        <div className="card">
          <strong>Graded checks ({checks.length})</strong>
          {checks.map((c, idx) => (
            <div key={idx} className="row" style={{ justifyContent: 'space-between' }}>
              <span className="mono" style={{ fontSize: 11 }}>
                #{idx + 1} {JSON.stringify(c)}
              </span>
              <button
                style={{ minHeight: 30, minWidth: 30, padding: '2px 8px' }}
                onClick={() => setChecks((p) => p.filter((_, i) => i !== idx))}
                aria-label={`Remove check ${idx + 1}`}
              >
                ×
              </button>
            </div>
          ))}

          {refErrors.length > 0 && (
            <div className="status-banner error" role="status">
              {refErrors.map((e, i) => (
                <div key={i}>{e.message}</div>
              ))}
            </div>
          )}
          <div className="row">
            <select
              aria-label="Check type"
              value={checkKind}
              onChange={(e) => setCheckKind(e.target.value as BuilderCheckKind)}
            >
              <option value="ping">Ping (IPv4)</option>
              <option value="ping6">Ping (IPv6)</option>
              <option value="interfaceIPv4">Interface IPv4</option>
              <option value="interfaceUp">Interface UP</option>
              <option value="switchPortVlan">Switch Access VLAN</option>
              <option value="portSecurity">Switch Port Security</option>
              <option value="wifiAssociated">Wi-Fi Associated</option>
              <option value="aclRulePresent">Firewall ACL Drop ICMP</option>
              <option value="natEnabled">Overload NAT Enabled</option>
            </select>
            <select
              aria-label="Check primary device"
              value={devA}
              onChange={(e) => handleSelectDevA(e.target.value)}
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            {(checkKind === 'ping' || checkKind === 'ping6' || checkKind === 'wifiAssociated') && (
              <select
                aria-label="Check target device"
                value={devB}
                onChange={(e) => setDevB(e.target.value)}
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            {(checkKind === 'interfaceIPv4' ||
              checkKind === 'interfaceUp' ||
              checkKind === 'switchPortVlan' ||
              checkKind === 'portSecurity' ||
              checkKind === 'natEnabled') && (
              <select
                aria-label="Check port"
                value={portA}
                onChange={(e) => setPortA(e.target.value)}
              >
                {portsFor(devA).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
            {(checkKind === 'interfaceIPv4' || checkKind === 'wifiAssociated') && (
              <input
                type="text"
                style={{ width: 130 }}
                value={valA}
                onChange={(e) => setValA(e.target.value)}
                placeholder={checkKind === 'wifiAssociated' ? 'SSID' : '192.168.10.10/24'}
                aria-label="Check value"
              />
            )}
            {(checkKind === 'switchPortVlan' || checkKind === 'portSecurity') && (
              <input
                type="text"
                style={{ width: 72 }}
                value={valB}
                onChange={(e) => setValB(e.target.value)}
                placeholder={checkKind === 'portSecurity' ? 'Max 1' : 'VLAN 10'}
                aria-label="Check numeric parameter"
              />
            )}
            <button onClick={addCheck}>Add check</button>
          </div>
        </div>

        <div className="muted">
          Note: exported lab JSON may include Wi-Fi passphrases or hostnames configured in this topology.
        </div>

        <div className="row">
          <button
            className="primary"
            onClick={async () => {
              const file = buildFile();
              if (!file) return;
              await onSaveCustomLab(file);
              onNotify(`Saved custom lab "${file.title}" offline`);
              onClose();
            }}
          >
            Save to Custom Labs
          </button>
          <button
            onClick={async () => {
              const file = buildFile();
              if (!file) return;
              try {
                const res = await downloadOrShareJson(`${file.id}.konek-lab.json`, exportCustomLabJson(file));
                onNotify(res === 'shared' ? 'Shared Teacher Lab JSON' : 'Downloaded Teacher Lab .json');
              } catch {
                // ignore cancel
              }
            }}
          >
            Save / Share .json
          </button>
          <button
            onClick={async () => {
              const file = buildFile();
              if (!file) return;
              const ok = await copyJsonToClipboard(exportCustomLabJson(file));
              onNotify(ok ? 'Copied Teacher Lab JSON' : 'Clipboard unavailable — use Save / Share .json', !ok);
            }}
          >
            Copy JSON
          </button>
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
