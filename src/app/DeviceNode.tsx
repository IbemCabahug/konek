import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { DeviceKind } from '../engine';

export interface WbNodeData extends Record<string, unknown> {
  kind: DeviceKind;
  label: string;
  ipLabel: string;
  operational: number;
  available: number;
  status: string;
  connectSrc: boolean;
  hopActive?: boolean;
  pduSrc?: boolean;
  dropActive?: boolean;
}

export type WbNode = Node<WbNodeData>;

export function KonekLogo({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#2563eb" />
      <path
        d="M19 16v32M19 32l24-16M27 27l16 21"
        stroke="#ffffff"
        strokeWidth="5.5"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="19" cy="16" r="5" fill="#ffffff" />
      <circle cx="19" cy="48" r="5" fill="#ffffff" />
      <circle cx="43" cy="48" r="5" fill="#ffffff" />
      <circle cx="43" cy="16" r="5" fill="#ffffff" />
      <circle cx="43" cy="16" r="2.3" fill="#2dd4bf" />
    </svg>
  );
}

export function DeviceGlyph({
  kind,
  size = 30,
  up = true,
}: {
  kind: DeviceKind;
  size?: number;
  up?: boolean;
}) {
  const led = up ? '#0f766e' : '#b91c1c';
  const h = Math.round(size * 0.78);

  if (kind === 'l3switch') {
    return (
      <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
        <rect x="2" y="3.5" width="32" height="21" rx="3" fill="#ffffff" stroke="#0f766e" strokeWidth="2" />
        <circle cx="18" cy="14" r="5.5" fill="#ecfdf5" stroke="#0f766e" strokeWidth="1.5" />
        <path
          d="M18 6v3m0 10v3M8 14h3.5m13 0H28M10 8l3 2.5M26 8l-3 2.5M10 20l3-2.5M26 20l-3-2.5"
          stroke="#0f766e"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="30" cy="7" r="1.5" fill={led} />
      </svg>
    );
  }

  if (kind === 'switch') {
    return (
      <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
        <rect x="2" y="4" width="32" height="19" rx="3" fill="#ffffff" stroke="#2563eb" strokeWidth="2" />
        <path
          d="M8 10h11m0 0-2.5-2.2M19 10l-2.5 2.2M28 15H17m0 0 2.5-2.2M17 15l2.5 2.2"
          stroke="#2563eb"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <rect x="7" y="19.5" width="3.5" height="2" rx="0.5" fill="#2563eb" />
        <rect x="13" y="19.5" width="3.5" height="2" rx="0.5" fill="#2563eb" />
        <rect x="19" y="19.5" width="3.5" height="2" rx="0.5" fill="#2563eb" />
        <rect x="25" y="19.5" width="3.5" height="2" rx="0.5" fill="#2563eb" />
        <circle cx="30" cy="7.5" r="1.5" fill={led} />
      </svg>
    );
  }

  if (kind === 'router') {
    return (
      <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
        <circle cx="18" cy="14" r="11.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2" />
        <circle cx="18" cy="14" r="2.2" fill="none" stroke="#2563eb" strokeWidth="1.5" />
        <path
          d="M18 4.8v4.8m0 0-2-2m2 2 2-2M18 23.2v-4.8m0 0-2 2m2-2 2 2M8.8 14h4.8m0 0-2-2m2 2-2 2M27.2 14h-4.8m0 0 2-2m-2 2 2 2"
          stroke="#2563eb"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="29.5" cy="5.5" r="2" fill={led} />
      </svg>
    );
  }

  if (kind === 'server') {
    return (
      <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
        <rect x="7" y="2.5" width="22" height="23" rx="2.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2" />
        <path d="M7 10h22M7 17.5h22" stroke="#2563eb" strokeWidth="1.5" />
        <path d="M11 6.2h7M11 13.8h7M11 21.3h7" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="24.5" cy="6.2" r="1.4" fill={led} />
        <circle cx="24.5" cy="13.8" r="1.4" fill="#2563eb" />
      </svg>
    );
  }

  if (kind === 'firewall') {
    return (
      <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
        <path
          d="M18 3 29 7v7.2c0 6-4.7 10-11 11.6C11.7 24.2 7 20.2 7 14.2V7z"
          fill="#ffffff"
          stroke="#2563eb"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M11 12.5h14M11 17h14M18 8v9" stroke="#2563eb" strokeWidth="1.4" />
        <circle cx="29" cy="6" r="2" fill={led} />
      </svg>
    );
  }

  if (kind === 'ap') {
    return (
      <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
        <rect x="6" y="15" width="24" height="9" rx="3" fill="#ffffff" stroke="#2563eb" strokeWidth="2" />
        <path
          d="M12.5 11.5a8 8 0 0 1 11 0M9.5 8a12.5 12.5 0 0 1 17 0"
          stroke="#2563eb"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="25" cy="19.5" r="1.5" fill={led} />
      </svg>
    );
  }

  // Default: host (PC)
  return (
    <svg width={size} height={h} viewBox="0 0 36 28" aria-hidden="true">
      <rect x="5" y="3" width="26" height="16" rx="2.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2" />
      <rect x="8.5" y="6.2" width="19" height="9.2" rx="1" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
      <path d="M12 24.5h12M18 19v5.5" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" />
      <circle cx="27.5" cy="6.2" r="1.4" fill={led} />
    </svg>
  );
}

function WbDeviceNodeInner({ data, selected }: NodeProps<WbNode>) {
  return (
    <div
      className={`wb-node${selected ? ' selected' : ''}${data.connectSrc ? ' connect-src' : ''}${
        data.hopActive ? ' hop-active' : ''
      }${data.pduSrc ? ' pdu-src' : ''}${data.dropActive ? ' drop-active' : ''}`}
      aria-label={`${data.label} (${data.kind}), ${data.status}, ${data.available} available ports`}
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
      <DeviceGlyph kind={data.kind} up={data.operational > 0} />
      <div className="wb-node-title">{data.label}</div>
      <div className="wb-node-ip">{data.ipLabel || 'unconfigured'}</div>
      <span className={`wb-node-badge ${data.operational ? 'up' : 'idle'}`}>
        {data.status}
      </span>
      {data.connectSrc && <div className="wb-node-port-count">{data.available} available</div>}
    </div>
  );
}

export const WbDeviceNode = memo(WbDeviceNodeInner);
