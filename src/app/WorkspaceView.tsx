import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  type Edge,
  type NodeChange,
} from '@xyflow/react';
import {
  ApDevice,
  Network,
  SwitchDevice,
  createDevice,
  ipv6CidrToString,
  serializeNetwork,
  type Device,
  type DeviceKind,
  type SaveFile,
  type TraceEvent,
  type WireTransfer,
} from '../engine';
import { createCliSession, type CliSession } from '../commands';
import { buildLabNetwork, gradeLab, type AppMode, type LabDefinition, type LabGradeReport } from '../labs';
import { exportProjectJson, importProjectJson } from '../storage';
import { WbDeviceNode, type WbNode } from './DeviceNode';
import { InspectorPanel } from './InspectorPanel';
import { TerminalPanel } from './TerminalPanel';
import { PacketPanel } from './PacketPanel';
import { LabOverlay } from './LabOverlay';

const nodeTypes = { wb: WbDeviceNode };

export interface WorkspaceSession {
  projectId: string;
  name: string;
  mode: AppMode;
  lab: LabDefinition | null;
  network: Network;
  positions: Record<string, { x: number; y: number }>;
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
  ) => Promise<void>;
  onLabPassed: (labId: string, passed: number, total: number) => Promise<void>;
}

function projectNodes(
  net: Network,
  posMap: Record<string, { x: number; y: number }>,
  connectFrom: string | null,
): WbNode[] {
  return [...net.devices.values()].map((d) => {
    const firstIp = d.interfaces.find((i) => i.ip);
    const firstIp6 = d.interfaces.find((i) => i.ipv6);
    const allUp =
      d instanceof ApDevice
        ? d.wifiEnabled && d.interfaces.every((i) => i.up)
        : d.interfaces.every((i) => i.up);
    const ipLabel =
      d instanceof ApDevice
        ? `Wi-Fi: ${d.ssid}`
        : firstIp?.ip
          ? `${(firstIp.ip.addr >>> 24) & 255}.${(firstIp.ip.addr >>> 16) & 255}.${(firstIp.ip.addr >>> 8) & 255}.${firstIp.ip.addr & 255}/${firstIp.ip.prefix}`
          : firstIp6?.ipv6
            ? ipv6CidrToString(firstIp6.ipv6.addr, firstIp6.ipv6.prefix)
            : '';
    return {
      id: d.id,
      type: 'wb',
      position: posMap[d.id] ?? { x: 80, y: 80 },
      data: {
        kind: d.kind,
        label: d.name,
        ipLabel,
        allUp,
        connectSrc: d.id === connectFrom,
      },
    };
  });
}

function projectEdges(net: Network, selectedEdgeId: string | null): Edge[] {
  return [...net.links.values()].map((l) => {
    const up = l.a.up && l.b.up;
    const isSel = l.id === selectedEdgeId;

    if (l.medium === 'wifi') {
      const assoc = l.associationStatus;
      const ap =
        l.a.device instanceof ApDevice
          ? l.a.device
          : l.b.device instanceof ApDevice
            ? l.b.device
            : null;
      const ok = up && assoc.ok;
      const baseLabel = ok ? `Wi-Fi · ${ap?.ssid ?? '802.11'}` : `Wi-Fi · ${!up ? 'Off' : assoc.reason}`;
      return {
        id: l.id,
        type: 'straight',
        source: l.a.device.id,
        target: l.b.device.id,
        label: isSel ? `${baseLabel} (${l.a.name} ↔ ${l.b.name})` : baseLabel,
        style: {
          stroke: isSel ? '#2563eb' : ok ? '#0284c7' : '#b91c1c',
          strokeWidth: isSel ? 3 : 2.5,
          strokeDasharray: '2 5',
          strokeLinecap: 'round',
        },
      };
    }

    const blocked =
      up &&
      ((l.a.device instanceof SwitchDevice &&
        l.a.device.stpEnabled &&
        l.a.device.getStpPort(l.a.name).state === 'blocking') ||
        (l.b.device instanceof SwitchDevice &&
          l.b.device.stpEnabled &&
          l.b.device.getStpPort(l.b.name).state === 'blocking'));
    return {
      id: l.id,
      type: 'straight',
      source: l.a.device.id,
      target: l.b.device.id,
      label: blocked
        ? isSel
          ? `BLK · ${l.a.name} ↔ ${l.b.name}`
          : 'BLK'
        : isSel
          ? `${l.a.name} ↔ ${l.b.name}`
          : undefined,
      style: {
        stroke: isSel ? '#2563eb' : !up ? '#b91c1c' : blocked ? '#d97706' : '#0f766e',
        strokeWidth: isSel ? 3 : 2,
        strokeDasharray: !up ? '5 4' : blocked ? '6 4' : undefined,
      },
    };
  });
}

function WorkspaceInner({
  initial,
  onBackHome,
  onSaveProject,
  onLabPassed,
}: WorkspaceViewProps) {
  const netRef = useRef<Network>(initial.network);
  const posRef = useRef<Record<string, { x: number; y: number }>>(initial.positions);
  const sessionsRef = useRef<Map<string, CliSession>>(new Map());

  const [projectId] = useState(initial.projectId);
  const [projectName, setProjectName] = useState(initial.name);
  const [lab, setLab] = useState<LabDefinition | null>(initial.lab);
  const [nodes, setNodes] = useState<WbNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [portPicker, setPortPicker] = useState<{
    aId: string;
    bId: string;
    aPort: string;
    bPort: string;
  } | null>(null);

  const [tab, setTab] = useState<'config' | 'cli' | 'packets' | 'lab'>(
    initial.lab ? 'lab' : 'config',
  );
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [termFullscreen, setTermFullscreen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [devicesModalOpen, setDevicesModalOpen] = useState(false);
  const [jsonModal, setJsonModal] = useState<{ open: boolean; text: string }>({
    open: false,
    text: '',
  });

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState(0);
  const [traces, setTraces] = useState<TraceEvent[]>([]);
  const [wireToast, setWireToast] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; error?: boolean } | null>(null);
  const [labReport, setLabReport] = useState<LabGradeReport | null>(null);

  const [cliTranscripts, setCliTranscripts] = useState<Record<string, string>>({});
  const [cliHistories, setCliHistories] = useState<Record<string, string[]>>({});
  const [, setPulse] = useState(0);

  const { fitView } = useReactFlow();

  const attachNetworkHooks = useCallback((net: Network) => {
    net.onTrace = () => {
      setTraces([...net.traceLog]);
    };
    net.onWireTransfer = (t: WireTransfer) => {
      const from = net.devices.get(t.fromDeviceId)?.name ?? t.fromDeviceId;
      const to = net.devices.get(t.toDeviceId)?.name ?? t.toDeviceId;
      setWireToast(`${t.kind.toUpperCase()} ${from} → ${to}`);
    };
  }, []);

  const syncAll = useCallback(
    (cf: string | null = connectFrom, selEdge: string | null = selectedEdgeId) => {
      const net = netRef.current;
      setNodes(projectNodes(net, posRef.current, cf));
      setEdges(projectEdges(net, selEdge));
      setClock(net.now);
      setTraces([...net.traceLog]);
      setPulse((n) => n + 1);
    },
    [connectFrom, selectedEdgeId],
  );

  useEffect(() => {
    attachNetworkHooks(netRef.current);
    const first = [...netRef.current.devices.values()][0];
    setSelectedId(first?.id ?? null);
    syncAll(null, null);
    setTimeout(() => fitView({ padding: 0.2 }), 40);
  }, [attachNetworkHooks, fitView, syncAll]);

  useEffect(() => {
    if (paused) return;
    const stepMs = Math.round(50 * speed);
    const timer = window.setInterval(() => {
      const net = netRef.current;
      if (net.scheduler.pending > 0) {
        net.scheduler.advanceTo(net.scheduler.now + stepMs);
        setClock(net.scheduler.now);
        setTraces([...net.traceLog]);
        setPulse((n) => n + 1);
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [paused, speed]);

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
    setNodes((nds) => {
      const updated = applyNodeChanges(changes, nds);
      for (const n of updated) posRef.current[n.id] = n.position;
      return updated;
    });
  }, []);

  const addDevice = (kind: DeviceKind) => {
    const net = netRef.current;
    const d = createDevice(net, kind);
    const count = net.devices.size;
    posRef.current[d.id] = { x: 40 + ((count * 40) % 220), y: 50 + ((count * 35) % 160) };
    setSelectedId(d.id);
    setDeviceMenuOpen(false);
    setBanner({ text: `Added ${d.name} (${kind})` });
    syncAll();
  };

  const handleNodeClick = (_: unknown, node: WbNode) => {
    setSelectedEdgeId(null);
    if (!connectMode) {
      setSelectedId(node.id);
      return;
    }
    if (!connectFrom) {
      setConnectFrom(node.id);
      setBanner({ text: `Select second device to connect with ${node.data.label}` });
      syncAll(node.id, null);
      return;
    }
    if (connectFrom === node.id) {
      setConnectFrom(null);
      syncAll(null, null);
      return;
    }
    const devA = netRef.current.devices.get(connectFrom);
    const devB = netRef.current.devices.get(node.id);
    if (!devA || !devB) return;
    const preferWifi =
      (devA instanceof ApDevice && devB.interfaces.some((i) => i.medium === 'wifi' && !i.link)) ||
      (devB instanceof ApDevice && devA.interfaces.some((i) => i.medium === 'wifi' && !i.link));
    const freeA =
      (preferWifi ? devA.freeInterface('wifi') : devA.freeInterface())?.name ??
      devA.interfaces[0]?.name ??
      '';
    const freeB =
      (preferWifi ? devB.freeInterface('wifi') : devB.freeInterface())?.name ??
      devB.interfaces[0]?.name ??
      '';
    setPortPicker({ aId: devA.id, bId: devB.id, aPort: freeA, bPort: freeB });
  };

  const confirmPortConnect = () => {
    if (!portPicker) return;
    try {
      const link = netRef.current.connect(portPicker.aId, portPicker.bId, {
        aIface: portPicker.aPort,
        bIface: portPicker.bPort,
      });
      setBanner({
        text: `Linked ${link.a.device.name}:${link.a.name} ↔ ${link.b.device.name}:${link.b.name}`,
      });
      setPortPicker(null);
      setConnectMode(false);
      setConnectFrom(null);
      syncAll(null, null);
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : String(err), error: true });
      setPortPicker(null);
      setConnectMode(false);
      setConnectFrom(null);
      syncAll(null, null);
    }
  };

  const handleSave = async () => {
    try {
      const save = serializeNetwork(netRef.current, posRef.current);
      await onSaveProject(projectId, projectName, initial.mode, lab?.id, save);
      setBanner({ text: `Saved "${projectName}" offline` });
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : String(err), error: true });
    }
  };

  const handleCheckLab = async () => {
    if (!lab) return;
    const report = gradeLab(netRef.current, lab);
    setLabReport(report);
    if (report.allPassed) {
      await onLabPassed(lab.id, report.passedCount, report.totalCount);
      setBanner({ text: `${lab.id} passed (${report.passedCount}/${report.totalCount})` });
    } else {
      setBanner({
        text: `${lab.id}: ${report.passedCount}/${report.totalCount} checks passing`,
        error: true,
      });
    }
  };

  const handleResetLab = () => {
    if (!lab) return;
    const rebuilt = buildLabNetwork(lab.id);
    netRef.current = rebuilt.network;
    posRef.current = rebuilt.positions;
    sessionsRef.current.clear();
    setCliTranscripts({});
    setLab(rebuilt.lab);
    setLabReport(null);
    setWireToast(null);
    attachNetworkHooks(rebuilt.network);
    const first = [...rebuilt.network.devices.values()][0];
    setSelectedId(first?.id ?? null);
    syncAll(null, null);
    setBanner({ text: `${lab.id} reset to initial state` });
    setTimeout(() => fitView({ padding: 0.2 }), 40);
  };

  const selectedDevice = selectedId ? netRef.current.devices.get(selectedId) ?? null : null;
  const activeCli = getOrCreateCli(selectedDevice);

  const toggleConnect = () => {
    const next = !connectMode;
    setConnectMode(next);
    setConnectFrom(null);
    setBanner({
      text: next ? 'Connect mode: tap source device, then destination' : 'Connect cancelled',
    });
    syncAll(null, null);
  };

  return (
    <div className="app-shell">
      {/* Portrait: two compact bars */}
      <div className="ws-bars-portrait">
        <header className="ws-header">
          <button onClick={onBackHome}>← Home</button>
          <span className="ws-title" title={projectName}>
            {projectName}
          </span>
          <button className="primary" onClick={handleSave}>
            Save
          </button>
          <button onClick={() => setMoreOpen(true)}>More</button>
        </header>
        <div className="ws-tools">
          <button onClick={() => addDevice('host')}>+ PC</button>
          <button onClick={() => addDevice('switch')}>+ Switch</button>
          <button onClick={() => addDevice('router')}>+ Router</button>
          <button onClick={() => addDevice('firewall')}>+ Firewall</button>
          <button onClick={() => addDevice('server')}>+ Server</button>
          <button onClick={() => addDevice('ap')}>+ AP</button>
          <button className={connectMode ? 'active' : ''} onClick={toggleConnect}>
            {connectMode ? 'Cancel link' : 'Connect'}
          </button>
          <button onClick={() => fitView({ padding: 0.2 })}>Fit</button>
          {selectedEdgeId && (
            <button
              className="danger"
              onClick={() => {
                netRef.current.disconnect(selectedEdgeId);
                setSelectedEdgeId(null);
                syncAll(null, null);
                setBanner({ text: 'Link disconnected' });
              }}
            >
              Unlink
            </button>
          )}
        </div>
      </div>

      {/* Landscape: single merged 44px bar for maximum canvas height */}
      <div className="ws-bar-landscape">
        <button onClick={onBackHome} aria-label="Back to Home">
          ←
        </button>
        <span className="ws-title" title={projectName}>
          {projectName}
        </span>
        <div className="device-menu-wrap">
          <button
            className={deviceMenuOpen ? 'active' : ''}
            onClick={() => setDeviceMenuOpen((v) => !v)}
          >
            + Device ▾
          </button>
        </div>
        <button className={connectMode ? 'active' : ''} onClick={toggleConnect}>
          {connectMode ? 'Cancel' : 'Connect'}
        </button>
        <button onClick={() => fitView({ padding: 0.2 })}>Fit</button>
        {selectedEdgeId && (
          <button
            className="danger"
            onClick={() => {
              netRef.current.disconnect(selectedEdgeId);
              setSelectedEdgeId(null);
              syncAll(null, null);
            }}
          >
            Unlink
          </button>
        )}
        <button className="primary" onClick={handleSave}>
          Save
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
        <div className="device-popover">
          <button onClick={() => addDevice('host')}>+ PC</button>
          <button onClick={() => addDevice('switch')}>+ Switch</button>
          <button onClick={() => addDevice('router')}>+ Router</button>
          <button onClick={() => addDevice('firewall')}>+ Firewall</button>
          <button onClick={() => addDevice('server')}>+ Server</button>
          <button onClick={() => addDevice('ap')}>+ AP</button>
        </div>
      )}

      {banner && (
        <div className={`status-banner${banner.error ? ' error' : ''}`} role="status">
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
        <div className="canvas-pane">
          {wireToast && <div className="packet-toast">{wireToast}</div>}
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onNodeClick={handleNodeClick}
            onEdgeClick={(_, edge) => {
              setSelectedEdgeId(edge.id);
              syncAll(connectFrom, edge.id);
            }}
            onPaneClick={() => {
              setSelectedEdgeId(null);
              setDeviceMenuOpen(false);
              if (!connectMode) syncAll(null, null);
            }}
            zoomOnPinch
            panOnDrag
            nodesConnectable={false}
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
            {tab === 'lab' && lab && (
              <LabOverlay
                lab={lab}
                report={labReport}
                onCheck={handleCheckLab}
                onReset={handleResetLab}
              />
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
                  return null;
                }}
                onDeleteDevice={(id) => {
                  netRef.current.removeDevice(id);
                  delete posRef.current[id];
                  sessionsRef.current.delete(id);
                  setSelectedId(null);
                  syncAll();
                }}
                onDisconnectLink={(linkId) => {
                  netRef.current.disconnect(linkId);
                  setSelectedEdgeId(null);
                  syncAll(null, null);
                }}
                onStateChanged={() => syncAll()}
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
                onStateChanged={() => syncAll()}
              />
            )}

            {tab === 'packets' && (
              <PacketPanel
                traces={traces}
                clock={clock}
                paused={paused}
                speed={speed}
                onTogglePause={() => setPaused((p) => !p)}
                onStepNext={() => {
                  netRef.current.scheduler.stepNext();
                  syncAll();
                }}
                onChangeSpeed={(s) => setSpeed(s)}
                onResetDynamic={() => {
                  netRef.current.resetDynamicState();
                  setWireToast(null);
                  syncAll();
                  setBanner({ text: 'Cleared ARP caches, MAC tables, and trace log' });
                }}
                onClearTrace={() => {
                  netRef.current.clearTrace();
                  setWireToast(null);
                  syncAll();
                }}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Explicit Port Picker Modal for Tap-to-Connect */}
      {portPicker && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Connect ports">
          <div className="modal-box">
            <strong>Connect ports</strong>
            {(() => {
              const devA = netRef.current.devices.get(portPicker.aId);
              const devB = netRef.current.devices.get(portPicker.bId);
              if (!devA || !devB) return null;
              return (
                <>
                  <label>
                    <div className="muted" style={{ marginBottom: 4 }}>
                      {devA.name} port
                    </div>
                    <select
                      style={{ width: '100%' }}
                      value={portPicker.aPort}
                      onChange={(e) =>
                        setPortPicker((p) => (p ? { ...p, aPort: e.target.value } : null))
                      }
                    >
                      {devA.interfaces
                        .filter((i) => !i.parent)
                        .map((i) => (
                          <option key={i.name} value={i.name} disabled={Boolean(i.link)}>
                            {i.name} [{i.medium === 'wifi' ? 'Wi-Fi' : 'Eth'}] {i.link ? '(in use)' : '(free)'}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    <div className="muted" style={{ marginBottom: 4 }}>
                      {devB.name} port
                    </div>
                    <select
                      style={{ width: '100%' }}
                      value={portPicker.bPort}
                      onChange={(e) =>
                        setPortPicker((p) => (p ? { ...p, bPort: e.target.value } : null))
                      }
                    >
                      {devB.interfaces
                        .filter((i) => !i.parent)
                        .map((i) => (
                          <option key={i.name} value={i.name} disabled={Boolean(i.link)}>
                            {i.name} [{i.medium === 'wifi' ? 'Wi-Fi' : 'Eth'}] {i.link ? '(in use)' : '(free)'}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              );
            })()}
            <div className="row">
              <button className="primary" onClick={confirmPortConnect}>
                Link ports
              </button>
              <button
                onClick={() => {
                  setPortPicker(null);
                  setConnectFrom(null);
                  setConnectMode(false);
                  syncAll(null, null);
                }}
              >
                Cancel
              </button>
            </div>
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
            <strong>Devices on canvas</strong>
            {[...netRef.current.devices.values()].map((d) => (
              <div key={d.id} className="saved-row">
                <span>
                  <strong>{d.name}</strong> <span className="muted">({d.kind})</span>
                </span>
                <div className="row">
                  <button
                    onClick={() => {
                      setSelectedId(d.id);
                      setTab('config');
                      setDevicesModalOpen(false);
                    }}
                  >
                    Configure
                  </button>
                  <button
                    onClick={() => {
                      setSelectedId(d.id);
                      setTab('cli');
                      setDevicesModalOpen(false);
                    }}
                  >
                    Terminal
                  </button>
                </div>
              </div>
            ))}
            <button onClick={() => setDevicesModalOpen(false)}>Close</button>
          </div>
        </div>
      )}

      {/* JSON Export / Import Modal */}
      {jsonModal.open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="JSON export and import">
          <div className="modal-box">
            <strong>Project JSON Export / Import</strong>
            <textarea
              value={jsonModal.text}
              onChange={(e) => setJsonModal({ open: true, text: e.target.value })}
              spellCheck={false}
            />
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  try {
                    const imported = importProjectJson(jsonModal.text);
                    netRef.current = imported.network;
                    posRef.current = imported.positions;
                    sessionsRef.current.clear();
                    setCliTranscripts({});
                    setLab(null);
                    setLabReport(null);
                    attachNetworkHooks(imported.network);
                    const first = [...imported.network.devices.values()][0];
                    setSelectedId(first?.id ?? null);
                    syncAll(null, null);
                    setJsonModal({ open: false, text: '' });
                    setBanner({ text: 'Imported valid KONEK JSON project' });
                    setTimeout(() => fitView({ padding: 0.2 }), 40);
                  } catch (err) {
                    setJsonModal({ open: false, text: '' });
                    setBanner({
                      text: `Invalid JSON rejected (live project preserved): ${
                        err instanceof Error ? err.message : String(err)
                      }`,
                      error: true,
                    });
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
