import { BaseEdge, EdgeLabelRenderer, getStraightPath, type Edge, type EdgeProps } from '@xyflow/react';
import type { WireTransfer } from '../engine';

export interface ActiveEdgePulse {
  id: number;
  kind: WireTransfer['kind'];
  reverse: boolean;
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
        <circle
          key={pulse.id}
          r={5.5}
          fill={dotColor}
          stroke="#ffffff"
          strokeWidth={1.5}
          className="packet-dot"
        >
          <animateMotion
            dur="0.55s"
            repeatCount="1"
            fill="freeze"
            keyPoints={pulse.reverse ? '1;0' : '0;1'}
            keyTimes="0;1"
            path={edgePath}
          />
        </circle>
      )}
    </>
  );
}
