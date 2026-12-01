import { useEffect, useState } from 'react';
import {
  IpDevice,
  SwitchDevice,
  cidrToString,
  ipToString,
  isValidHostAddress,
  isValidVlanId,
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

function parseAllowedInput(raw: string): number[] | 'all' | null {
  const clean = raw.trim().toLowerCase();
  if (!clean || clean === 'all') return 'all';
  const ids: number[] = [];
  for (const part of clean.split(',')) {
    const token = part.trim();
    if (!token) return null;
    if (token.includes('-')) {
      const [aStr, bStr] = token.split('-');
      const a = Number(aStr);
      const b = Number(bStr);
      if (!isValidVlanId(a) || !isValidVlanId(b) || b < a || b - a > 128) return null;
      for (let v = a; v <= b; v++) if (!ids.includes(v)) ids.push(v);
    } else {
      const v = Number(token);
      if (!isValidVlanId(v)) return null;
      if (!ids.includes(v)) ids.push(v);
    }
  }
  return ids.length > 0 ? ids : null;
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
  const [subParent, setSubParent] = useState('g0/0');
  const [subVlanDraft, setSubVlanDraft] = useState('10');
  const [vlanDrafts, setVlanDrafts] = useState<Record<string, string>>({});
  const [trunkNativeDrafts, setTrunkNativeDrafts] = useState<Record<string, string>>({});
  const [trunkAllowedDrafts, setTrunkAllowedDrafts] = useState<Record<string, string>>({});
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

    const firstPhys = device.interfaces.find((i) => !i.parent);
    if (firstPhys) setSubParent(firstPhys.name);

    if (device instanceof IpDevice) {
      const def = device.staticRoutes.find((r) => r.prefix === 0);
      setGwDraft(def && def.via !== null ? ipToString(def.via) : '');
    } else {
      setGwDraft('');
    }

    if (device instanceof SwitchDevice) {
      const vd: Record<string, string> = {};
      const nd: Record<string, string> = {};
      const ad: Record<string, string> = {};
      for (const iface of device.interfaces) {
        const cfg = device.getPortConfig(iface.name);
        vd[iface.name] = String(cfg.accessVlan);
        nd[iface.name] = String(cfg.nativeVlan);
        ad[iface.name] = cfg.allowedVlans === 'all' ? 'all' : cfg.allowedVlans.join(',');
      }
      setVlanDrafts(vd);
      setTrunkNativeDrafts(nd);
      setTrunkAllowedDrafts(ad);
    }
  }, [device?.id, device?.name, device?.interfaces.length]);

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
  const physicalPorts = device.interfaces.filter((i) => !i.parent);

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

  const addSubinterface = () => {
    if (!ipDev || !isRouter) return;
    setErr(null);
    const vid = Number(subVlanDraft.trim());
    if (!isValidVlanId(vid)) {
      setErr('Enter a valid 802.1Q VLAN ID (1..4094).');
      return;
    }
    const subName = `${subParent}.${vid}`;
    const created = ipDev.ensureSubinterface(subName);
    if (created.error || !created.iface) {
      setErr(created.error ?? 'Could not create subinterface');
      return;
    }
    const vErr = ipDev.setSubinterfaceVlan(subName, vid);
    if (vErr) {
      setErr(vErr);
      return;
    }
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
          const isSub = iface.parent !== null;
          const swCfg = swDev ? swDev.getPortConfig(iface.name) : null;

          return (
            <div
              key={iface.name}
              style={{ borderTop: '1px solid var(--border)', paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="row">
                  <span className="mono" style={{ fontWeight: 700 }}>
                    {iface.name}
                  </span>
                  {isSub && (
                    <span className="pill">
                      {iface.vlanId !== null ? `dot1Q ${iface.vlanId}` : 'no VLAN'}
                    </span>
                  )}
                </div>
                <span className={`pill ${iface.operationalUp ? 'ok' : !iface.up ? 'fail' : ''}`}>
                  {!iface.up ? 'Admin DOWN' : iface.operationalUp ? 'UP' : 'No link'}
                </span>
                <div className="row">
                  <button
                    className={iface.up ? '' : 'ok'}
                    onClick={() => {
                      iface.up = !iface.up;
                      device.network.notifyTopologyChange();
                      onStateChanged();
                    }}
                  >
                    {iface.up ? 'Shutdown' : 'No shutdown'}
                  </button>
                  {isSub && ipDev && (
                    <button
                      className="danger"
                      onClick={() => {
                        ipDev.removeSubinterface(iface.name);
                        onStateChanged();
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="muted mono">
                {isSub ? `Parent ${iface.parent!.name}` : `MAC ${iface.mac}`}
                {!isSub && (peer ? ` · ↔ ${peer.device.name}:${peer.name}` : ' · unplugged')}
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

              {swDev && swCfg && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="row">
                    <select
                      aria-label={`${iface.name} switchport mode`}
                      value={swCfg.mode}
                      onChange={(e) => {
                        setErr(null);
                        const nextMode = e.target.value === 'trunk' ? 'trunk' : 'access';
                        const res = swDev.setPortMode(iface.name, nextMode);
                        if (res) setErr(res);
                        else onStateChanged();
                      }}
                    >
                      <option value="access">Access</option>
                      <option value="trunk">Trunk (802.1Q)</option>
                    </select>

                    {swCfg.mode === 'access' ? (
                      <>
                        <input
                          type="text"
                          style={{ width: 84 }}
                          value={vlanDrafts[iface.name] ?? String(swCfg.accessVlan)}
                          onChange={(e) =>
                            setVlanDrafts((p) => ({ ...p, [iface.name]: e.target.value }))
                          }
                          aria-label={`${iface.name} access VLAN`}
                          placeholder="VLAN 1..4094"
                        />
                        <button
                          onClick={() => {
                            setErr(null);
                            const vid = Number((vlanDrafts[iface.name] ?? '').trim());
                            const res = swDev.setAccessVlan(iface.name, vid);
                            if (res) setErr(res);
                            else onStateChanged();
                          }}
                        >
                          Set VLAN
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          style={{ width: 76 }}
                          value={trunkNativeDrafts[iface.name] ?? String(swCfg.nativeVlan)}
                          onChange={(e) =>
                            setTrunkNativeDrafts((p) => ({ ...p, [iface.name]: e.target.value }))
                          }
                          aria-label={`${iface.name} trunk native VLAN`}
                          placeholder="Native"
                        />
                        <input
                          type="text"
                          style={{ width: 110 }}
                          value={
                            trunkAllowedDrafts[iface.name] ??
                            (swCfg.allowedVlans === 'all' ? 'all' : swCfg.allowedVlans.join(','))
                          }
                          onChange={(e) =>
                            setTrunkAllowedDrafts((p) => ({ ...p, [iface.name]: e.target.value }))
                          }
                          aria-label={`${iface.name} trunk allowed VLANs`}
                          placeholder="all or 10,20"
                        />
                        <button
                          onClick={() => {
                            setErr(null);
                            const nat = Number((trunkNativeDrafts[iface.name] ?? '').trim());
                            const allowed = parseAllowedInput(trunkAllowedDrafts[iface.name] ?? 'all');
                            if (!allowed) {
                              setErr('Allowed VLANs must be "all" or a list/range (e.g. 10,20).');
                              return;
                            }
                            const nErr = swDev.setTrunkNativeVlan(iface.name, nat);
                            if (nErr) {
                              setErr(nErr);
                              return;
                            }
                            const aErr = swDev.setTrunkAllowedVlans(iface.name, allowed);
                            if (aErr) {
                              setErr(aErr);
                              return;
                            }
                            onStateChanged();
                          }}
                        >
                          Apply trunk
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {ipDev && isRouter && physicalPorts.length > 0 && (
        <div className="card">
          <strong>Add 802.1Q subinterface</strong>
          <div className="row">
            <select
              value={subParent}
              onChange={(e) => setSubParent(e.target.value)}
              aria-label="Subinterface parent port"
            >
              {physicalPorts.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              style={{ width: 92 }}
              value={subVlanDraft}
              onChange={(e) => setSubVlanDraft(e.target.value)}
              placeholder="VLAN 10"
              aria-label="Subinterface VLAN ID"
            />
            <button onClick={addSubinterface}>Add dot1Q</button>
          </div>
        </div>
      )}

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
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Spanning Tree (STP)</strong>
            <button
              className={swDev.stpEnabled ? 'active' : ''}
              onClick={() => {
                setErr(null);
                const res = swDev.enableStp(!swDev.stpEnabled);
                if (res) setErr(res);
                else onStateChanged();
              }}
            >
              {swDev.stpEnabled ? 'STP Enabled' : 'Enable STP'}
            </button>
          </div>
          {swDev.stpEnabled && (() => {
            const sum = swDev.getStpSummary();
            return (
              <>
                <div className="row">
                  <span className="muted">Priority:</span>
                  <select
                    aria-label="STP bridge priority"
                    value={String(swDev.stpPriority)}
                    onChange={(e) => {
                      setErr(null);
                      const res = swDev.setStpPriority(Number(e.target.value));
                      if (res) setErr(res);
                      else onStateChanged();
                    }}
                  >
                    {[4096, 8192, 16384, 24576, 32768, 40960, 49152, 57344].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <span className={`pill ${sum.isRoot ? 'ok' : ''}`}>
                    {sum.isRoot ? 'Root Bridge' : `Root prio ${sum.rootPriority}`}
                  </span>
                </div>
                {sum.ports
                  .filter((p) => p.state !== 'disabled')
                  .map((p) => (
                    <div key={p.port} className="mono">
                      {p.port} · {p.role.toUpperCase()} · {p.state === 'forwarding' ? 'FWD' : 'BLK'}
                    </div>
                  ))}
              </>
            );
          })()}
        </div>
      )}

      {swDev && (
        <div className="card">
          <strong>Switch VLANs &amp; MAC table</strong>
          {swDev.getVlanSummary().map((v) => (
            <div key={v.vlan} className="mono">
              VLAN {v.vlan}: {v.ports.length ? v.ports.join(', ') : '(trunk only / empty)'}
            </div>
          ))}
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
