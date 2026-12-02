import { BaseEdge, EdgeLabelRenderer, getStraightPath, type Edge, type EdgeProps } from '@xyflow/react';
import type { WireTransfer } from '../engine';

export interface ActiveEdgePulse {
  id: number;
  kind: WireTransfer['kind'];
  reverse: boolean;
  durationMs?: number;
}

export interface PacketEdgeData extends Record<string, unknown> {
  activePulse?: ActiveEdgePulse | null;
  hopHighlighted?: boolean;
}

export type WbEdge = Edge<PacketEdgeData>;

const KIND_COLOR: Record<WireTransfer['kind'], string> = {
  icmp: '#2563eb',
  arp: '#d97706',
  tcp: '#0f766e',
  udp: '#0284c7',
  stp: '#7c3aed',
};

export function PacketEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  label,
  data,
}: EdgeProps<WbEdge>) {
  const [edgePath, labelX, labelY] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });

  const pulse = data?.activePulse ?? null;
  const hop = Boolean(data?.hopHighlighted);
  const dotColor = pulse ? KIND_COLOR[pulse.kind] ?? '#2563eb' : '#2563eb';
  const durationMs = pulse?.durationMs ?? 560;

  return (
    <>
      {hop && (
        <path
          d={edgePath}
          fill="none"
          stroke="#7c3aed"
          strokeOpacity={0.32}
          strokeWidth={8}
          strokeLinecap="round"
        />
      )}
      {pulse && (
        <path
          d={edgePath}
          fill="none"
          stroke={dotColor}
          strokeOpacity={0.28}
          strokeWidth={6}
          strokeLinecap="round"
        />
      )}
      <BaseEdge id={id} path={edgePath} style={style} />
      {label && (
        <EdgeLabelRenderer>
          <div
            className="edge-label-pill nodrag nopan"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
      {pulse && (
        <g key={pulse.id} className="packet-dot" aria-hidden="true">
          <rect
            x={-11}
            y={-7.5}
            width={22}
            height={15}
            rx={2.5}
            fill="#ffffff"
            stroke={dotColor}
            strokeWidth={2}
          />
          <path
            d="M-10 -6.5 L0 1.5 L10 -6.5"
            fill="none"
            stroke={dotColor}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M-10 6.5 L-3.5 0.5 M10 6.5 L3.5 0.5"
            fill="none"
            stroke={dotColor}
            strokeOpacity={0.45}
            strokeWidth={1.2}
            strokeLinecap="round"
          />
          <circle cx={7.5} cy={-4.5} r={2} fill={dotColor} />
          <animateMotion
            dur={`${durationMs}ms`}
            repeatCount="1"
            fill="freeze"
            keyPoints={pulse.reverse ? '1;0' : '0;1'}
            keyTimes="0;1"
            path={edgePath}
          />
        </g>
      )}
    </>
  );
}
