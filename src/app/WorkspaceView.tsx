import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  type NodeChange,
} from '@xyflow/react';
import {
  ApDevice,
  L3SwitchDevice,
  Network,
  SwitchDevice,
  createDevice,
  ipv6CidrToString,
  restoreNetwork,
  sendSimplePdu,
  serializeNetwork,
  type Device,
  type DeviceKind,
  type Link,
  type SaveFile,
  type TraceEvent,
  type WireTransfer,
} from '../engine';
import { createCliSession, type CliSession } from '../commands';
import {
  buildLabNetwork,
  gradeLab,
  type AppMode,
  type CustomLabFile,
  type LabDefinition,
  type LabGradeReport,
} from '../labs';
import {
  buildStarterCustomLab,
  copyJsonToClipboard,
  downloadOrShareJson,
  exportCustomLabJson,
  exportProjectJson,
  parseImportedJsonText,
  readJsonFile,
} from '../storage';
import { DeviceGlyph, WbDeviceNode, type WbNode } from './DeviceNode';
import { PacketEdge, type ActiveEdgePulse, type WbEdge } from './PacketEdge';
import { WirePlaybackQueue } from './wirePlayback';
import { InspectorPanel } from './InspectorPanel';
import { TerminalPanel } from './TerminalPanel';
import { PacketPanel } from './PacketPanel';
import { LabOverlay } from './LabOverlay';
import { LabBuilderModal } from './LabBuilderModal';
import { networkConfigFingerprint } from './labState';
import { describePort, resolvePortPairAction, selectDefaultPortPair } from './portPicker';
import { useDialogFocusTrap } from './useDialogFocusTrap';

const ADD_DEVICE_CHOICES: Array<{
  kind: DeviceKind;
  label: string;
  description: string;
}> = [
  {
    kind: 'host',
    label: 'PC / Host',
    description: 'A computer you can give an IP address, join to Wi-Fi, and use to test the network.',
  },
  {
    kind: 'switch',
    label: 'L2 Switch',
    description: 'Connects devices on a local network. Supports virtual LANs (VLANs) and Spanning Tree.',
  },
  {
    kind: 'l3switch',
    label: 'L3 Switch',
    description: 'Connects local devices and can route IP traffic between virtual LANs.',
  },
  {
    kind: 'router',
    label: 'Router',
    description: 'Moves IP packets between networks using routes you configure or learn automatically.',
  },
  {
    kind: 'firewall',
    label: 'Firewall',
    description: 'Uses access control rules to allow or block traffic passing through it.',
  },
  {
    kind: 'server',
    label: 'Server',
    description: 'Can assign IP settings (DHCP), look up names (DNS), or serve a test web page (HTTP).',
  },
  {
    kind: 'ap',
    label: 'Wi-Fi access point',
    description: 'Connects nearby wireless devices to your wired network.',
  },
];

const nodeTypes = { wb: WbDeviceNode };
const edgeTypes = { packet: PacketEdge };
const MAX_HISTORY = 30;

function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore environments rejecting vibrate
  }
}

function formatDevicePrimaryLabel(d: Device): string {
  if (d instanceof ApDevice) return `Wi-Fi: ${d.ssid}`;
  if (d instanceof L3SwitchDevice) {
    const svi = [...d.svis.values()].find((s) => s.ip);
    if (svi?.ip) {
      return `SVI ${(svi.ip.addr >>> 24) & 255}.${(svi.ip.addr >>> 16) & 255}.${(svi.ip.addr >>> 8) & 255}.${svi.ip.addr & 255}/${svi.ip.prefix}`;
    }
    return d.ipRoutingEnabled ? 'L3 Routing ON' : 'L3 Switch (SVI)';
  }
  const firstIp = d.interfaces.find((i) => i.ip);
  if (firstIp?.ip) {
    return `${(firstIp.ip.addr >>> 24) & 255}.${(firstIp.ip.addr >>> 16) & 255}.${(firstIp.ip.addr >>> 8) & 255}.${firstIp.ip.addr & 255}/${firstIp.ip.prefix}`;
  }
  const firstIp6 = d.interfaces.find((i) => i.ipv6);
  if (firstIp6?.ipv6) return ipv6CidrToString(firstIp6.ipv6.addr, firstIp6.ipv6.prefix);
  return '';
}

export interface WorkspaceSession {
  projectId: string;
  name: string;
  mode: AppMode;
  lab: LabDefinition | null;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
  isStored?: boolean;
}

interface WorkspaceViewProps {
  initial: WorkspaceSession;
  onBackHome: () => void;
  onSaveProject: (
    projectId: string,
    name: string,
    mode: AppMode,
    labId: string | undefined,
    save: SaveFile,
    exercise?: LabDefinition,
  ) => Promise<void>;
  onSaveCustomLab: (file: CustomLabFile) => Promise<void>;
  onLabPassed: (lab: Pick<LabDefinition, 'id' | 'isCustom'>, passed: number, total: number) => Promise<void>;
}

function projectNodes(
  net: Network,
  posMap: Record<string, { x: number; y: number }>,
  connectFrom: string | null,
  hopDeviceId: string | null = null,
  pduFrom: string | null = null,
  dropDevId: string | null = null,
  selectedId: string | null = null,
): WbNode[] {
  return [...net.devices.values()].map((d) => {
    const physical = d.interfaces.filter((i) => !i.parent);
    const operational = physical.filter((i) => i.operationalUp).length;
    const available = physical.filter((i) => !i.link).length;
    const ipLabel = formatDevicePrimaryLabel(d);
    return {
      id: d.id,
      type: 'wb',
      position: posMap[d.id] ?? { x: 80, y: 80 },
      selected: d.id === selectedId,
      ariaLabel: `${d.name}, ${d.kind}, ${operational} active links, ${available} available ports`,
      data: {
        kind: d.kind,
        label: d.name,
        ipLabel,
        operational,
        available,
        status: operational ? `${operational} active ${operational === 1 ? 'link' : 'links'}` : 'No active link',
        connectSrc: d.id === connectFrom,
        hopActive: d.id === hopDeviceId,
        pduSrc: d.id === pduFrom,
        dropActive: d.id === dropDevId,
      },
    };
  });
}

function linkStatus(l: Link): string {
  for (const end of [l.a, l.b]) {
    if (end.errDisabled) {
      return `Security shut down ${end.device.name}:${end.name}`;
    }
    if (!end.up) return `Port disabled on ${end.device.name}:${end.name}`;
  }
  if (l.medium === 'wifi') {
    const assoc = l.associationStatus;
    return assoc.ok ? 'Wi-Fi associated' : assoc.reason;
  }
  for (const end of [l.a, l.b]) {
    if (end.device instanceof SwitchDevice && end.device.getStpPort(end.name).state === 'blocking') {
      return `Spanning Tree blocks ${end.device.name}:${end.name}`;
    }
  }
  return 'Ethernet link up';
}

function projectEdges(
  net: Network,
  selectedEdgeId: string | null,
  pulses?: Map<string, ActiveEdgePulse>,
  hopTrace?: TraceEvent | null,
  showPortLabels = false,
): WbEdge[] {
  const links = [...net.links.values()];
  const groups = new Map<string, Link[]>();
  for (const link of links) {
    const key = JSON.stringify([link.a.device.id, link.b.device.id].sort());
    const group = groups.get(key);
    if (group) group.push(link);
    else groups.set(key, [link]);
  }
  const offsets = new Map<string, number>();
  for (const group of groups.values()) {
    group.forEach((link, index) => {
      const direction = link.a.device.id < link.b.device.id ? 1 : -1;
      offsets.set(link.id, direction * (index - (group.length - 1) / 2) * 34);
    });
  }
  return links.map((l) => {
    const status = linkStatus(l);
    const blocked = status.startsWith('Spanning Tree blocks');
    const up = status === 'Ethernet link up' || status === 'Wi-Fi associated' || blocked;
    const isSel = l.id === selectedEdgeId;
    const showPorts = isSel || showPortLabels;
    const activePulse = pulses?.get(l.id) ?? null;
    const hopHighlighted = Boolean(
      hopTrace?.iface &&
        ((l.a.device.id === hopTrace.deviceId && l.a.name === hopTrace.iface) ||
          (l.b.device.id === hopTrace.deviceId && l.b.name === hopTrace.iface)),
    );

    const wifi = l.medium === 'wifi';
    const summary = blocked ? 'STP blocked' : !up ? (wifi ? 'Wi-Fi down' : 'Link down') : wifi ? 'Wi-Fi' : '';
    const endpoints = `${l.a.device.name}:${l.a.name} to ${l.b.device.name}:${l.b.name}`;
    return {
      id: l.id,
      type: 'packet',
      source: l.a.device.id,
      target: l.b.device.id,
      ariaLabel: `${endpoints}, ${status}`,
      label: showPorts
        ? [summary, `${l.a.name} ↔ ${l.b.name}`].filter(Boolean).join(' · ')
        : summary || undefined,
      data: { activePulse, hopHighlighted, selected: isSel, offset: offsets.get(l.id) },
      style: {
        stroke: isSel ? '#2563eb' : !up ? '#b91c1c' : blocked ? '#d97706' : wifi ? '#0284c7' : '#0f766e',
        strokeWidth: isSel ? 4 : 2,
        strokeDasharray: wifi ? '2 5' : !up ? '5 4' : blocked ? '6 4' : undefined,
        strokeLinecap: 'round',
      },
    };
  });
}

function WorkspaceInner({
  initial,
  onBackHome,
  onSaveProject,
  onSaveCustomLab,
  onLabPassed,
}: WorkspaceViewProps) {
  const netRef = useRef<Network>(initial.network);
  const posRef = useRef<Record<string, { x: number; y: number }>>(initial.positions);
  const sessionsRef = useRef<Map<string, CliSession>>(new Map());

  const [projectId] = useState(initial.projectId);
  const [projectName, setProjectName] = useState(initial.name);
  const [lab, setLab] = useState<LabDefinition | null>(initial.lab);
  const [nodes, setNodes] = useState<WbNode[]>([]);
  const [edges, setEdges] = useState<WbEdge[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [sendMode, setSendMode] = useState(false);
  const [sendFrom, setSendFrom] = useState<string | null>(null);
  const [dropDeviceId, setDropDeviceId] = useState<string | null>(null);
  const [portPicker, setPortPicker] = useState<{
    aId: string;
    bId: string;
    aPort: string;
    bPort: string;
    error?: string | null;
  } | null>(null);

  const [tab, setTab] = useState<'config' | 'cli' | 'packets' | 'lab'>(
    initial.lab ? 'lab' : 'config',
  );
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [termFullscreen, setTermFullscreen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [devicesModalOpen, setDevicesModalOpen] = useState(false);
  const [jsonModal, setJsonModal] = useState<{ open: boolean; text: string }>({
    open: false,
    text: '',
  });
  const [importError, setImportError] = useState<string | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [speed, setSpeed] = useState(1);
  const [showPortLabels, setShowPortLabels] = useState(false);
  const [clock, setClock] = useState(0);
  const [traces, setTraces] = useState<TraceEvent[]>([]);
  const [selectedTrace, setSelectedTrace] = useState<TraceEvent | null>(null);
  const [wireToast, setWireToast] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; error?: boolean; ok?: boolean } | null>(null);
  const [labReport, setLabReport] = useState<LabGradeReport | null>(null);
  const [reportStale, setReportStale] = useState(false);
  const checkedFingerprintRef = useRef<string | null>(null);

  const [cliTranscripts, setCliTranscripts] = useState<Record<string, string>>({});
  const [cliHistories, setCliHistories] = useState<Record<string, string[]>>({});

  const activePulsesRef = useRef<Map<string, ActiveEdgePulse>>(new Map());
  const wireQueueRef = useRef(new WirePlaybackQueue());
  const probingRef = useRef(false);
  const traceChangedRef = useRef(false);
  const topologyChangedRef = useRef(false);
  const wirePlayingRef = useRef(false);
  const wireStepTimerRef = useRef<number | null>(null);
  const toastClearTimerRef = useRef<number | null>(null);
  const dropFlashTimerRef = useRef<number | null>(null);
  const activePduCancelRef = useRef<(() => void) | null>(null);
  const hopTraceRef = useRef<TraceEvent | null>(null);
  const speedRef = useRef(speed);
  const showPortLabelsRef = useRef(showPortLabels);
  const selectedEdgeRef = useRef(selectedEdgeId);
  const selectedDeviceRef = useRef(selectedId);
  const connectFromRef = useRef(connectFrom);
  const sendFromRef = useRef(sendFrom);
  const dropDeviceRef = useRef(dropDeviceId);
  speedRef.current = speed;
  showPortLabelsRef.current = showPortLabels;
  selectedEdgeRef.current = selectedEdgeId;
  selectedDeviceRef.current = selectedId;
  connectFromRef.current = connectFrom;
  sendFromRef.current = sendFrom;
  dropDeviceRef.current = dropDeviceId;
  const workspaceShellRef = useRef<HTMLDivElement>(null);
  const wsFileInputRef = useRef<HTMLInputElement>(null);
  const addDeviceReturnRef = useRef<HTMLElement | null>(null);

  const closeDeviceModal = useCallback(() => {
    setDeviceMenuOpen(false);
  }, []);

  const closePortPicker = useCallback(() => {
    setPortPicker(null);
    connectFromRef.current = null;
    setConnectFrom(null);
    setConnectMode(false);
    setNodes((current) => current.map((node) => node.data.connectSrc
      ? { ...node, data: { ...node.data, connectSrc: false } }
      : node));
  }, []);

  const activeDialog = deviceMenuOpen
    ? 'add-device'
    : portPicker
      ? 'port-picker'
      : builderOpen
        ? 'builder'
        : jsonModal.open
          ? 'json'
          : devicesModalOpen
            ? 'devices'
            : moreOpen
              ? 'more'
              : null;

  useDialogFocusTrap(
    workspaceShellRef,
    activeDialog,
    () => {
      switch (activeDialog) {
        case 'add-device': closeDeviceModal(); break;
        case 'port-picker': closePortPicker(); break;
        case 'builder': setBuilderOpen(false); break;
        case 'json': setJsonModal({ open: false, text: '' }); break;
        case 'devices': setDevicesModalOpen(false); break;
        case 'more': setMoreOpen(false); break;
      }
    },
    activeDialog === 'add-device' ? addDeviceReturnRef : undefined,
  );

  const [initialSnapshot] = useState(() =>
    serializeNetwork(initial.network, initial.positions, { includeRuntime: false }),
  );
  const historyRef = useRef<{ stack: SaveFile[]; index: number }>({
    stack: [initialSnapshot],
    index: 0,
  });
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  const { fitView, screenToFlowPosition } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);

  const clearWirePlayback = useCallback(() => {
    wireQueueRef.current = new WirePlaybackQueue();
    probingRef.current = false;
    wirePlayingRef.current = false;
    activePulsesRef.current.clear();
    if (wireStepTimerRef.current !== null) {
      window.clearTimeout(wireStepTimerRef.current);
      wireStepTimerRef.current = null;
    }
    if (toastClearTimerRef.current !== null) {
      window.clearTimeout(toastClearTimerRef.current);
      toastClearTimerRef.current = null;
    }
    if (dropFlashTimerRef.current !== null) {
      window.clearTimeout(dropFlashTimerRef.current);
      dropFlashTimerRef.current = null;
    }
    if (activePduCancelRef.current) {
      activePduCancelRef.current();
      activePduCancelRef.current = null;
    }
    setDropDeviceId(null);
    setWireToast(null);
  }, []);

  useEffect(() => {
    return () => {
      clearWirePlayback();
    };
  }, [clearWirePlayback]);

  const drainWireQueue = useCallback((allowWhilePaused = false) => {
    if ((pausedRef.current && !allowWhilePaused) || wirePlayingRef.current) return;

    const net = netRef.current;
    // A queued trace can refer to a link removed since the frame was sent.
    const batch = wireQueueRef.current.nextBatch().filter((t) => net.links.has(t.linkId));
    if (batch.length === 0) {
      if (wireQueueRef.current.length) drainWireQueue(allowWhilePaused);
      return;
    }

    if (toastClearTimerRef.current !== null) {
      window.clearTimeout(toastClearTimerRef.current);
      toastClearTimerRef.current = null;
    }

    wirePlayingRef.current = true;
    const hopMs = Math.max(450, Math.min(2600, Math.round(1250 / speedRef.current)));

    for (const t of batch) {
      const link = net.links.get(t.linkId);
      const reverse = Boolean(link && link.b.device.id === t.fromDeviceId);
      activePulsesRef.current.set(t.linkId, {
        id: t.id,
        kind: t.kind,
        reverse,
        durationMs: hopMs,
      });
    }

    if (batch.length === 1) {
      const t = batch[0];
      const from = net.devices.get(t.fromDeviceId)?.name ?? t.fromDeviceId;
      const to = net.devices.get(t.toDeviceId)?.name ?? t.toDeviceId;
      const link = net.links.get(t.linkId);
      const via = link?.medium === 'wifi' ? ' [Wi-Fi]' : '';
      setWireToast(`✉ ${t.kind.toUpperCase()} ${from} → ${to}${via}`);
    } else {
      const t = batch[0];
      const from = net.devices.get(t.fromDeviceId)?.name ?? t.fromDeviceId;
      setWireToast(`✉ ${t.kind.toUpperCase()} ${from} → ${batch.length} links`);
    }

    setEdges(
      projectEdges(
        net,
        selectedEdgeRef.current,
        activePulsesRef.current,
        hopTraceRef.current,
        showPortLabelsRef.current,
      ),
    );

    wireStepTimerRef.current = window.setTimeout(() => {
      wireStepTimerRef.current = null;
      for (const t of batch) {
        const cur = activePulsesRef.current.get(t.linkId);
        if (cur && cur.id === t.id) activePulsesRef.current.delete(t.linkId);
      }
      wirePlayingRef.current = false;
      setEdges(
        projectEdges(
          netRef.current,
          selectedEdgeRef.current,
          activePulsesRef.current,
          hopTraceRef.current,
          showPortLabelsRef.current,
        ),
      );
      if (wireQueueRef.current.length > 0) {
        drainWireQueue();
      } else {
        toastClearTimerRef.current = window.setTimeout(() => {
          toastClearTimerRef.current = null;
          setWireToast(null);
        }, 2600);
      }
    }, hopMs);
  }, []);

  const attachNetworkHooks = useCallback(
    (net: Network) => {
      net.onTrace = (event) => {
        traceChangedRef.current = true;
        if (event.protocol === 'stp' || event.reason.startsWith('port-security')) topologyChangedRef.current = true;
      };
      net.onWireTransfer = (t: WireTransfer) => {
        wireQueueRef.current.enqueue(t, probingRef.current);
        drainWireQueue();
      };
    },
    [drainWireQueue],
  );

  const syncHistoryMeta = useCallback(() => {
    const h = historyRef.current;
    setHistoryMeta({
      canUndo: h.index > 0,
      canRedo: h.index < h.stack.length - 1,
    });
  }, []);

  const resetHistory = useCallback(
    (net: Network, pos: Record<string, { x: number; y: number }>) => {
      historyRef.current = {
        stack: [serializeNetwork(net, pos, { includeRuntime: false })],
        index: 0,
      };
      syncHistoryMeta();
    },
    [syncHistoryMeta],
  );

  const recordHistorySnapshot = useCallback(() => {
    const snap = serializeNetwork(netRef.current, posRef.current, { includeRuntime: false });
    const h = historyRef.current;
    const current = h.stack[h.index];
    if (current && JSON.stringify(current) === JSON.stringify(snap)) return;
    const trimmed = h.stack.slice(0, h.index + 1);
    trimmed.push(snap);
    if (trimmed.length > MAX_HISTORY) trimmed.shift();
    historyRef.current = { stack: trimmed, index: trimmed.length - 1 };
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const applyHistoryStep = useCallback(
    (delta: -1 | 1) => {
      const h = historyRef.current;
      const nextIdx = h.index + delta;
      if (nextIdx < 0 || nextIdx >= h.stack.length) return;
      let restored: ReturnType<typeof restoreNetwork>;
      try {
        restored = restoreNetwork(h.stack[nextIdx]);
      } catch (err) {
        setBanner({ text: err instanceof Error ? err.message : 'Could not restore this edit.', error: true });
        return;
      }
      clearWirePlayback();
      hopTraceRef.current = null;
      setSelectedTrace(null);
      netRef.current = restored.network;
      posRef.current = restored.positions;
      sessionsRef.current.clear();
      setCliTranscripts({});
      attachNetworkHooks(restored.network);
      h.index = nextIdx;
      syncHistoryMeta();
      const selected = selectedDeviceRef.current;
      const nextSelected = selected && restored.network.devices.has(selected) ? selected : null;
      selectedDeviceRef.current = nextSelected;
      selectedEdgeRef.current = null;
      setSelectedId(nextSelected);
      setSelectedEdgeId(null);
      setConnectMode(false);
      setConnectFrom(null);
      setSendMode(false);
      setSendFrom(null);
      sendFromRef.current = null;
      dropDeviceRef.current = null;
      setPortPicker(null);
      setNodes(projectNodes(restored.network, restored.positions, null, null, null, null, nextSelected));
      setEdges(projectEdges(restored.network, null));
      setClock(restored.network.now);
      setTraces([...restored.network.traceLog]);
      if (checkedFingerprintRef.current !== null) {
        setReportStale(networkConfigFingerprint(restored.network) !== checkedFingerprintRef.current);
      }
      setBanner({ text: delta < 0 ? 'Undid last change' : 'Redid change' });
    },
    [attachNetworkHooks, clearWirePlayback, syncHistoryMeta],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        applyHistoryStep(-1);
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        applyHistoryStep(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyHistoryStep]);

  const syncAll = useCallback(
    (
      cf: string | null = connectFromRef.current,
      selEdge: string | null = selectedEdgeRef.current,
      hop: TraceEvent | null = hopTraceRef.current,
      pduFrom: string | null = sendFromRef.current,
      dropDev: string | null = dropDeviceRef.current,
      portLabels: boolean = showPortLabelsRef.current,
    ) => {
      const net = netRef.current;
      setNodes(projectNodes(net, posRef.current, cf, hop?.deviceId ?? null, pduFrom, dropDev, selectedDeviceRef.current));
      setEdges(projectEdges(net, selEdge, activePulsesRef.current, hop, portLabels));
      setClock(net.now);
      setTraces([...net.traceLog]);
      traceChangedRef.current = false;
      topologyChangedRef.current = false;
      if (checkedFingerprintRef.current !== null) {
        setReportStale(networkConfigFingerprint(net) !== checkedFingerprintRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    attachNetworkHooks(netRef.current);
    const first = [...netRef.current.devices.values()][0];
    selectedDeviceRef.current = first?.id ?? null;
    setSelectedId(first?.id ?? null);
    syncAll(null, null);
    const timer = window.setTimeout(() => fitView({ padding: 0.2 }), 40);
    return () => window.clearTimeout(timer);
  }, [attachNetworkHooks, fitView, syncAll]);

  useEffect(() => {
    if (paused) return;
    drainWireQueue();
    const stepMs = Math.round(50 * speed);
    const timer = window.setInterval(() => {
      if (pausedRef.current || document.hidden) return;
      const net = netRef.current;
      if (net.scheduler.pending > 0) {
        net.scheduler.advanceTo(net.scheduler.now + stepMs);
        setClock(net.scheduler.now);
        if (traceChangedRef.current) {
          setTraces([...net.traceLog]);
          traceChangedRef.current = false;
        }
        if (topologyChangedRef.current) {
          setNodes(projectNodes(net, posRef.current, connectFromRef.current, hopTraceRef.current?.deviceId,
            sendFromRef.current, dropDeviceRef.current, selectedDeviceRef.current));
          setEdges(projectEdges(net, selectedEdgeRef.current, activePulsesRef.current, hopTraceRef.current, showPortLabelsRef.current));
          topologyChangedRef.current = false;
        }
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [drainWireQueue, paused, speed]);

  const togglePause = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (!next) return;
    if (wireStepTimerRef.current !== null) {
      window.clearTimeout(wireStepTimerRef.current);
      wireStepTimerRef.current = null;
    }
    wirePlayingRef.current = false;
    activePulsesRef.current.clear();
    setWireToast(null);
    syncAll();
  };

  const canStep = paused && (netRef.current.scheduler.pending > 0 || wireQueueRef.current.length > 0);

  const stepNext = () => {
    if (!pausedRef.current) return;
    netRef.current.scheduler.stepNext();
    drainWireQueue(true);
    syncAll();
  };

  const getOrCreateCli = (dev: Device | null): CliSession | null => {
    if (!dev) return null;
    let s = sessionsRef.current.get(dev.id);
    if (!s) {
      s = createCliSession(dev);
      sessionsRef.current.set(dev.id, s);
    }
    return s;
  };

  const onNodesChange = useCallback((changes: NodeChange<WbNode>[]) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position && netRef.current.devices.has(change.id)) {
        posRef.current[change.id] = change.position;
      }
    }
    setNodes((nds) => applyNodeChanges(changes.filter((change) => change.type !== 'select'), nds));
  }, []);

  const addDevice = (kind: DeviceKind) => {
    const net = netRef.current;
    const d = createDevice(net, kind);
    const bounds = canvasRef.current?.getBoundingClientRect();
    const center = bounds ? screenToFlowPosition({
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
    }) : { x: 120, y: 120 };
    const current = Object.values(posRef.current);
    const position = { x: center.x - 55, y: center.y - 30 };
    const slots = [0, -88, 88, -176, 176];
    const open = slots.map((dy) => ({ ...position, y: position.y + dy }))
      .find(({ x, y }) => current.every((p) => Math.abs(p.x - x) >= 115 || Math.abs(p.y - y) >= 84));
    posRef.current[d.id] = open ?? { x: Math.max(...current.map((p) => p.x)) + 130, y: position.y };
    selectedDeviceRef.current = d.id;
    setSelectedId(d.id);
    closeDeviceModal();
    setBanner({ text: `Added ${d.name} (${kind})` });
    syncAll();
    recordHistorySnapshot();
    if (!open) window.requestAnimationFrame(() => void fitView({ padding: 0.2 }));
  };

  const openPortPickerFor = (aId: string, bId: string) => {
    const devA = netRef.current.devices.get(aId);
    const devB = netRef.current.devices.get(bId);
    if (!devA || !devB) return;
    const pair = selectDefaultPortPair(devA, devB);
    setPortPicker({ aId: devA.id, bId: devB.id, aPort: pair.aPort, bPort: pair.bPort, error: null });
  };

  const launchSimplePdu = (srcId: string, dstId: string) => {
    const net = netRef.current;
    const srcName = net.devices.get(srcId)?.name ?? srcId;
    const dstName = net.devices.get(dstId)?.name ?? dstId;

    if (activePduCancelRef.current) {
      activePduCancelRef.current();
      activePduCancelRef.current = null;
    }
    if (dropFlashTimerRef.current !== null) {
      window.clearTimeout(dropFlashTimerRef.current);
      dropFlashTimerRef.current = null;
    }
    dropDeviceRef.current = null;
    setDropDeviceId(null);
    setBanner({ text: pausedRef.current
      ? `ICMP probe queued from ${srcName} to ${dstName}. Resume or step to advance it.`
      : `Sending ICMP probe from ${srcName} to ${dstName}…` });

    probingRef.current = true;
    const handle = sendSimplePdu(net, srcId, dstId, (res) => {
      probingRef.current = false;
      activePduCancelRef.current = null;
      triggerHaptic(res.ok ? [20, 30, 20] : [45, 30, 45]);
      setBanner({ text: res.summary, ok: res.ok, error: !res.ok });
      if (!res.ok && res.dropDeviceId) {
        dropDeviceRef.current = res.dropDeviceId;
        setDropDeviceId(res.dropDeviceId);
        syncAll(null, selectedEdgeRef.current, hopTraceRef.current, null, res.dropDeviceId);
        dropFlashTimerRef.current = window.setTimeout(() => {
          dropFlashTimerRef.current = null;
          dropDeviceRef.current = null;
          setDropDeviceId(null);
          syncAll(null, selectedEdgeRef.current, hopTraceRef.current, sendFromRef.current, null);
        }, 3000);
      } else {
        syncAll(null, selectedEdgeRef.current, hopTraceRef.current, null, null);
      }
    });
    activePduCancelRef.current = probingRef.current ? handle.cancel : null;
  };

  const handleNodeClick = (_: unknown, node: WbNode) => {
    selectedEdgeRef.current = null;
    setSelectedEdgeId(null);
    if (sendMode) {
      if (!sendFrom) {
        sendFromRef.current = node.id;
        setSendFrom(node.id);
        selectedDeviceRef.current = node.id;
        setSelectedId(node.id);
        setBanner({ text: `Send from ${node.data.label}: tap destination device` });
        syncAll(null, null, hopTraceRef.current, node.id, dropDeviceRef.current);
        return;
      }
      if (sendFrom === node.id) {
        sendFromRef.current = null;
        setSendFrom(null);
        setBanner({ text: 'Send mode: tap source device, then destination' });
        syncAll(null, null, hopTraceRef.current, null, dropDeviceRef.current);
        return;
      }
      const src = sendFrom;
      setSendMode(false);
      sendFromRef.current = null;
      setSendFrom(null);
      selectedDeviceRef.current = node.id;
      setSelectedId(node.id);
      launchSimplePdu(src, node.id);
      return;
    }
    if (!connectMode) {
      selectedDeviceRef.current = node.id;
      setSelectedId(node.id);
      setNodes((current) => current.map((item) => item.selected === (item.id === node.id)
        ? item
        : { ...item, selected: item.id === node.id }));
      setEdges(projectEdges(netRef.current, null, activePulsesRef.current, hopTraceRef.current, showPortLabelsRef.current));
      return;
    }
    if (!connectFrom) {
      setConnectFrom(node.id);
      setBanner({ text: `Choose another device to connect to or disconnect from ${node.data.label}.` });
      syncAll(node.id, null);
      return;
    }
    if (connectFrom === node.id) {
      setConnectFrom(null);
      syncAll(null, null);
      return;
    }
    openPortPickerFor(connectFrom, node.id);
  };

  const disconnectLink = (linkId: string) => {
    const link = netRef.current.links.get(linkId);
    if (!link) return;
    netRef.current.disconnect(linkId);
    selectedEdgeRef.current = null;
    setSelectedEdgeId(null);
    syncAll();
    recordHistorySnapshot();
    setBanner({ text: `Disconnected ${link.a.device.name}:${link.a.name} and ${link.b.device.name}:${link.b.name}. Use Undo to reconnect.` });
  };

  const confirmPortAction = () => {
    if (!portPicker) return;
    const devA = netRef.current.devices.get(portPicker.aId);
    const devB = netRef.current.devices.get(portPicker.bId);
    if (!devA || !devB) return;
    const check = resolvePortPairAction(devA, devB, portPicker.aPort, portPicker.bPort);
    if (check.action === 'blocked') {
      setPortPicker((p) => (p ? { ...p, error: check.message } : null));
      return;
    }
    if (check.action === 'disconnect') {
      disconnectLink(check.link.id);
      setPortPicker((p) => (p ? { ...p, error: null } : null));
      return;
    }
    try {
      const link = netRef.current.connect(portPicker.aId, portPicker.bId, {
        aIface: portPicker.aPort,
        bIface: portPicker.bPort,
      });
      triggerHaptic(15);
      setBanner({
        text: `Linked ${link.a.device.name}:${link.a.name} ↔ ${link.b.device.name}:${link.b.name}`,
      });
      syncAll();
      recordHistorySnapshot();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPortPicker((p) => (p ? { ...p, error: msg } : null));
      setBanner({ text: msg, error: true });
    }
  };

  const saveKey = useMemo(
    () => JSON.stringify([
      projectName,
      lab?.base === 'CUSTOM' ? lab : lab?.id,
      historyRef.current.stack[historyRef.current.index],
    ]),
    [historyMeta, lab, projectName],
  );
  const [savedKey, setSavedKey] = useState(saveKey);
  const [hasStored, setHasStored] = useState(Boolean(initial.isStored));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const failedSaveKeyRef = useRef<string | null>(null);
  const activeSaveKeyRef = useRef(saveKey);
  activeSaveKeyRef.current = saveKey;
  const dirty = saveKey !== savedKey;
  const canSave = dirty || !hasStored;

  const saveProject = useCallback(async (showNotice: boolean) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    const title = projectName.trim() || initial.name;
    try {
      const save = serializeNetwork(netRef.current, posRef.current);
      const effectiveMode: AppMode = lab ? lab.mode : 'sandbox';
      const exercise = lab && lab.base === 'CUSTOM' ? lab : undefined;
      await onSaveProject(projectId, title, effectiveMode, lab?.id, save, exercise);
      setSavedKey(saveKey);
      setHasStored(true);
      failedSaveKeyRef.current = null;
      if (showNotice) setBanner({ text: `Saved "${title}" offline` });
      return true;
    } catch (err) {
      failedSaveKeyRef.current = saveKey;
      const detail = err instanceof Error ? err.message : String(err);
      setBanner({ text: `Could not save the project. Your edits are still open. ${detail}`, error: true });
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [initial.name, lab, onSaveProject, projectId, projectName, saveKey]);

  useEffect(() => {
    if (!dirty || saving || failedSaveKeyRef.current === saveKey) return;
    const timer = window.setTimeout(() => void saveProject(false), 1200);
    const saveInBackground = () => {
      if (document.visibilityState === 'hidden') void saveProject(false);
    };
    document.addEventListener('visibilitychange', saveInBackground);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', saveInBackground);
    };
  }, [dirty, saving, saveKey, saveProject]);

  const goHome = async () => {
    if (savingRef.current) return;
    if (dirty && !(await saveProject(false))) {
      if (!window.confirm('The project could not be saved. Leave the workspace and discard unsaved edits?')) return;
    }
    if (activeSaveKeyRef.current === saveKey) onBackHome();
  };

  const handleCheckLab = async () => {
    if (!lab) return;
    const report = gradeLab(netRef.current, lab);
    checkedFingerprintRef.current = networkConfigFingerprint(netRef.current);
    setReportStale(false);
    setLabReport(report);
    if (report.allPassed) {
      triggerHaptic([25, 40, 25, 40, 40]);
      try {
        await onLabPassed(lab, report.passedCount, report.totalCount);
        setBanner({ text: `${lab.id} passed (${report.passedCount}/${report.totalCount})` });
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setBanner({ text: `The lab passed, but its progress could not be saved. Check again to retry. ${detail}`, error: true });
      }
    } else {
      setBanner({
        text: `${lab.id}: ${report.passedCount}/${report.totalCount} checks passing`,
        error: true,
      });
    }
  };

  const handleResetLab = () => {
    if (!lab) return;
    clearWirePlayback();
    hopTraceRef.current = null;
    setSelectedTrace(null);
    const rebuilt = lab.customSave
      ? { lab, ...restoreNetwork(lab.customSave) }
      : buildLabNetwork(lab.id);
    netRef.current = rebuilt.network;
    posRef.current = rebuilt.positions;
    sessionsRef.current.clear();
    setCliTranscripts({});
    setLab(rebuilt.lab);
    checkedFingerprintRef.current = null;
    setReportStale(false);
    setLabReport(null);
    setSendMode(false);
    setSendFrom(null);
    sendFromRef.current = null;
    dropDeviceRef.current = null;
    attachNetworkHooks(rebuilt.network);
    const first = [...rebuilt.network.devices.values()][0];
    selectedDeviceRef.current = first?.id ?? null;
    setSelectedId(first?.id ?? null);
    setSelectedEdgeId(null);
    closePortPicker();
    resetHistory(rebuilt.network, rebuilt.positions);
    syncAll(null, null, null, null, null);
    setBanner({ text: `${lab.id} reset to initial state` });
    setTimeout(() => fitView({ padding: 0.2 }), 40);
  };

  const selectedDevice = selectedId ? netRef.current.devices.get(selectedId) ?? null : null;
  const activeCli = getOrCreateCli(selectedDevice);

  const toggleConnect = () => {
    const next = !connectMode;
    setConnectMode(next);
    setConnectFrom(null);
    setSendMode(false);
    setSendFrom(null);
    sendFromRef.current = null;
    setBanner({
      text: next ? 'Choose two devices, then select their ports to connect or disconnect them.' : 'Connection selection cancelled.',
    });
    syncAll(null, null, hopTraceRef.current, null, dropDeviceRef.current);
  };

  const toggleSend = () => {
    const next = !sendMode;
    setSendMode(next);
    setSendFrom(null);
    sendFromRef.current = null;
    setConnectMode(false);
    setConnectFrom(null);
    setPortPicker(null);
    setBanner({
      text: next ? 'Test reachability with an ICMP probe. Choose the sending device, then the destination.' : 'Probe cancelled',
    });
    syncAll(null, null, hopTraceRef.current, null, dropDeviceRef.current);
  };

  return (
    <div ref={workspaceShellRef} className="app-shell">
      {/* Portrait: two compact bars */}
      <div className="ws-bars-portrait">
        <header className="ws-header">
          <button onClick={goHome} disabled={saving}>← Home</button>
          <span className="ws-title" title={projectName}>
            {projectName}
          </span>
          <button className="primary" onClick={() => void saveProject(true)} disabled={saving || !canSave}>
            {saving ? 'Saving…' : canSave ? 'Save' : 'Saved'}
          </button>
          <button onClick={() => setMoreOpen(true)}>More</button>
        </header>
        <div className="ws-tools">
          <button
            className={deviceMenuOpen ? 'active' : ''}
            onClick={(e) => {
              addDeviceReturnRef.current = e.currentTarget;
              setDeviceMenuOpen(true);
            }}
          >
            + Add device
          </button>
          <button className={connectMode ? 'active' : ''} onClick={toggleConnect}>
            {connectMode ? 'Cancel link' : 'Connect'}
          </button>
          <button className={sendMode ? 'active' : ''} onClick={toggleSend}>
            {sendMode ? 'Cancel ping' : 'Ping'}
          </button>
          <button
            onClick={() => applyHistoryStep(-1)}
            disabled={!historyMeta.canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
          >
            ↶ Undo
          </button>
          <button
            onClick={() => applyHistoryStep(1)}
            disabled={!historyMeta.canRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
          >
            ↷ Redo
          </button>
          <button onClick={() => setDevicesModalOpen(true)}>
            Devices ({netRef.current.devices.size})
          </button>
          <button onClick={() => fitView({ padding: 0.2 })} disabled={!nodes.length} aria-label="Fit topology to screen">Fit</button>
          {selectedEdgeId && (
            <button
              className="danger"
              onClick={() => disconnectLink(selectedEdgeId)}
            >
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Landscape: single merged 44px bar for maximum canvas height */}
      <div className="ws-bar-landscape">
        <button onClick={goHome} disabled={saving} aria-label="Back to Home">
          ←
        </button>
        <span className="ws-title" title={projectName}>
          {projectName}
        </span>
        <button
          className={deviceMenuOpen ? 'active' : ''}
          onClick={(e) => {
            addDeviceReturnRef.current = e.currentTarget;
            setDeviceMenuOpen(true);
          }}
        >
          + Add device
        </button>
        <button className={connectMode ? 'active' : ''} onClick={toggleConnect}>
          {connectMode ? 'Cancel' : 'Connect'}
        </button>
        <button className={sendMode ? 'active' : ''} onClick={toggleSend}>
          {sendMode ? 'Cancel ping' : 'Ping'}
        </button>
        <button
          onClick={() => applyHistoryStep(-1)}
          disabled={!historyMeta.canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
        >
          ↶
        </button>
        <button
          onClick={() => applyHistoryStep(1)}
          disabled={!historyMeta.canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
        >
          ↷
        </button>
        <button onClick={() => fitView({ padding: 0.2 })} disabled={!nodes.length} aria-label="Fit topology to screen">Fit</button>
        {selectedEdgeId && (
          <button
            className="danger"
            onClick={() => disconnectLink(selectedEdgeId)}
          >
            Disconnect
          </button>
        )}
        <button className="primary" onClick={() => void saveProject(true)} disabled={saving || !canSave}>
          {saving ? 'Saving…' : canSave ? 'Save' : 'Saved'}
        </button>
        <button onClick={() => setMoreOpen(true)}>More</button>
        <button
          className={!panelCollapsed ? 'active' : ''}
          onClick={() => setPanelCollapsed((c) => !c)}
        >
          {panelCollapsed ? 'Show panel' : 'Hide panel'}
        </button>
      </div>

      {deviceMenuOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add device"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDeviceModal();
          }}
        >
          <div className="modal-box device-picker-modal">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>Add device</strong>
              <button type="button" onClick={closeDeviceModal} aria-label="Close Add device modal">
                Close
              </button>
            </div>
            <div className="device-picker-grid">
              {ADD_DEVICE_CHOICES.map((choice) => (
                <button
                  key={choice.kind}
                  type="button"
                  className="device-picker-option"
                  onClick={() => addDevice(choice.kind)}
                >
                  <DeviceGlyph kind={choice.kind} size={28} />
                  <div className="device-picker-copy">
                    <strong>{choice.label}</strong>
                    <span className="muted">{choice.description}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`status-banner${banner.error ? ' error' : banner.ok ? ' ok' : ''}`}
          role="status"
        >
          <span>{banner.text}</span>
          <button
            style={{ minHeight: 28, minWidth: 28, padding: '0 8px', fontSize: 12 }}
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}

      <div className="ws-main">
        <div className="canvas-pane" ref={canvasRef}>
          {!nodes.length && <p className="canvas-empty">Add two devices, then choose Connect to link their ports.</p>}
          {wireToast && <div className="packet-toast">{wireToast}</div>}
          {selectedEdgeId && netRef.current.links.has(selectedEdgeId) && (
            <div className="selected-link-status" role="status">
              {linkStatus(netRef.current.links.get(selectedEdgeId)!)}
            </div>
          )}
          <div className="canvas-controls" role="toolbar" aria-label="Simulation controls">
            <button
              className={paused ? 'primary' : ''}
              onClick={togglePause}
            >
              {paused ? '▶ Resume' : '⏸ Pause'}
            </button>
            <button
              onClick={stepNext}
              disabled={!canStep}
            >
              Step
            </button>
            <button
              onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
              aria-label="Toggle simulation speed"
            >
              {speed}×
            </button>
            <button
              className={showPortLabels ? 'active' : ''}
              onClick={() => {
                const next = !showPortLabels;
                showPortLabelsRef.current = next;
                setShowPortLabels(next);
                syncAll(
                  connectFrom,
                  selectedEdgeId,
                  hopTraceRef.current,
                  sendFromRef.current,
                  dropDeviceRef.current,
                  next,
                );
              }}
              aria-label="Toggle interface port labels"
            >
              Ports
            </button>
          </div>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onNodeDragStop={(_, node) => {
              posRef.current[node.id] = node.position;
              recordHistorySnapshot();
            }}
            onNodeClick={handleNodeClick}
            onEdgeClick={(_, edge) => {
              selectedEdgeRef.current = edge.id;
              setSelectedEdgeId(edge.id);
              syncAll(connectFrom, edge.id);
            }}
            onPaneClick={() => {
              selectedEdgeRef.current = null;
              setSelectedEdgeId(null);
              if (!connectMode && !sendMode) {
                selectedDeviceRef.current = null;
                setSelectedId(null);
              }
              syncAll();
            }}
            zoomOnPinch
            panOnDrag
            nodesConnectable={false}
            nodesDraggable={!connectMode && !sendMode}
            nodeDragThreshold={6}
            deleteKeyCode={null}
            minZoom={0.25}
            maxZoom={2.5}
            fitView
            fitViewOptions={{ padding: 0.28 }}
          >
            <Background gap={18} size={1} color="#cbd5e1" />
          </ReactFlow>
        </div>

        <aside
          className={`sheet-pane${panelCollapsed ? ' collapsed' : ''}${
            termFullscreen ? ' fullscreen' : ''
          }`}
          aria-label="Workspace panel"
        >
          <div className="sheet-tabs">
            {lab && (
              <button className={tab === 'lab' ? 'active' : ''} onClick={() => setTab('lab')}>
                Lab
              </button>
            )}
            <button className={tab === 'config' ? 'active' : ''} onClick={() => setTab('config')}>
              Configure
            </button>
            <button className={tab === 'cli' ? 'active' : ''} onClick={() => setTab('cli')}>
              Terminal {selectedDevice ? `(${selectedDevice.name})` : ''}
            </button>
            <button className={tab === 'packets' ? 'active' : ''} onClick={() => setTab('packets')}>
              Packets ({traces.length})
            </button>
            {termFullscreen && (
              <button
                type="button"
                className="sheet-exit-full"
                onClick={() => setTermFullscreen(false)}
                aria-label="Exit fullscreen"
              >
                Exit full
              </button>
            )}
          </div>

          <div className="sheet-body">
            {lab && (
              <div hidden={tab !== 'lab'} className="lab-panel">
                <LabOverlay
                  key={lab.id}
                  lab={lab}
                  report={labReport}
                  stale={reportStale}
                  onCheck={handleCheckLab}
                  onReset={handleResetLab}
                />
              </div>
            )}

            {tab === 'config' && (
              <InspectorPanel
                device={selectedDevice}
                onRenameDevice={(id, next) => {
                  const clean = next.trim();
                  if (!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(clean)) {
                    return 'Name must be 1–32 chars (letters, digits, "-", "_"), starting with a letter.';
                  }
                  const dev = netRef.current.devices.get(id);
                  if (dev) dev.name = clean;
                  syncAll();
                  recordHistorySnapshot();
                  return null;
                }}
                onDeleteDevice={(id) => {
                  netRef.current.removeDevice(id);
                  delete posRef.current[id];
                  sessionsRef.current.delete(id);
                  selectedDeviceRef.current = null;
                  selectedEdgeRef.current = null;
                  setSelectedId(null);
                  setSelectedEdgeId(null);
                  if (connectFrom === id) closePortPicker();
                  if (sendFrom === id) {
                    setSendMode(false);
                    sendFromRef.current = null;
                    setSendFrom(null);
                  }
                  syncAll();
                  recordHistorySnapshot();
                }}
                onDisconnectLink={disconnectLink}
                onStateChanged={() => {
                  syncAll();
                  recordHistorySnapshot();
                }}
              />
            )}

            {tab === 'cli' && (
              <TerminalPanel
                device={selectedDevice}
                session={activeCli}
                transcript={selectedDevice ? cliTranscripts[selectedDevice.id] ?? '' : ''}
                history={selectedDevice ? cliHistories[selectedDevice.id] ?? [] : []}
                fullscreen={termFullscreen}
                onToggleFullscreen={() => setTermFullscreen((f) => !f)}
                onAppendOutput={(devId, text) =>
                  setCliTranscripts((p) => ({
                    ...p,
                    [devId]: `${p[devId] ?? ''}${text}`.slice(-16000),
                  }))
                }
                onClearOutput={(devId) =>
                  setCliTranscripts((p) => ({ ...p, [devId]: '' }))
                }
                onPushHistory={(devId, line) =>
                  setCliHistories((p) => ({
                    ...p,
                    [devId]: [...(p[devId] ?? []).slice(-49), line],
                  }))
                }
                onStateChanged={() => {
                  syncAll();
                  recordHistorySnapshot();
                }}
              />
            )}

            {tab === 'packets' && (
              <PacketPanel
                traces={traces}
                clock={clock}
                paused={paused}
                speed={speed}
                selectedTraceId={selectedTrace?.id ?? null}
                onSelectTrace={(ev) => {
                  hopTraceRef.current = ev;
                  setSelectedTrace(ev);
                  syncAll(connectFrom, selectedEdgeId, ev);
                }}
                onTogglePause={togglePause}
                onStepNext={stepNext}
                canStep={canStep}
                onChangeSpeed={(s) => setSpeed(s)}
                onResetDynamic={() => {
                  clearWirePlayback();
                  netRef.current.resetDynamicState();
                  hopTraceRef.current = null;
                  setSelectedTrace(null);
                  syncAll(null, selectedEdgeRef.current, null, sendFromRef.current, null);
                  setBanner({ text: 'Cleared ARP caches, MAC tables, and trace log' });
                }}
                onClearTrace={() => {
                  clearWirePlayback();
                  netRef.current.clearTrace();
                  hopTraceRef.current = null;
                  setSelectedTrace(null);
                  syncAll(null, selectedEdgeRef.current, null, sendFromRef.current, null);
                }}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Explicit Port Picker Modal for Tap-to-Connect */}
      {portPicker && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Manage connection">
          <div className="modal-box">
            <strong>Manage connection</strong>
            {(() => {
              const devA = netRef.current.devices.get(portPicker.aId);
              const devB = netRef.current.devices.get(portPicker.bId);
              if (!devA || !devB) return null;
              const check = resolvePortPairAction(devA, devB, portPicker.aPort, portPicker.bPort);
              const message = portPicker.error ?? (check.action === 'blocked'
                ? check.message
                : check.action === 'disconnect'
                  ? linkStatus(check.link)
                  : 'These ports are available.');
              return (
                <>
                  <label>
                    <div className="muted" style={{ marginBottom: 4 }}>
                      {devA.name} port
                    </div>
                    <select
                      className="port-picker-select"
                      autoFocus
                      aria-describedby="port-picker-status"
                      value={portPicker.aPort}
                      onChange={(e) =>
                        setPortPicker((p) => (p ? { ...p, aPort: e.target.value, error: null } : null))
                      }
                    >
                      {devA.interfaces
                        .filter((i) => !i.parent)
                        .map((i) => (
                          <option key={i.name} value={i.name}>
                            {describePort(i)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    <div className="muted" style={{ marginBottom: 4 }}>
                      {devB.name} port
                    </div>
                    <select
                      className="port-picker-select"
                      aria-describedby="port-picker-status"
                      value={portPicker.bPort}
                      onChange={(e) =>
                        setPortPicker((p) => (p ? { ...p, bPort: e.target.value, error: null } : null))
                      }
                    >
                      {devB.interfaces
                        .filter((i) => !i.parent)
                        .map((i) => (
                          <option key={i.name} value={i.name}>
                            {describePort(i)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div id="port-picker-status" className="port-picker-status" role="status">
                    {message}
                  </div>
                  {check.occupied.map((link) => (
                    <div key={link.id} className="port-picker-link">
                      <div>
                        <strong>{link.a.device.name}:{link.a.name} ↔ {link.b.device.name}:{link.b.name}</strong>
                        <div className="muted">{linkStatus(link)}</div>
                      </div>
                      <button onClick={() => disconnectLink(link.id)}>Disconnect link</button>
                    </div>
                  ))}
                  <div className="row">
                    <button
                      className={check.action === 'disconnect' ? 'danger' : 'primary'}
                      disabled={check.action === 'blocked'}
                      onClick={confirmPortAction}
                    >
                      {check.action === 'disconnect' ? 'Disconnect' : 'Connect'}
                    </button>
                    <button onClick={closePortPicker}>Done</button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* More Menu Modal */}
      {moreOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Workspace actions">
          <div className="modal-box">
            <strong>Project &amp; tools</strong>
            <div className="row">
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                aria-label="Project title"
              />
            </div>
            <button
              onClick={() => {
                setMoreOpen(false);
                setDevicesModalOpen(true);
              }}
            >
              Accessible devices list ({netRef.current.devices.size})
            </button>
            <button
              onClick={() => {
                setMoreOpen(false);
                setBuilderOpen(true);
              }}
            >
              Build Teacher Lab
            </button>
            <button
              onClick={() => {
                setMoreOpen(false);
                setImportError(null);
                setJsonModal({
                  open: true,
                  text: exportProjectJson(serializeNetwork(netRef.current, posRef.current)),
                });
              }}
            >
              Export / Import JSON
            </button>
            <button onClick={() => setMoreOpen(false)}>Close</button>
          </div>
        </div>
      )}

      {/* Accessible Non-Drag Device List */}
      {devicesModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Devices list">
          <div className="modal-box">
            <strong>Devices on canvas ({netRef.current.devices.size})</strong>
            {[...netRef.current.devices.values()].map((d) => {
              const activeLinks = d.interfaces.filter((iface) => !iface.parent && iface.operationalUp).length;
              const freePorts = d.interfaces.filter((iface) => !iface.parent && !iface.link).length;
              const primaryLabel = formatDevicePrimaryLabel(d);
              const connectLabel =
                connectMode && connectFrom && connectFrom !== d.id ? 'Choose ports' : 'Choose for connection';
              return (
                <div key={d.id} className="saved-row">
                  <div className="saved-info">
                    <div className="row" style={{ gap: 6 }}>
                      <strong>{d.name}</strong>
                      <span className="muted">({d.kind})</span>
                      <span className={`pill ${activeLinks ? 'ok' : ''}`}>
                        {activeLinks} active · {freePorts} available
                      </span>
                    </div>
                    {primaryLabel && <div className="muted mono">{primaryLabel}</div>}
                  </div>
                  <div className="row">
                    <button
                      onClick={() => {
                        setDevicesModalOpen(false);
                        if (sendMode && sendFrom && sendFrom !== d.id) {
                          const src = sendFrom;
                          setSendMode(false);
                          sendFromRef.current = null;
                          setSendFrom(null);
                          setSelectedId(d.id);
                          launchSimplePdu(src, d.id);
                        } else {
                          setConnectMode(false);
                          setConnectFrom(null);
                          setSendMode(true);
                          sendFromRef.current = d.id;
                          setSendFrom(d.id);
                          setSelectedId(d.id);
                          syncAll(null, null, hopTraceRef.current, d.id, dropDeviceRef.current);
                          setBanner({ text: `Send from ${d.name}: pick destination device` });
                        }
                      }}
                    >
                      {sendMode && sendFrom && sendFrom !== d.id ? 'Send to' : '✉ Send'}
                    </button>
                    <button
                      onClick={() => {
                        setDevicesModalOpen(false);
                        if (connectMode && connectFrom && connectFrom !== d.id) {
                          openPortPickerFor(connectFrom, d.id);
                        } else {
                          setSendMode(false);
                          setSendFrom(null);
                          sendFromRef.current = null;
                          setConnectMode(true);
                          setConnectFrom(d.id);
                          syncAll(d.id, null);
                          setBanner({ text: `Select second device to connect with ${d.name}` });
                        }
                      }}
                    >
                      {connectLabel}
                    </button>
                    <button
                      onClick={() => {
                        selectedDeviceRef.current = d.id;
                        setSelectedId(d.id);
                        setTab('config');
                        setDevicesModalOpen(false);
                        syncAll();
                      }}
                    >
                      Configure
                    </button>
                    <button
                      onClick={() => {
                        selectedDeviceRef.current = d.id;
                        setSelectedId(d.id);
                        setTab('cli');
                        setDevicesModalOpen(false);
                        syncAll();
                      }}
                    >
                      Terminal
                    </button>
                  </div>
                </div>
              );
            })}
            <button onClick={() => setDevicesModalOpen(false)}>Close</button>
          </div>
        </div>
      )}

      {/* JSON Export / Import Modal */}
      {jsonModal.open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="JSON export and import">
          <div className="modal-box">
            <strong>Project / Teacher Lab JSON Export &amp; Import</strong>
            <div className="muted">
              Note: exported JSON may include Wi-Fi passphrases or hostnames configured in this lab.
            </div>
            <input
              ref={wsFileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              aria-label="Load workspace JSON file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const text = await readJsonFile(file);
                  setJsonModal({ open: true, text });
                } catch (err) {
                  setBanner({
                    text: err instanceof Error ? err.message : 'Failed to read JSON file',
                    error: true,
                  });
                }
              }}
            />
            <textarea
              value={jsonModal.text}
              onChange={(e) => {
                setImportError(null);
                setJsonModal({ open: true, text: e.target.value });
              }}
              spellCheck={false}
              aria-label="Workspace project or lab JSON"
            />
            {importError && <div className="status-banner error" role="alert">{importError}</div>}
            <div className="row">
              <button onClick={() => wsFileInputRef.current?.click()}>Load .json file</button>
              <button
                onClick={async () => {
                  try {
                    const slug = projectName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 24) || 'konek-project';
                    const res = await downloadOrShareJson(`${slug}.json`, jsonModal.text);
                    setBanner({ text: res === 'shared' ? 'Shared JSON file' : 'Downloaded .json file' });
                  } catch {
                    // ignore cancel
                  }
                }}
              >
                Save / Share .json
              </button>
              <button
                onClick={async () => {
                  const ok = await copyJsonToClipboard(jsonModal.text);
                  setBanner({
                    text: ok ? 'Copied JSON to clipboard' : 'Clipboard unavailable — use Save / Share .json',
                    error: !ok,
                  });
                }}
              >
                Copy JSON
              </button>
              <button
                onClick={() => {
                  const save = serializeNetwork(netRef.current, posRef.current);
                  const customLab = buildStarterCustomLab(
                    projectName,
                    lab?.mode ?? 'learning',
                    save,
                    netRef.current,
                  );
                  setJsonModal({ open: true, text: exportCustomLabJson(customLab) });
                }}
              >
                Export as Teacher Lab
              </button>
              <button
                className="primary"
                onClick={() => {
                  try {
                    const imported = parseImportedJsonText(jsonModal.text);
                    if ((netRef.current.devices.size > 0 || lab) &&
                        !window.confirm('Replace the current project with this import?')) return;
                    clearWirePlayback();
                    hopTraceRef.current = null;
                    setSelectedTrace(null);
                    setSelectedEdgeId(null);
                    closePortPicker();
                    if (imported.kind === 'custom-lab') {
                      netRef.current = imported.network;
                      posRef.current = imported.positions;
                      sessionsRef.current.clear();
                      setCliTranscripts({});
                      setLab(imported.lab);
                      checkedFingerprintRef.current = null;
                      setReportStale(false);
                      setLabReport(null);
                      setSendMode(false);
                      setSendFrom(null);
                      sendFromRef.current = null;
                      setProjectName(imported.lab.title);
                      setTab('lab');
                      attachNetworkHooks(imported.network);
                      const first = [...imported.network.devices.values()][0];
                      selectedDeviceRef.current = first?.id ?? null;
                      setSelectedId(first?.id ?? null);
                      resetHistory(imported.network, imported.positions);
                      syncAll(null, null, null, null, null);
                      setJsonModal({ open: false, text: '' });
                      setBanner({ text: `Imported Teacher Lab "${imported.lab.title}"` });
                      setTimeout(() => fitView({ padding: 0.2 }), 40);
                      return;
                    }
                    netRef.current = imported.network;
                    posRef.current = imported.positions;
                    sessionsRef.current.clear();
                    setCliTranscripts({});
                    setLab(null);
                    checkedFingerprintRef.current = null;
                    setReportStale(false);
                    setLabReport(null);
                    setSendMode(false);
                    setSendFrom(null);
                    sendFromRef.current = null;
                    attachNetworkHooks(imported.network);
                    const first = [...imported.network.devices.values()][0];
                    selectedDeviceRef.current = first?.id ?? null;
                    setSelectedId(first?.id ?? null);
                    resetHistory(imported.network, imported.positions);
                    syncAll(null, null, null, null, null);
                    setJsonModal({ open: false, text: '' });
                    setBanner({ text: 'Imported valid KONEK JSON project' });
                    setTimeout(() => fitView({ padding: 0.2 }), 40);
                  } catch (err) {
                    setImportError(`Could not import this file. ${err instanceof Error ? err.message : String(err)}`);
                  }
                }}
              >
                Import JSON
              </button>
              <button onClick={() => setJsonModal({ open: false, text: '' })}>Close</button>
            </div>
          </div>
        </div>
      )}

      {builderOpen && (
        <LabBuilderModal
          network={netRef.current}
          positions={posRef.current}
          defaultTitle={projectName}
          onSaveCustomLab={onSaveCustomLab}
          onNotify={(text, error) => setBanner({ text, error })}
          onClose={() => setBuilderOpen(false)}
        />
      )}
    </div>
  );
}

export function WorkspaceView(props: WorkspaceViewProps) {
  return (
    <ReactFlowProvider>
      <WorkspaceInner key={props.initial.projectId} {...props} />
    </ReactFlowProvider>
  );
}
