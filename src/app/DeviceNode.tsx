import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { DeviceKind } from '../engine';

export interface WbNodeData extends Record<string, unknown> {
  kind: DeviceKind;
  label: string;
  ipLabel: string;
  allUp: boolean;
  connectSrc: boolean;
}

export type WbNode = Node<WbNodeData>;

export function DeviceGlyph({ kind, size = 26 }: { kind: DeviceKind; size?: number }) {
  if (kind === 'switch' || kind === 'ap') {
    return (
      <svg width={size} height={Math.round(size * 0.78)} viewBox="0 0 32 24" aria-hidden="true">
        <rect x="2" y="4" width="28" height="16" rx="3" fill="#fff" stroke="#2563eb" strokeWidth="2" />
        <path
          d="M7 10h10m0 0-3-2.5M17 10l-3 2.5M25 14H15m0 0 3-2.5M15 14l3 2.5"
          stroke="#2563eb"
          strokeWidth="1.6"
          fill="none"
        />
      </svg>
    );
  }
  if (kind === 'router' || kind === 'firewall') {
    return (
      <svg width={size} height={Math.round(size * 0.78)} viewBox="0 0 32 24" aria-hidden="true">
        <circle cx="16" cy="12" r="10" fill="#fff" stroke="#2563eb" strokeWidth="2" />
        <path
          d="M16 5v5m0 0-2-2m2 2 2-2M16 19v-5m0 0-2 2m2-2 2 2M9 12h4m10 0h-4"
          stroke="#2563eb"
          strokeWidth="1.5"
          fill="none"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={Math.round(size * 0.78)} viewBox="0 0 32 24" aria-hidden="true">
      <rect x="5" y="3" width="22" height="14" rx="2" fill="#fff" stroke="#2563eb" strokeWidth="2" />
      <path d="M11 21h10M16 17v4" stroke="#2563eb" strokeWidth="2" />
    </svg>
  );
}

function WbDeviceNodeInner({ data, selected }: NodeProps<WbNode>) {
  return (
    <div
      className={`wb-node${selected ? ' selected' : ''}${data.connectSrc ? ' connect-src' : ''}`}
      aria-label={`${data.label} (${data.kind}) ${data.allUp ? 'UP' : 'DOWN'}`}
    >
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        type="target"
        position={Position.Top}
        style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0, pointerEvents: 'none' }}
      />
      <DeviceGlyph kind={data.kind} />
      <div className="wb-node-title">{data.label}</div>
      <div className="wb-node-ip">{data.ipLabel || 'unconfigured'}</div>
      <span className={`wb-node-badge ${data.allUp ? 'up' : 'down'}`}>
        {data.allUp ? 'UP' : 'DOWN'}
      </span>
    </div>
  );
}

export const WbDeviceNode = memo(WbDeviceNodeInner);
