import { useState } from 'react';
import {
  broadcastOf,
  ipToString,
  maskOf,
  networkOf,
  parseCidr,
  prefixToMaskString,
} from '../engine';

export interface SubnetInfo {
  cidr: string;
  network: string;
  broadcast: string | null;
  mask: string;
  wildcard: string;
  firstUsable: string;
  lastUsable: string;
  usableHosts: number;
  prefix: number;
  networkBits: number;
  hostBits: number;
}

export function computeSubnetInfo(cidrInput: string): SubnetInfo | null {
  const parsed = parseCidr(cidrInput.trim());
  if (!parsed) return null;
  const { addr, prefix } = parsed;
  const net = networkOf(addr, prefix);
  const bcast = broadcastOf(addr, prefix);
  const m = maskOf(prefix);
  const wildcard = (~m) >>> 0;
  const hostBits = 32 - prefix;
  const usableHosts =
    prefix === 32 ? 1 : prefix === 31 ? 2 : Math.max(0, 2 ** hostBits - 2);
  const firstNum = prefix >= 31 ? net : (net + 1) >>> 0;
  const lastNum = prefix >= 31 ? bcast : (bcast - 1) >>> 0;
  return {
    cidr: `${ipToString(addr)}/${prefix}`,
    network: ipToString(net),
    broadcast: prefix >= 31 ? null : ipToString(bcast),
    mask: prefixToMaskString(prefix),
    wildcard: ipToString(wildcard),
    firstUsable: ipToString(firstNum),
    lastUsable: ipToString(lastNum),
    usableHosts,
    prefix,
    networkBits: prefix,
    hostBits,
  };
}

interface DrillQuestion {
  prompt: string;
  options: string[];
  answer: string;
  explain: string;
}

const DRILL_PREFIXES = [24, 25, 26, 27, 28, 30] as const;

function buildDrillQuestion(): DrillQuestion {
  const prefix = DRILL_PREFIXES[Math.floor(Math.random() * DRILL_PREFIXES.length)];
  const oct3 = 10 + Math.floor(Math.random() * 80);
  const oct4 = 1 + Math.floor(Math.random() * 250);
  const cidr = `192.168.${oct3}.${oct4}/${prefix}`;
  const info = computeSubnetInfo(cidr);
  if (!info || !info.broadcast) throw new Error('Drill questions need a subnet with a broadcast address.');
  const block = 2 ** (32 - prefix);
  const qType = Math.floor(Math.random() * 3);

  const uniqueOptions = (correct: string, candidates: string[]) => {
    const set = new Set<string>([correct]);
    for (const c of candidates) {
      if (set.size >= 4) break;
      if (c && c !== correct) set.add(c);
    }
    return [...set].sort();
  };

  if (qType === 0) {
    const netLast = Number(info.network.split('.')[3]);
    const options = uniqueOptions(info.network, [
      `192.168.${oct3}.${(netLast + block) & 255}`,
      `192.168.${oct3}.${Math.max(0, netLast - block)}`,
      info.broadcast,
      `192.168.${oct3}.0`,
    ]);
    return {
      prompt: `What is the Network ID of ${cidr}?`,
      options,
      answer: info.network,
      explain: `Block size for /${prefix} is ${block}, so ${oct4} falls into ${info.network}–${info.broadcast}.`,
    };
  }

  if (qType === 1) {
    const options = uniqueOptions(info.broadcast, [
      info.network,
      info.lastUsable,
      `192.168.${oct3}.255`,
      `192.168.${oct3}.${Math.min(255, Number(info.broadcast.split('.')[3]) + 1)}`,
    ]);
    return {
      prompt: `What is the Broadcast address of ${cidr}?`,
      options,
      answer: info.broadcast,
      explain: `Network ${info.network} + block size (${block}) - 1 = ${info.broadcast}.`,
    };
  }

  const options = uniqueOptions(info.mask, [
    '255.255.255.0',
    '255.255.255.128',
    '255.255.255.192',
    '255.255.255.224',
    '255.255.255.240',
    '255.255.255.252',
  ]);
  return {
    prompt: `Which dotted subnet mask matches /${prefix}?`,
    options,
    answer: info.mask,
    explain: `Each group has ${block} addresses. Subtract ${block} from 256 to get the last number in the mask, ${256 - block}. The mask is ${info.mask}.`,
  };
}

export function SubnetDrillModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'calc' | 'drill'>('calc');
  const [cidr, setCidr] = useState('192.168.50.70/26');
  const [question, setQuestion] = useState<DrillQuestion>(() => buildDrillQuestion());
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const info = computeSubnetInfo(cidr);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="IPv4 Subnet Calculator and Drill"
    >
      <div className="modal-box">
        <div className="mode-card-head">
          <strong>IPv4 Subnet Calculator &amp; Drill</strong>
          <div className="row" style={{ gap: 6 }}>
            <button
              className={tab === 'calc' ? 'active' : ''}
              onClick={() => setTab('calc')}
              style={{ minHeight: 36, padding: '4px 10px' }}
            >
              Calculator
            </button>
            <button
              className={tab === 'drill' ? 'active' : ''}
              onClick={() => setTab('drill')}
              style={{ minHeight: 36, padding: '4px 10px' }}
            >
              Practice Drill
            </button>
          </div>
        </div>

        {tab === 'calc' ? (
          <>
            <label>
              <div className="muted" style={{ marginBottom: 4 }}>
                IPv4 CIDR (address/prefix)
              </div>
              <input
                type="text"
                value={cidr}
                onChange={(e) => setCidr(e.target.value)}
                placeholder="192.168.50.70/26"
                style={{ width: '100%' }}
                aria-label="IPv4 CIDR"
              />
            </label>
            <div className="row">
              {[...DRILL_PREFIXES, 31, 32].map((p) => (
                <button
                  key={p}
                  style={{ minHeight: 34, padding: '4px 9px', fontSize: 12 }}
                  onClick={() => {
                    const baseIp = cidr.split('/')[0] || '192.168.50.70';
                    setCidr(`${baseIp}/${p}`);
                  }}
                >
                  /{p}
                </button>
              ))}
            </div>
            {info ? (
              <div className="cmd-table mono" style={{ fontSize: 12 }}>
                <div><strong>Network ID:</strong> {info.network}/{info.prefix}</div>
                <div><strong>Subnet Mask:</strong> {info.mask} (wildcard {info.wildcard})</div>
                <div><strong>Usable Hosts:</strong> {info.firstUsable} – {info.lastUsable} ({info.usableHosts} total)</div>
                <div><strong>Broadcast:</strong> {info.broadcast ?? 'None'}</div>
                {info.prefix === 31 && <div>A /31 connects two endpoints directly. Each end gets one address.</div>}
                {info.prefix === 32 && <div>A /32 names one address. A route to it is called a host route.</div>}
              </div>
            ) : (
              <div className="status-banner error">Enter valid IPv4 CIDR like 192.168.10.10/24</div>
            )}
          </>
        ) : (
          <>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="pill ok">
                Score: {score.correct}/{score.total}
              </span>
              <button
                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                onClick={() => {
                  setQuestion(buildDrillQuestion());
                  setPicked(null);
                }}
              >
                Next question
              </button>
            </div>
            <div style={{ fontWeight: 600 }}>{question.prompt}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {question.options.map((opt) => {
                const chosen = picked === opt;
                const correct = opt === question.answer;
                const cls =
                  picked === null
                    ? ''
                    : correct
                      ? 'btn-confirmed'
                      : chosen
                        ? 'danger'
                        : '';
                return (
                  <button
                    key={opt}
                    className={`mono ${cls}`}
                    disabled={picked !== null}
                    onClick={() => {
                      setPicked(opt);
                      setScore((s) => ({
                        correct: s.correct + (opt === question.answer ? 1 : 0),
                        total: s.total + 1,
                      }));
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div className={`status-banner ${picked === question.answer ? 'ok' : 'error'}`}>
                <span>
                  {picked === question.answer ? '✓ Correct! ' : `✗ Answer: ${question.answer}. `}
                  {question.explain}
                </span>
              </div>
            )}
          </>
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
