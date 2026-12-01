import { useEffect, useState } from 'react';
import {
  ApDevice,
  IpDevice,
  SwitchDevice,
  cidrToString,
  filterRuleText,
  ipToString,
  ipv6CidrToString,
  ipv6ToString,
  isValidHostAddress,
  isValidVlanId,
  natRuleText,
  networkOf,
  parseCidr,
  parseIp,
  parseIpv6,
  parseIpv6Cidr,
  parseMask,
  type Device,
  type WifiSecurity,
} from '../engine';
import { runDhcpRenew } from '../commands';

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
  const [ipv6Drafts, setIpv6Drafts] = useState<Record<string, string>>({});
  const [gwDraft, setGwDraft] = useState('');
  const [gw6Draft, setGw6Draft] = useState('');
  const [dnsClientDraft, setDnsClientDraft] = useState('');
  const [dhcpMsg, setDhcpMsg] = useState<string | null>(null);

  const [rtNet, setRtNet] = useState('');
  const [rtVia, setRtVia] = useState('');
  const [subParent, setSubParent] = useState('g0/0');
  const [subVlanDraft, setSubVlanDraft] = useState('10');
  const [vlanDrafts, setVlanDrafts] = useState<Record<string, string>>({});
  const [trunkNativeDrafts, setTrunkNativeDrafts] = useState<Record<string, string>>({});
  const [trunkAllowedDrafts, setTrunkAllowedDrafts] = useState<Record<string, string>>({});

  // Server service drafts
  const [dhcpStartDraft, setDhcpStartDraft] = useState('192.168.10.50');
  const [dhcpEndDraft, setDhcpEndDraft] = useState('192.168.10.60');
  const [dhcpRouterDraft, setDhcpRouterDraft] = useState('');
  const [dhcpDnsDraft, setDhcpDnsDraft] = useState('');
  const [dnsRecHost, setDnsRecHost] = useState('');
  const [dnsRecIp, setDnsRecIp] = useState('');
  const [httpPortDraft, setHttpPortDraft] = useState('80');
  const [httpBodyDraft, setHttpBodyDraft] = useState('<h1>Welcome to KONEK</h1>');

  // Wi-Fi drafts (AP + Host wlan0)
  const [apSsidDraft, setApSsidDraft] = useState('KONEK-WiFi');
  const [apSecDraft, setApSecDraft] = useState<WifiSecurity>('open');
  const [apPassDraft, setApPassDraft] = useState('');
  const [apChannelDraft, setApChannelDraft] = useState('6');
  const [wifiClientSsidDraft, setWifiClientSsidDraft] = useState('KONEK-WiFi');
  const [wifiClientPassDraft, setWifiClientPassDraft] = useState('');

  // ACL & NAT drafts
  const [aclVerdictDraft, setAclVerdictDraft] = useState<'drop' | 'accept'>('drop');
  const [aclProtoDraft, setAclProtoDraft] = useState<'any' | 'icmp' | 'tcp' | 'udp'>('icmp');
  const [aclSrcDraft, setAclSrcDraft] = useState('');
  const [aclDstDraft, setAclDstDraft] = useState('');
  const [aclPortDraft, setAclPortDraft] = useState('');
  const [natIfaceDraft, setNatIfaceDraft] = useState('g0/1');
  const [natSrcDraft, setNatSrcDraft] = useState('');

  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setErr(null);
    setDhcpMsg(null);
    if (!device) return;
    setNameDraft(device.name);
    const drafts: Record<string, string> = {};
    const drafts6: Record<string, string> = {};
    for (const iface of device.interfaces) {
      drafts[iface.name] = iface.ip ? cidrToString(iface.ip.addr, iface.ip.prefix) : '';
      drafts6[iface.name] = iface.ipv6 ? ipv6CidrToString(iface.ipv6.addr, iface.ipv6.prefix) : '';
    }
    setIpDrafts(drafts);
    setIpv6Drafts(drafts6);

    const firstPhys = device.interfaces.find((i) => !i.parent);
    if (firstPhys) setSubParent(firstPhys.name);

    if (device instanceof IpDevice) {
      const def = device.staticRoutes.find((r) => r.prefix === 0);
      setGwDraft(def && def.via !== null ? ipToString(def.via) : '');
      const def6 = device.ipv6StaticRoutes.find((r) => r.prefix === 0);
      setGw6Draft(def6 && def6.via !== null ? ipv6ToString(def6.via) : '');
      setDnsClientDraft(device.nameserver !== null ? ipToString(device.nameserver) : '');
      if (device.dhcpServer) {
        setDhcpStartDraft(ipToString(device.dhcpServer.rangeStart));
        setDhcpEndDraft(ipToString(device.dhcpServer.rangeEnd));
        setDhcpRouterDraft(device.dhcpServer.router !== null ? ipToString(device.dhcpServer.router) : '');
        setDhcpDnsDraft(device.dhcpServer.dns !== null ? ipToString(device.dhcpServer.dns) : '');
      } else {
        setDhcpStartDraft('192.168.10.50');
        setDhcpEndDraft('192.168.10.60');
        setDhcpRouterDraft('');
        setDhcpDnsDraft('');
      }
      if (device.httpServer) {
        setHttpPortDraft(String(device.httpServer.port));
        setHttpBodyDraft(device.httpServer.body);
      } else {
        setHttpPortDraft('80');
        setHttpBodyDraft('<h1>Welcome to KONEK</h1>');
      }
    } else {
      setGwDraft('');
      setDnsClientDraft('');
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
      if (device instanceof ApDevice) {
        setApSsidDraft(device.ssid);
        setApSecDraft(device.wifiSecurity);
        setApPassDraft(device.wifiPassphrase);
        setApChannelDraft(String(device.wifiChannel));
      }
      setVlanDrafts(vd);
      setTrunkNativeDrafts(nd);
      setTrunkAllowedDrafts(ad);
    }
    if (device instanceof IpDevice) {
      setWifiClientSsidDraft(device.wifiClient.ssid);
      setWifiClientPassDraft(device.wifiClient.passphrase);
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
  const apDev = device instanceof ApDevice ? device : null;
  const isRouter = device.kind === 'router' || device.kind === 'firewall';
  const isServer = device.kind === 'server';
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

  const applyClientDns = () => {
    if (!ipDev) return;
    setErr(null);
    const trimmed = dnsClientDraft.trim();
    if (!trimmed) {
      ipDev.nameserver = null;
      onStateChanged();
      return;
    }
    const dnsIp = parseIp(trimmed);
    if (dnsIp === null) {
      setErr(`Invalid DNS server IPv4 "${trimmed}"`);
      return;
    }
    ipDev.nameserver = dnsIp;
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

  const applyDhcpServer = (enableOverride?: boolean) => {
    if (!ipDev || !isServer) return;
    setErr(null);
    const start = parseIp(dhcpStartDraft.trim());
    const end = parseIp(dhcpEndDraft.trim());
    const rtr = dhcpRouterDraft.trim() ? parseIp(dhcpRouterDraft.trim()) : null;
    const dns = dhcpDnsDraft.trim() ? parseIp(dhcpDnsDraft.trim()) : null;
    if (start === null || end === null || (start >>> 0) > (end >>> 0)) {
      setErr('Enter valid DHCP Start and End IPv4 addresses (Start <= End).');
      return;
    }
    if (dhcpRouterDraft.trim() && rtr === null) {
      setErr('Invalid DHCP router IPv4.');
      return;
    }
    if (dhcpDnsDraft.trim() && dns === null) {
      setErr('Invalid DHCP DNS IPv4.');
      return;
    }
    const nextEnabled = enableOverride ?? ipDev.dhcpServer?.enabled ?? true;
    const prevLeases = ipDev.dhcpServer?.leases ?? new Map<string, number>();
    ipDev.dhcpServer = {
      enabled: nextEnabled,
      rangeStart: start,
      rangeEnd: end,
      router: rtr,
      dns,
      leases: prevLeases,
    };
    onStateChanged();
  };

  const addDnsRecord = () => {
    if (!ipDev || !isServer) return;
    setErr(null);
    const host = dnsRecHost.trim().toLowerCase().replace(/\.$/, '');
    const addr = parseIp(dnsRecIp.trim());
    if (!host || !/^[a-z0-9.-]+$/.test(host)) {
      setErr('Enter a valid hostname (e.g. web.konek.local).');
      return;
    }
    if (addr === null) {
      setErr('Enter a valid IPv4 address for the A record.');
      return;
    }
    if (!ipDev.dnsServer) {
      ipDev.dnsServer = { enabled: true, records: new Map() };
    }
    ipDev.dnsServer.records.set(host, addr);
    setDnsRecHost('');
    setDnsRecIp('');
    onStateChanged();
  };

  const applyHttpServer = (enableOverride?: boolean) => {
    if (!ipDev || !isServer) return;
    setErr(null);
    const port = Number(httpPortDraft.trim());
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setErr('Enter a valid TCP port (1..65535).');
      return;
    }
    ipDev.httpServer = {
      enabled: enableOverride ?? ipDev.httpServer?.enabled ?? true,
      port,
      body: httpBodyDraft,
    };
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
          const statusLabel =
            iface.medium === 'wifi' && iface.link && !iface.link.associationStatus.ok
              ? iface.link.associationStatus.reason
              : !iface.up
                ? 'Admin DOWN'
                : iface.operationalUp
                  ? 'UP'
                  : 'No link';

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
                  {!isSub && (
                    <span className="pill">{iface.medium === 'wifi' ? 'Wi-Fi' : 'Eth'}</span>
                  )}
                  {isSub && (
                    <span className="pill">
                      {iface.vlanId !== null ? `dot1Q ${iface.vlanId}` : 'no VLAN'}
                    </span>
                  )}
                </div>
                <span className={`pill ${iface.operationalUp ? 'ok' : !iface.up ? 'fail' : ''}`}>
                  {statusLabel}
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
                {!isSub &&
                  (peer
                    ? ` · ${iface.medium === 'wifi' ? 'Wi-Fi ↔' : '↔'} ${peer.device.name}:${peer.name}`
                    : iface.medium === 'wifi'
                      ? ' · disconnected'
                      : ' · unplugged')}
                {iface.link && (
                  <>
                    {' '}
                    <button
                      style={{ minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                      onClick={() => onDisconnectLink(iface.link!.id)}
                    >
                      {iface.medium === 'wifi' ? 'Disconnect' : 'Unplug'}
                    </button>
                  </>
                )}
              </div>

              {ipDev && (
                <>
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
                  {!isSub && (
                    <div className="row">
                      <input
                        type="text"
                        value={ipv6Drafts[iface.name] ?? ''}
                        placeholder="2001:db8:1::10/64 (IPv6)"
                        onChange={(e) =>
                          setIpv6Drafts((p) => ({ ...p, [iface.name]: e.target.value }))
                        }
                        aria-label={`${iface.name} IPv6 address`}
                      />
                      <button
                        onClick={() => {
                          setErr(null);
                          const raw = (ipv6Drafts[iface.name] ?? '').trim();
                          if (!raw) {
                            ipDev.setIpv6(iface.name, null);
                            onStateChanged();
                            return;
                          }
                          const parsed = parseIpv6Cidr(raw);
                          if (!parsed) {
                            setErr('Enter IPv6 CIDR (e.g. 2001:db8:1::10/64).');
                            return;
                          }
                          const res = ipDev.setIpv6(iface.name, parsed.addr, parsed.prefix);
                          if (res) {
                            setErr(res);
                            return;
                          }
                          setIpv6Drafts((p) => ({
                            ...p,
                            [iface.name]: ipv6CidrToString(parsed.addr, parsed.prefix),
                          }));
                          onStateChanged();
                        }}
                      >
                        Apply IPv6
                      </button>
                    </div>
                  )}
                </>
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
          <strong>Gateway &amp; DNS client</strong>
          <div className="row">
            <input
              type="text"
              value={gwDraft}
              placeholder="Gateway (192.168.10.1)"
              onChange={(e) => setGwDraft(e.target.value)}
              aria-label="Default gateway"
            />
            <button onClick={applyGateway}>Set gateway</button>
          </div>
          <div className="row">
            <input
              type="text"
              value={dnsClientDraft}
              placeholder="DNS Server (192.168.10.50)"
              onChange={(e) => setDnsClientDraft(e.target.value)}
              aria-label="DNS Server"
            />
            <button onClick={applyClientDns}>Set DNS</button>
          </div>
          <div className="row">
            <input
              type="text"
              value={gw6Draft}
              placeholder="IPv6 Gateway (2001:db8:1::1)"
              onChange={(e) => setGw6Draft(e.target.value)}
              aria-label="IPv6 Default gateway"
            />
            <button
              onClick={() => {
                setErr(null);
                const t = gw6Draft.trim();
                if (!t) {
                  ipDev.delIpv6Route(0n, 0);
                  onStateChanged();
                  return;
                }
                const gw6 = parseIpv6(t);
                if (gw6 === null) {
                  setErr(`Invalid IPv6 gateway "${t}"`);
                  return;
                }
                const had = ipDev.ipv6StaticRoutes.find((r) => r.prefix === 0);
                if (had) ipDev.delIpv6Route(0n, 0);
                const aErr = ipDev.addIpv6Route(0n, 0, gw6);
                if (aErr) {
                  if (had) ipDev.addIpv6Route(0n, 0, had.via, had.ifaceName);
                  setErr(aErr);
                  return;
                }
                onStateChanged();
              }}
            >
              Set v6 gw
            </button>
          </div>
          {device.kind === 'host' && (
            <div className="row">
              <button
                onClick={() => {
                  setDhcpMsg('Requesting DHCP lease…');
                  let out = '';
                  runDhcpRenew(
                    ipDev,
                    (s) => (out += s),
                    () => {
                      const lines = out.trim().split('\n');
                      setDhcpMsg(lines[lines.length - 1] ?? 'DHCP finished');
                      const updatedDrafts: Record<string, string> = {};
                      for (const iface of ipDev.interfaces) {
                        updatedDrafts[iface.name] = iface.ip
                          ? cidrToString(iface.ip.addr, iface.ip.prefix)
                          : '';
                      }
                      setIpDrafts((p) => ({ ...p, ...updatedDrafts }));
                      const def = ipDev.staticRoutes.find((r) => r.prefix === 0);
                      setGwDraft(def && def.via !== null ? ipToString(def.via) : '');
                      setDnsClientDraft(ipDev.nameserver !== null ? ipToString(ipDev.nameserver) : '');
                      onStateChanged();
                    },
                  );
                }}
              >
                Renew DHCP
              </button>
              <button
                onClick={() => {
                  ipDev.releaseDhcp();
                  const clearedDrafts: Record<string, string> = {};
                  for (const iface of ipDev.interfaces) clearedDrafts[iface.name] = '';
                  setIpDrafts((p) => ({ ...p, ...clearedDrafts }));
                  setGwDraft('');
                  setDnsClientDraft('');
                  setDhcpMsg('DHCP lease released');
                  onStateChanged();
                }}
              >
                Release DHCP
              </button>
              {dhcpMsg && <span className="muted">{dhcpMsg}</span>}
            </div>
          )}
        </div>
      )}

      {ipDev && device.kind === 'host' && (() => {
        const wlan = ipDev.getInterface('wlan0');
        const assoc = wlan?.link ? wlan.link.associationStatus : null;
        return (
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>Wi-Fi Client (wlan0)</strong>
              <span className={`pill ${assoc?.ok ? 'ok' : wlan?.link ? 'fail' : ''}`}>
                {!wlan?.link ? 'Not linked to AP' : assoc?.ok ? 'Associated' : assoc?.reason}
              </span>
            </div>
            <div className="row">
              <input
                type="text"
                value={wifiClientSsidDraft}
                onChange={(e) => setWifiClientSsidDraft(e.target.value)}
                placeholder="Target SSID"
                aria-label="Host Wi-Fi SSID"
              />
              <input
                type="text"
                value={wifiClientPassDraft}
                onChange={(e) => setWifiClientPassDraft(e.target.value)}
                placeholder="WPA2 passphrase (optional)"
                aria-label="Host Wi-Fi passphrase"
              />
              <button
                onClick={() => {
                  const ssid = wifiClientSsidDraft.trim();
                  if (!ssid) {
                    setErr('Enter a Wi-Fi SSID.');
                    return;
                  }
                  setErr(null);
                  ipDev.wifiClient = { ssid, passphrase: wifiClientPassDraft };
                  if (wlan?.link) {
                    const st = wlan.link.associationStatus;
                    ipDev.network.emitTrace({
                      deviceId: ipDev.id,
                      deviceName: ipDev.name,
                      iface: 'wlan0',
                      protocol: 'wifi',
                      action: st.ok ? 'associate' : 'auth-fail',
                      medium: 'wifi',
                      ssid,
                      reason: st.reason,
                    });
                  }
                  onStateChanged();
                }}
              >
                Apply Wi-Fi
              </button>
            </div>
          </div>
        );
      })()}

      {apDev && (
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Wireless Access Point</strong>
            <button
              className={apDev.wifiEnabled ? 'active' : ''}
              onClick={() => {
                apDev.wifiEnabled = !apDev.wifiEnabled;
                onStateChanged();
              }}
            >
              {apDev.wifiEnabled ? 'Radio ON' : 'Radio OFF'}
            </button>
          </div>
          <div className="row">
            <input
              type="text"
              value={apSsidDraft}
              onChange={(e) => setApSsidDraft(e.target.value)}
              placeholder="SSID (e.g. KONEK-Lab)"
              aria-label="AP SSID"
            />
            <select
              value={apSecDraft}
              onChange={(e) => setApSecDraft(e.target.value === 'wpa2' ? 'wpa2' : 'open')}
              aria-label="AP Security"
            >
              <option value="open">Open</option>
              <option value="wpa2">WPA2-PSK</option>
            </select>
            <select
              value={apChannelDraft}
              onChange={(e) => setApChannelDraft(e.target.value)}
              aria-label="AP Channel"
            >
              {[1, 6, 11, 36, 44].map((ch) => (
                <option key={ch} value={String(ch)}>
                  Ch {ch}
                </option>
              ))}
            </select>
          </div>
          <div className="row">
            {apSecDraft === 'wpa2' && (
              <input
                type="text"
                value={apPassDraft}
                onChange={(e) => setApPassDraft(e.target.value)}
                placeholder="WPA2 passphrase"
                aria-label="AP Passphrase"
              />
            )}
            <button
              onClick={() => {
                const ssid = apSsidDraft.trim();
                if (!ssid) {
                  setErr('AP SSID cannot be empty.');
                  return;
                }
                if (apSecDraft === 'wpa2' && apPassDraft.length < 4) {
                  setErr('WPA2 passphrase must be at least 4 characters.');
                  return;
                }
                setErr(null);
                apDev.ssid = ssid;
                apDev.wifiSecurity = apSecDraft;
                apDev.wifiPassphrase = apSecDraft === 'wpa2' ? apPassDraft : '';
                apDev.wifiChannel = Number(apChannelDraft) || 6;
                onStateChanged();
              }}
            >
              Apply Wi-Fi
            </button>
          </div>
          {apDev.associatedClients().length === 0 ? (
            <span className="muted">No wireless clients connected.</span>
          ) : (
            apDev.associatedClients().map((c) => (
              <div key={c.iface} className="mono">
                {c.iface} ↔ {c.device.name}:{c.peerIface} · {c.status.ok ? 'ASSOCIATED' : c.status.reason}
              </div>
            ))
          )}
        </div>
      )}

      {ipDev && isServer && (
        <>
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>DHCP Server</strong>
              <button
                className={ipDev.dhcpServer?.enabled ? 'active' : ''}
                onClick={() => applyDhcpServer(!(ipDev.dhcpServer?.enabled ?? false))}
              >
                {ipDev.dhcpServer?.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div className="row">
              <input
                type="text"
                style={{ width: 128 }}
                value={dhcpStartDraft}
                onChange={(e) => setDhcpStartDraft(e.target.value)}
                aria-label="DHCP pool start"
                placeholder="Start IP"
              />
              <input
                type="text"
                style={{ width: 128 }}
                value={dhcpEndDraft}
                onChange={(e) => setDhcpEndDraft(e.target.value)}
                aria-label="DHCP pool end"
                placeholder="End IP"
              />
            </div>
            <div className="row">
              <input
                type="text"
                style={{ width: 128 }}
                value={dhcpRouterDraft}
                onChange={(e) => setDhcpRouterDraft(e.target.value)}
                aria-label="DHCP gateway option"
                placeholder="Router (optional)"
              />
              <input
                type="text"
                style={{ width: 128 }}
                value={dhcpDnsDraft}
                onChange={(e) => setDhcpDnsDraft(e.target.value)}
                aria-label="DHCP DNS option"
                placeholder="DNS (optional)"
              />
              <button onClick={() => applyDhcpServer()}>Apply pool</button>
            </div>
            {ipDev.dhcpServer && (
              <div className="muted mono">
                Leases: {ipDev.dhcpServer.leases.size} active
                {[...ipDev.dhcpServer.leases.entries()].map(([mac, ipVal]) => (
                  <div key={mac}>
                    {mac} → {ipToString(ipVal)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>DNS Server (A records)</strong>
              <button
                className={ipDev.dnsServer?.enabled ? 'active' : ''}
                onClick={() => {
                  if (!ipDev.dnsServer) {
                    ipDev.dnsServer = { enabled: true, records: new Map() };
                  } else {
                    ipDev.dnsServer.enabled = !ipDev.dnsServer.enabled;
                  }
                  onStateChanged();
                }}
              >
                {ipDev.dnsServer?.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div className="row">
              <input
                type="text"
                style={{ width: 140 }}
                value={dnsRecHost}
                onChange={(e) => setDnsRecHost(e.target.value)}
                aria-label="DNS record hostname"
                placeholder="web.konek.local"
              />
              <input
                type="text"
                style={{ width: 120 }}
                value={dnsRecIp}
                onChange={(e) => setDnsRecIp(e.target.value)}
                aria-label="DNS record IPv4"
                placeholder="192.168.10.50"
              />
              <button onClick={addDnsRecord}>Add record</button>
            </div>
            {ipDev.dnsServer && ipDev.dnsServer.records.size > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[...ipDev.dnsServer.records.entries()].map(([host, addr]) => (
                  <div key={host} className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="mono">
                      {host} → {ipToString(addr)}
                    </span>
                    <button
                      style={{ minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                      onClick={() => {
                        ipDev.dnsServer?.records.delete(host);
                        onStateChanged();
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>HTTP Server</strong>
              <button
                className={ipDev.httpServer?.enabled ? 'active' : ''}
                onClick={() => applyHttpServer(!(ipDev.httpServer?.enabled ?? false))}
              >
                {ipDev.httpServer?.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div className="row">
              <input
                type="text"
                style={{ width: 72 }}
                value={httpPortDraft}
                onChange={(e) => setHttpPortDraft(e.target.value)}
                aria-label="HTTP server port"
                placeholder="80"
              />
              <input
                type="text"
                style={{ flex: 1 }}
                value={httpBodyDraft}
                onChange={(e) => setHttpBodyDraft(e.target.value)}
                aria-label="HTTP response body"
                placeholder="<h1>Welcome to KONEK</h1>"
              />
              <button onClick={() => applyHttpServer()}>Apply HTTP</button>
            </div>
          </div>
        </>
      )}

      {ipDev && isRouter && (
        <div className="card">
          <strong>Dynamic Routing (RIPv2 &amp; OSPF)</strong>
          <div className="row">
            <button
              className={ipDev.ripEnabled ? 'active' : ''}
              onClick={() => {
                ipDev.enableRip(!ipDev.ripEnabled);
                onStateChanged();
              }}
            >
              {ipDev.ripEnabled ? 'RIPv2 Enabled' : 'Enable RIPv2'}
            </button>
            <button
              className={ipDev.ospfEnabled ? 'active' : ''}
              onClick={() => {
                ipDev.enableOspf(!ipDev.ospfEnabled, 0);
                onStateChanged();
              }}
            >
              {ipDev.ospfEnabled ? 'OSPF Enabled (Area 0)' : 'Enable OSPF (Area 0)'}
            </button>
          </div>
          {ipDev.ospfEnabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="muted mono">Router ID: {ipDev.effectiveOspfRouterId()}</span>
              {ipDev.ospfNeighbors.size === 0 ? (
                <span className="muted">Waiting for OSPF neighbors…</span>
              ) : (
                [...ipDev.ospfNeighbors.values()].map((n) => (
                  <div key={`${n.ifaceName}-${n.routerId}`} className="mono">
                    Neighbor {n.routerId} ({n.state}) via {ipToString(n.ip)} on {n.ifaceName}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {ipDev && isRouter && (
        <div className="card">
          <strong>Routing table &amp; Static routes</strong>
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
          {ipDev.routes().map((r, idx) => {
            const code =
              r.kind === 'connected' ? 'C' : r.kind === 'ospf' ? 'O' : r.kind === 'rip' ? 'R' : 'S';
            return (
              <div key={idx} className="row" style={{ justifyContent: 'space-between' }}>
                <span className="mono">
                  {code} {ipToString(r.dest)}/{r.prefix}{' '}
                  {r.via !== null ? `via ${ipToString(r.via)} (${r.ifaceName})` : `dev ${r.ifaceName}`}
                  {r.metric !== undefined ? ` [${r.metric}]` : ''}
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
            );
          })}
        </div>
      )}

      {ipDev && isRouter && (
        <>
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>Firewall / ACL Rules</strong>
              <button
                onClick={() => {
                  ipDev.fw.tables.filter = true;
                  const next =
                    ipDev.fw.filter.forward.declared && ipDev.fw.filter.forward.policy === 'drop'
                      ? 'accept'
                      : 'drop';
                  ipDev.fw.declareFilter('forward', 'forward', next);
                  onStateChanged();
                }}
              >
                Policy: {ipDev.fw.filter.forward.declared ? ipDev.fw.filter.forward.policy.toUpperCase() : 'ACCEPT'}
              </button>
            </div>
            <div className="row">
              <select
                aria-label="ACL verdict"
                value={aclVerdictDraft}
                onChange={(e) => setAclVerdictDraft(e.target.value === 'accept' ? 'accept' : 'drop')}
              >
                <option value="drop">Deny (drop)</option>
                <option value="accept">Permit (accept)</option>
              </select>
              <select
                aria-label="ACL protocol"
                value={aclProtoDraft}
                onChange={(e) => {
                  const v = e.target.value;
                  setAclProtoDraft(v === 'icmp' || v === 'tcp' || v === 'udp' ? v : 'any');
                }}
              >
                <option value="any">Any IP</option>
                <option value="icmp">ICMP</option>
                <option value="tcp">TCP</option>
                <option value="udp">UDP</option>
              </select>
              {(aclProtoDraft === 'tcp' || aclProtoDraft === 'udp') && (
                <input
                  type="text"
                  style={{ width: 84 }}
                  value={aclPortDraft}
                  onChange={(e) => setAclPortDraft(e.target.value)}
                  placeholder="Port 80"
                  aria-label="ACL destination port"
                />
              )}
            </div>
            <div className="row">
              <input
                type="text"
                value={aclSrcDraft}
                onChange={(e) => setAclSrcDraft(e.target.value)}
                placeholder="Src CIDR or any"
                aria-label="ACL source CIDR"
              />
              <input
                type="text"
                value={aclDstDraft}
                onChange={(e) => setAclDstDraft(e.target.value)}
                placeholder="Dst CIDR or any"
                aria-label="ACL destination CIDR"
              />
              <button
                onClick={() => {
                  setErr(null);
                  const parseNet = (raw: string) => {
                    const t = raw.trim();
                    if (!t || t.toLowerCase() === 'any') return undefined;
                    if (t.includes('/')) {
                      const p = parseCidr(t);
                      return p ? { addr: networkOf(p.addr, p.prefix), prefix: p.prefix } : null;
                    }
                    const s = parseIp(t);
                    return s !== null ? { addr: s, prefix: 32 } : null;
                  };
                  const srcNet = parseNet(aclSrcDraft);
                  const dstNet = parseNet(aclDstDraft);
                  if (srcNet === null || dstNet === null) {
                    setErr('Enter ACL Src/Dst as CIDR (e.g. 192.168.10.0/24), host IP, or blank/any.');
                    return;
                  }
                  let dport: number | undefined;
                  if ((aclProtoDraft === 'tcp' || aclProtoDraft === 'udp') && aclPortDraft.trim()) {
                    const p = Number(aclPortDraft.trim());
                    if (!Number.isInteger(p) || p < 1 || p > 65535) {
                      setErr('Enter a valid port 1..65535.');
                      return;
                    }
                    dport = p;
                  }
                  ipDev.addAclRule({
                    verdict: aclVerdictDraft,
                    proto: aclProtoDraft === 'any' ? undefined : aclProtoDraft,
                    srcNet,
                    dstNet,
                    dport,
                  });
                  setAclSrcDraft('');
                  setAclDstDraft('');
                  setAclPortDraft('');
                  onStateChanged();
                }}
              >
                Add ACL
              </button>
            </div>
            {ipDev.fw.filter.forward.rules.length === 0 ? (
              <span className="muted">No forward ACL rules configured.</span>
            ) : (
              ipDev.fw.filter.forward.rules.map((r) => (
                <div key={r.handle} className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="mono">
                    #{r.handle} {filterRuleText(r)}
                  </span>
                  <button
                    style={{ minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                    onClick={() => {
                      ipDev.fw.deleteHandle(r.handle);
                      onStateChanged();
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <strong>NAT / PAT Overload</strong>
            <div className="row">
              <select
                aria-label="NAT outside interface"
                value={physicalPorts.some((p) => p.name === natIfaceDraft) ? natIfaceDraft : physicalPorts[0]?.name ?? 'g0/0'}
                onChange={(e) => setNatIfaceDraft(e.target.value)}
              >
                {physicalPorts.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={natSrcDraft}
                onChange={(e) => setNatSrcDraft(e.target.value)}
                placeholder="Inside CIDR (optional)"
                aria-label="NAT inside CIDR"
              />
              <button
                onClick={() => {
                  setErr(null);
                  const outIf = physicalPorts.some((p) => p.name === natIfaceDraft)
                    ? natIfaceDraft
                    : physicalPorts[0]?.name ?? 'g0/0';
                  let srcNet: { addr: number; prefix: number } | undefined;
                  if (natSrcDraft.trim()) {
                    const p = parseCidr(natSrcDraft.trim());
                    if (!p) {
                      setErr('Enter inside source as CIDR (e.g. 192.168.10.0/24).');
                      return;
                    }
                    srcNet = { addr: networkOf(p.addr, p.prefix), prefix: p.prefix };
                  }
                  const res = ipDev.enableNatOverload(outIf, srcNet);
                  if (res) {
                    setErr(res);
                    return;
                  }
                  setNatSrcDraft('');
                  onStateChanged();
                }}
              >
                Enable NAT
              </button>
            </div>
            {ipDev.fw.nat.postrouting.rules.length === 0 ? (
              <span className="muted">No NAT overload rules configured.</span>
            ) : (
              ipDev.fw.nat.postrouting.rules.map((nr) => (
                <div key={nr.handle} className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="mono">
                    #{nr.handle} {natRuleText(nr)}
                  </span>
                  <button
                    style={{ minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                    onClick={() => {
                      ipDev.fw.deleteHandle(nr.handle);
                      onStateChanged();
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
            {ipDev.getNatTranslations().length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="muted">Active NAT translations:</span>
                {ipDev.getNatTranslations().map((e, idx) => (
                  <div key={idx} className="mono">
                    {e.orig.proto.toUpperCase()} {ipToString(e.orig.srcIp)}:{e.orig.srcPort} →{' '}
                    {ipToString(e.trans.srcIp)}:{e.trans.srcPort}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {ipDev && isRouter && (
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>IPv6 Routing &amp; NDP</strong>
            <button
              className={ipDev.ipv6UnicastRouting ? 'active' : ''}
              onClick={() => {
                ipDev.ipv6UnicastRouting = !ipDev.ipv6UnicastRouting;
                onStateChanged();
              }}
            >
              {ipDev.ipv6UnicastRouting ? 'IPv6 Routing Enabled' : 'Enable IPv6 Routing'}
            </button>
          </div>
          {ipDev.routes6().length === 0 ? (
            <span className="muted">No IPv6 routes configured.</span>
          ) : (
            ipDev.routes6().map((r, idx) => (
              <div key={idx} className="mono">
                {r.kind === 'connected' ? 'C6' : 'S6'} {ipv6CidrToString(r.dest, r.prefix)}{' '}
                {r.via !== null ? `via ${ipv6ToString(r.via)}` : `dev ${r.ifaceName}`}
              </div>
            ))
          )}
          {ipDev.freshNdpEntries().size > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="muted">NDP neighbors:</span>
              {[...ipDev.freshNdpEntries().entries()].map(([addr, e]) => (
                <div key={addr.toString()} className="mono">
                  {ipv6ToString(addr)} → {e.mac} ({e.ifaceName})
                </div>
              ))}
            </div>
          )}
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
