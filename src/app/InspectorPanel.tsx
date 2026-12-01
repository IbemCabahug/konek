import { useEffect, useState } from 'react';
import {
  IpDevice,
  SwitchDevice,
  cidrToString,
  ipToString,
  isValidHostAddress,
  networkOf,
  parseCidr,
  parseIp,
  parseMask,
  type Device,
} from '../engine';

interface InspectorPanelProps {
  device: Device | null;
  onRenameDevice: (id: string, nextName: string) => string | null;
  onDeleteDevice: (id: string) => void;
  onDisconnectLink: (linkId: string) => void;
  onStateChanged: () => void;
}

export function InspectorPanel({
  device,
  onRenameDevice,
  onDeleteDevice,
  onDisconnectLink,
  onStateChanged,
}: InspectorPanelProps) {
  const [nameDraft, setNameDraft] = useState('');
  const [ipDrafts, setIpDrafts] = useState<Record<string, string>>({});
  const [gwDraft, setGwDraft] = useState('');
  const [rtNet, setRtNet] = useState('');
  const [rtVia, setRtVia] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setErr(null);
    if (!device) return;
    setNameDraft(device.name);
    const drafts: Record<string, string> = {};
    for (const iface of device.interfaces) {
      drafts[iface.name] = iface.ip ? cidrToString(iface.ip.addr, iface.ip.prefix) : '';
    }
    setIpDrafts(drafts);
    if (device instanceof IpDevice) {
      const def = device.staticRoutes.find((r) => r.prefix === 0);
      setGwDraft(def && def.via !== null ? ipToString(def.via) : '');
    } else {
      setGwDraft('');
    }
  }, [device?.id, device?.name]);

  if (!device) {
    return (
      <div className="card">
        Tap a device on the canvas (or open Devices list in More) to inspect or configure it.
      </div>
    );
  }

  const ipDev = device instanceof IpDevice ? device : null;
  const swDev = device instanceof SwitchDevice ? device : null;
  const isRouter = device.kind === 'router' || device.kind === 'firewall';

  const applyIp = (ifaceName: string) => {
    if (!ipDev) return;
    const raw = (ipDrafts[ifaceName] ?? '').trim();
    setErr(null);
    if (!raw) {
      ipDev.setIp(ifaceName, null);
      onStateChanged();
      return;
    }
    let addr: number | null = null;
    let prefix: number | null = null;
    if (raw.includes('/')) {
      const parsed = parseCidr(raw);
      if (parsed) {
        addr = parsed.addr;
        prefix = parsed.prefix;
      }
    } else if (raw.includes(' ')) {
      const parts = raw.split(/\s+/);
      if (parts.length === 2) {
        addr = parseIp(parts[0]);
        prefix = parseMask(parts[1]);
      }
    }
    if (addr === null || prefix === null) {
      setErr('Enter IPv4/prefix (e.g. 192.168.10.10/24) or IPv4 mask (e.g. 192.168.10.1 255.255.255.0).');
      return;
    }
    if (!isValidHostAddress(addr, prefix)) {
      setErr(`Address ${ipToString(addr)}/${prefix} is a network or broadcast address.`);
      return;
    }
    const res = ipDev.setIp(ifaceName, addr, prefix);
    if (res) {
      setErr(res);
      return;
    }
    setIpDrafts((p) => ({ ...p, [ifaceName]: cidrToString(addr!, prefix!) }));
    onStateChanged();
  };

  const applyGateway = () => {
    if (!ipDev) return;
    setErr(null);
    const trimmed = gwDraft.trim();
    if (!trimmed) {
      ipDev.delRoute(0, 0);
      onStateChanged();
      return;
    }
    const gw = parseIp(trimmed);
    if (gw === null) {
      setErr(`Invalid gateway IPv4 "${trimmed}"`);
      return;
    }
    const hadDefault = ipDev.staticRoutes.find((r) => r.prefix === 0);
    if (hadDefault) ipDev.delRoute(0, 0);
    const addErr = ipDev.addRoute(0, 0, gw);
    if (addErr) {
      if (hadDefault) ipDev.addRoute(0, 0, hadDefault.via, hadDefault.ifaceName);
      setErr(addErr);
      return;
    }
    onStateChanged();
  };

  const addStaticRoute = () => {
    if (!ipDev) return;
    setErr(null);
    const netParsed = parseCidr(rtNet.trim());
    const viaParsed = parseIp(rtVia.trim());
    if (!netParsed) {
      setErr('Enter destination as CIDR (e.g. 192.168.20.0/24).');
      return;
    }
    if (networkOf(netParsed.addr, netParsed.prefix) !== netParsed.addr) {
      setErr('Destination network has host bits set.');
      return;
    }
    if (viaParsed === null) {
      setErr('Enter a valid next-hop IPv4 address.');
      return;
    }
    const addErr = ipDev.addRoute(netParsed.addr, netParsed.prefix, viaParsed);
    if (addErr) {
      setErr(addErr);
      return;
    }
    setRtNet('');
    setRtVia('');
    onStateChanged();
  };

  return (
    <>
      {err && <div className="status-banner error">{err}</div>}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>
            {device.name} ({device.kind})
          </strong>
          <button
            className="danger"
            onClick={() => {
              if (window.confirm(`Delete ${device.name} and its links?`)) {
                onDeleteDevice(device.id);
              }
            }}
          >
            Delete
          </button>
        </div>
        <div className="row">
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            aria-label="Device hostname"
          />
          <button
            onClick={() => {
              const msg = onRenameDevice(device.id, nameDraft);
              setErr(msg);
            }}
          >
            Rename
          </button>
        </div>
      </div>

      <div className="card">
        <strong>Interfaces</strong>
        {device.interfaces.map((iface) => {
          const peer = iface.link ? iface.link.other(iface) : null;
          return (
            <div
              key={iface.name}
              style={{ borderTop: '1px solid var(--border)', paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {iface.name}
                </span>
                <span className={`pill ${iface.operationalUp ? 'ok' : !iface.up ? 'fail' : ''}`}>
                  {!iface.up ? 'Admin DOWN' : iface.operationalUp ? 'UP' : 'No link'}
                </span>
                <button
                  className={iface.up ? '' : 'ok'}
                  onClick={() => {
                    iface.up = !iface.up;
                    onStateChanged();
                  }}
                >
                  {iface.up ? 'Shutdown' : 'No shutdown'}
                </button>
              </div>
              <div className="muted mono">
                MAC {iface.mac}
                {peer ? ` · ↔ ${peer.device.name}:${peer.name}` : ' · unplugged'}
                {iface.link && (
                  <>
                    {' '}
                    <button
                      style={{ minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                      onClick={() => onDisconnectLink(iface.link!.id)}
                    >
                      Unplug
                    </button>
                  </>
                )}
              </div>
              {ipDev && (
                <div className="row">
                  <input
                    type="text"
                    value={ipDrafts[iface.name] ?? ''}
                    placeholder="192.168.10.10/24"
                    onChange={(e) =>
                      setIpDrafts((p) => ({ ...p, [iface.name]: e.target.value }))
                    }
                    aria-label={`${iface.name} IPv4 address`}
                  />
                  <button onClick={() => applyIp(iface.name)}>Apply</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {ipDev && !isRouter && (
        <div className="card">
          <strong>Default gateway</strong>
          <div className="row">
            <input
              type="text"
              value={gwDraft}
              placeholder="192.168.10.1"
              onChange={(e) => setGwDraft(e.target.value)}
              aria-label="Default gateway"
            />
            <button onClick={applyGateway}>Set gateway</button>
          </div>
        </div>
      )}

      {ipDev && isRouter && (
        <div className="card">
          <strong>Static routes</strong>
          <div className="row">
            <input
              type="text"
              value={rtNet}
              placeholder="192.168.20.0/24"
              onChange={(e) => setRtNet(e.target.value)}
              aria-label="Route destination CIDR"
            />
            <input
              type="text"
              value={rtVia}
              placeholder="Next hop (10.0.0.2)"
              onChange={(e) => setRtVia(e.target.value)}
              aria-label="Route next hop"
            />
            <button onClick={addStaticRoute}>Add route</button>
          </div>
          {ipDev.routes().map((r, idx) => (
            <div key={idx} className="row" style={{ justifyContent: 'space-between' }}>
              <span className="mono">
                {r.kind === 'connected' ? 'C' : 'S'} {ipToString(r.dest)}/{r.prefix}{' '}
                {r.via !== null ? `via ${ipToString(r.via)}` : `dev ${r.ifaceName}`}
              </span>
              {r.kind === 'static' && (
                <button
                  style={{ minHeight: 34, padding: '2px 8px', fontSize: 12 }}
                  onClick={() => {
                    ipDev.delRoute(r.dest, r.prefix);
                    onStateChanged();
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {ipDev && (
        <div className="card">
          <strong>ARP cache</strong>
          {ipDev.freshArpEntries().size === 0 ? (
            <span className="muted">Empty (run a ping to populate).</span>
          ) : (
            [...ipDev.freshArpEntries().entries()].map(([ipNum, entry]) => (
              <div key={ipNum} className="mono">
                {ipToString(ipNum)} → {entry.mac} ({entry.ifaceName})
              </div>
            ))
          )}
        </div>
      )}

      {swDev && (
        <div className="card">
          <strong>Switch MAC table</strong>
          {swDev.getMacEntries().length === 0 ? (
            <span className="muted">No learned MACs yet.</span>
          ) : (
            swDev.getMacEntries().map((e) => (
              <div key={`${e.vlan}-${e.mac}`} className="mono">
                VLAN {e.vlan} · {e.mac} → {e.iface.name}
              </div>
            ))
          )}
        </div>
      )}
    </>
  );
}
