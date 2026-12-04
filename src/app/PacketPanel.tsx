import { useMemo, useState } from 'react';
import type { TraceEvent, TraceProtocol } from '../engine';

interface PacketPanelProps {
  traces: TraceEvent[];
  clock: number;
  paused: boolean;
  canStep?: boolean;
  speed: number;
  selectedTraceId?: number | null;
  onSelectTrace?: (ev: TraceEvent | null) => void;
  onTogglePause: () => void;
  onStepNext: () => void;
  onChangeSpeed: (s: number) => void;
  onResetDynamic: () => void;
  onClearTrace: () => void;
}

const SVC_PROTOCOLS = new Set<TraceProtocol>(['dhcp', 'dns', 'tcp', 'http']);
const RTG_PROTOCOLS = new Set<TraceProtocol>(['rip', 'ospf']);
const SEC_PROTOCOLS = new Set<TraceProtocol>(['firewall', 'nat']);
const V6_PROTOCOLS = new Set<TraceProtocol>(['ipv6', 'icmpv6', 'ndp']);

const FILTERS: { id: 'all' | 'svc' | 'rtg' | 'sec' | 'v6' | TraceProtocol; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'arp', label: 'ARP' },
  { id: 'icmp', label: 'ICMP' },
  { id: 'ipv4', label: 'IPv4' },
  { id: 'ethernet', label: 'Ethernet' },
  { id: 'stp', label: 'STP' },
  { id: 'rtg', label: 'Routing' },
  { id: 'sec', label: 'Security' },
  { id: 'v6', label: 'IPv6' },
  { id: 'svc', label: 'Services' },
];

export function PacketPanel({
  traces,
  clock,
  paused,
  canStep = true,
  speed,
  selectedTraceId = null,
  onSelectTrace,
  onTogglePause,
  onStepNext,
  onChangeSpeed,
  onResetDynamic,
  onClearTrace,
}: PacketPanelProps) {
  const [filter, setFilter] = useState<'all' | 'svc' | 'rtg' | 'sec' | 'v6' | TraceProtocol>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const visible = useMemo(() => (
    filter === 'all'
      ? traces
      : filter === 'svc'
        ? traces.filter((t) => SVC_PROTOCOLS.has(t.protocol))
        : filter === 'rtg'
          ? traces.filter((t) => RTG_PROTOCOLS.has(t.protocol))
          : filter === 'sec'
            ? traces.filter((t) => SEC_PROTOCOLS.has(t.protocol))
            : filter === 'v6'
              ? traces.filter((t) => V6_PROTOCOLS.has(t.protocol))
              : traces.filter((t) => t.protocol === filter)
  )
    .slice()
    .reverse(), [filter, traces]);

  return (
    <>
      <div className="card">
        <div className="row">
          <button className={paused ? 'primary' : ''} onClick={onTogglePause}>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button disabled={!canStep} onClick={onStepNext}>Step</button>
          <button aria-label={`Simulation speed ${speed} times. Change speed`}
            onClick={() => onChangeSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}>
            Speed {speed}×
          </button>
          <button onClick={onResetDynamic}>Reset simulation</button>
          <button disabled={!traces.length} onClick={onClearTrace}>Clear log</button>
          <span className="mono muted">t = {clock}ms</span>
        </div>
        <div className="row">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              className={filter === f.id ? 'active' : ''}
              aria-pressed={filter === f.id}
              style={{ minHeight: 48, padding: '4px 10px', fontSize: 12 }}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="card">
          {traces.length === 0 ? (
            'No events yet. Send a ping to see how the simulator finds a path and whether a reply comes back.'
          ) : (
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>
                No {FILTERS.find((f) => f.id === filter)?.label ?? filter} trace events matching this filter ({traces.length} total captured).
              </span>
              <button type="button" onClick={() => setFilter('all')}>
                Show all
              </button>
            </div>
          )}
        </div>
      ) : (
        visible.map((ev) => {
          const open = expandedId === ev.id;
          const isSel = selectedTraceId === ev.id;
          return (
            <div
              key={ev.id}
              className={`trace-row ${ev.protocol} ${ev.action}${isSel ? ' selected-trace' : ''}`}
            >
              <button
                type="button"
                className="trace-row-btn"
                aria-expanded={open}
                onClick={() => {
                  const nextOpen = open ? null : ev.id;
                  setExpandedId(nextOpen);
                  onSelectTrace?.(nextOpen !== null ? ev : null);
                }}
              >
                <div className="trace-row-head">
                  <div>
                    <strong>
                      [{ev.t}ms] {ev.protocol.toUpperCase()} · {ev.deviceName}
                      {ev.iface ? `:${ev.iface}` : ''}
                    </strong>{' '}
                    <span>{ev.action}</span>
                  </div>
                  <span className="muted" aria-hidden="true">
                    {open ? '▾' : '▸'}
                  </span>
                </div>
                <div className="muted">{ev.reason}</div>
              </button>
              {open && (
                <div className="osi-stack" aria-label="Recorded event details">
                  <div className={`osi-layer osi-l4${/drop|deny|fail|timeout|miss|exceeded/.test(ev.action) ? ' osi-drop' : ''}`}>
                    <strong>Protocol and decision</strong>
                    <span>
                      {ev.protocol.toUpperCase()} ({ev.action}) — {ev.reason}
                    </span>
                    {(ev.srcPort !== undefined || ev.dstPort !== undefined) && (
                      <span>Ports {ev.srcPort ?? 'unknown'} → {ev.dstPort ?? 'unknown'}</span>
                    )}
                  </div>
                  {(ev.srcIp || ev.dstIp || ev.ttl !== undefined || ev.hopLimit !== undefined ||
                    ev.ipProtocol !== undefined || ev.icmpv6Type !== undefined || ev.correlationId) && (
                    <div className="osi-layer osi-l3">
                      <strong>Network layer · IP</strong>
                      <span>
                        {ev.srcIp && ev.dstIp ? `${ev.srcIp} → ${ev.dstIp}` : ev.srcIp ? `From ${ev.srcIp}` : ev.dstIp ? `To ${ev.dstIp}` : ''}
                        {ev.ipProtocol !== undefined ? ` · IP protocol ${ev.ipProtocol}` : ''}
                        {ev.ttl !== undefined ? ` · TTL ${ev.ttl}` : ''}
                        {ev.hopLimit !== undefined ? ` · Hop Limit ${ev.hopLimit}` : ''}
                        {ev.icmpv6Type !== undefined ? ` · ICMPv6 type ${ev.icmpv6Type}` : ''}
                        {ev.correlationId ? ` · ${ev.correlationId}` : ''}
                      </span>
                    </div>
                  )}
                  {(ev.srcMac || ev.dstMac || ev.vlan !== undefined) && (
                    <div className="osi-layer osi-l2">
                      <strong>Data link layer · MAC</strong>
                      <span>
                        {ev.srcMac && ev.dstMac ? `${ev.srcMac} → ${ev.dstMac}` : ev.srcMac ? `From ${ev.srcMac}` : ev.dstMac ? `To ${ev.dstMac}` : ''}
                        {ev.vlan !== undefined ? ` · 802.1Q VLAN ${ev.vlan}` : ''}
                      </span>
                    </div>
                  )}
                  {(ev.iface || ev.medium) && <div className="osi-layer osi-l1">
                    <strong>Interface and medium</strong>
                    <span>
                      {ev.deviceName}
                      {ev.iface ? `:${ev.iface}` : ''}
                      {ev.medium === 'wifi' && ` · Wi-Fi${ev.ssid ? ` (${ev.ssid})` : ''}`}
                      {ev.medium === 'ethernet' && ' · Ethernet'}
                    </span>
                  </div>}
                </div>
              )}
            </div>
          );
        })
      )}
    </>
  );
}
