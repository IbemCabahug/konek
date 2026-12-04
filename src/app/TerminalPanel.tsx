import { useEffect, useRef, useState } from 'react';
import type { Device } from '../engine';
import type { CliSession, Running } from '../commands';

interface TerminalPanelProps {
  device: Device | null;
  session: CliSession | null;
  transcript: string;
  history: string[];
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onAppendOutput: (deviceId: string, text: string) => void;
  onClearOutput: (deviceId: string) => void;
  onPushHistory: (deviceId: string, line: string) => void;
  onStateChanged: () => void;
}

const COMPLETIONS_BY_MODE: Record<string, string[]> = {
  pc: [
    'ipconfig',
    'ipconfig /renew',
    'ipconfig /release',
    'wifi status',
    'wifi connect ',
    'ping ',
    'tracert ',
    'nslookup ',
    'curl ',
    'arp -a',
    'ndp -a',
    'help',
  ],
  user: [
    'enable',
    'show ip interface brief',
    'show ip route',
    'show ip protocols',
    'show ip ospf neighbor',
    'show access-lists',
    'show ip nat translations',
    'show ipv6 interface brief',
    'show ipv6 route',
    'show ipv6 neighbors',
    'show vlan brief',
    'show interfaces trunk',
    'show spanning-tree',
    'show port-security',
    'show mac address-table',
    'show cdp neighbors',
    'show wireless',
    'ping ',
    'traceroute ',
    '?',
  ],
  privileged: [
    'configure terminal',
    'show ip interface brief',
    'show ip route',
    'show ip protocols',
    'show ip ospf neighbor',
    'show access-lists',
    'show ip nat translations',
    'show ipv6 interface brief',
    'show ipv6 route',
    'show ipv6 neighbors',
    'show cdp neighbors',
    'show running-config',
    'show startup-config',
    'show mac address-table',
    'show vlan brief',
    'show interfaces trunk',
    'show spanning-tree',
    'show port-security',
    'show wireless',
    'write memory',
    'copy running-config startup-config',
    'reload',
    'ping ',
    'traceroute ',
    'disable',
    'exit',
  ],
  config: [
    'hostname ',
    'vlan ',
    'ip routing',
    'no ip routing',
    'spanning-tree mode stp',
    'spanning-tree priority ',
    'no spanning-tree',
    'interface vlan ',
    'interface ',
    'ip route ',
    'no ip route ',
    'router rip',
    'no router rip',
    'router ospf 1',
    'no router ospf 1',
    'ospf router-id ',
    'access-list ',
    'no access-list ',
    'ip nat inside source overload ',
    'ipv6 unicast-routing',
    'ipv6 route ',
    'do show ',
    'exit',
    'end',
  ],
  'config-router': ['do show ', 'exit', 'end', 'help'],
  'config-if': [
    'ip address ',
    'no ip address',
    'ipv6 address ',
    'no ipv6 address',
    'encapsulation dot1q ',
    'switchport mode ',
    'switchport access vlan ',
    'switchport trunk native vlan ',
    'switchport trunk allowed vlan ',
    'switchport port-security',
    'switchport port-security maximum ',
    'switchport port-security violation ',
    'no switchport port-security',
    'shutdown',
    'no shutdown',
    'do show ',
    'exit',
    'end',
  ],
};

export function TerminalPanel({
  device,
  session,
  transcript,
  history,
  fullscreen,
  onToggleFullscreen,
  onAppendOutput,
  onClearOutput,
  onPushHistory,
  onStateChanged,
}: TerminalPanelProps) {
  const [input, setInput] = useState('');
  const [histIdx, setHistIdx] = useState(-1);
  const runningRef = useRef<Running | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const screenRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInput('');
    setHistIdx(-1);
    runningRef.current = null;
    setIsRunning(false);
  }, [device?.id]);

  useEffect(() => {
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript, device?.id, fullscreen]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      const el = screenRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  if (!device || !session) {
    return (
      <div className="card">
        Tap a PC, Switch, or Router on the canvas to open its terminal.
      </div>
    );
  }

  const prompt = session.getPrompt();

  const submitLine = (raw: string) => {
    const line = raw;
    const trimmed = line.trim();
    onAppendOutput(device.id, `${prompt}${line}\n`);
    setInput('');
    setHistIdx(-1);
    if (!trimmed) return;
    onPushHistory(device.id, trimmed);

    if (trimmed === 'clear' || trimmed === 'cls') {
      onClearOutput(device.id);
      return;
    }

    let finishedSync = false;
    const handle = session.exec(
      trimmed,
      { write: (s) => onAppendOutput(device.id, s) },
      () => {
        finishedSync = true;
        runningRef.current = null;
        setIsRunning(false);
        onStateChanged();
      },
    );
    if (!finishedSync && handle) {
      runningRef.current = handle;
      setIsRunning(true);
    }
    onStateChanged();
  };

  const handleHistoryUp = () => {
    if (history.length === 0) return;
    const nextIdx = histIdx < 0 ? history.length - 1 : Math.max(0, histIdx - 1);
    setHistIdx(nextIdx);
    setInput(history[nextIdx]);
  };

  const handleHistoryDown = () => {
    if (histIdx < 0) return;
    if (histIdx >= history.length - 1) {
      setHistIdx(-1);
      setInput('');
    } else {
      const nextIdx = histIdx + 1;
      setHistIdx(nextIdx);
      setInput(history[nextIdx]);
    }
  };

  const handleTabComplete = () => {
    const cur = input.trimStart();
    if (!cur) return;
    // Complete interface names after "interface "
    if (cur.startsWith('interface ')) {
      const prefix = cur.slice('interface '.length);
      const ports = device.interfaces.map((i) => i.name).filter((p) => p.startsWith(prefix));
      if (ports.length === 1) {
        setInput(`interface ${ports[0]}`);
      }
      return;
    }
    const candidates = COMPLETIONS_BY_MODE[session.getMode()] ?? [];
    const matches = candidates.filter((c) => c.startsWith(cur));
    if (matches.length === 1) {
      setInput(matches[0]);
    } else if (matches.length > 1) {
      onAppendOutput(device.id, `${prompt}${cur}\n  ${matches.join('   ')}\n`);
    }
  };

  const handleCancel = () => {
    if (runningRef.current) {
      onAppendOutput(device.id, '^C\n');
      runningRef.current.cancel();
      runningRef.current = null;
      setIsRunning(false);
    } else {
      onAppendOutput(device.id, `${prompt}${input}^C\n`);
      setInput('');
    }
  };

  return (
    <div className="term-wrap">
      <div className="term-topbar">
        {fullscreen && (
          <span className="term-title">
            {device.name} · {session.getMode()}
          </span>
        )}
        <button type="button" onClick={handleHistoryUp} title="Previous command">
          ↑
        </button>
        <button type="button" onClick={handleHistoryDown} title="Next command">
          ↓
        </button>
        <button type="button" onClick={handleTabComplete} title="Autocomplete">
          Tab
        </button>
        <button type="button" onClick={() => submitLine('?')} title="Context help">
          ?
        </button>
        <button type="button" onClick={handleCancel} title="Interrupt (Ctrl+C)">
          Ctrl+C
        </button>
        <button type="button" onClick={() => onClearOutput(device.id)}>
          Clear
        </button>
        {!fullscreen && (
          <button type="button" onClick={onToggleFullscreen} style={{ marginLeft: 'auto' }}>
            Full
          </button>
        )}
      </div>

      <div
        ref={screenRef}
        className="term-screen"
        onClick={() => inputRef.current?.focus()}
      >
        <pre className="term-output">
          {transcript || `Connected to ${device.name} (${device.kind}). Type "?" or "help".\n`}
        </pre>
        {isRunning ? (
          <div className="term-prompt-line">
            <span className="term-prompt">Running probe… (tap Ctrl+C to stop)</span>
          </div>
        ) : (
          <form
            className="term-prompt-line"
            onSubmit={(e) => {
              e.preventDefault();
              submitLine(input);
            }}
          >
            <span className="term-prompt">{prompt}</span>
            <input
              ref={inputRef}
              className="term-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  handleHistoryUp();
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  handleHistoryDown();
                } else if (e.key === 'Tab') {
                  e.preventDefault();
                  handleTabComplete();
                } else if (e.key === 'c' && e.ctrlKey) {
                  e.preventDefault();
                  handleCancel();
                }
              }}
              aria-label={`Terminal command input for ${device.name}`}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
            />
          </form>
        )}
      </div>
    </div>
  );
}
