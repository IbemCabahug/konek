import { useLayoutEffect, useRef } from 'react';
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
  selected?: boolean;
  offset?: number;
}

export type WbEdge = Edge<PacketEdgeData>;

const KIND_COLOR: Record<WireTransfer['kind'], string> = {
  icmp: '#2563eb',
  arp: '#d97706',
  ndp: '#a16207',
  ospf: '#4338ca',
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
  const [straight, midpointX, midpointY] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });
  const offset = data?.offset ?? 0;
  const length = Math.hypot(targetX - sourceX, targetY - sourceY) || 1;
  const dx = (sourceY - targetY) * offset / length;
  const dy = (targetX - sourceX) * offset / length;
  const edgePath = offset
    ? `M ${sourceX},${sourceY} Q ${midpointX + 2 * dx},${midpointY + 2 * dy} ${targetX},${targetY}`
    : straight;

  const pulse = data?.activePulse ?? null;
  const hop = Boolean(data?.hopHighlighted);
  const dotColor = pulse ? KIND_COLOR[pulse.kind] ?? '#2563eb' : '#2563eb';
  const durationMs = pulse?.durationMs ?? 1170;
  const motionRef = useRef<SVGAnimateMotionElement>(null);
  const pulseId = pulse?.id;
  useLayoutEffect(() => {
    // Each queued hop starts now, not at time zero of the existing edge SVG.
    motionRef.current?.beginElement();
  }, [pulseId]);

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
      <BaseEdge id={id} path={edgePath} style={style} interactionWidth={24} />
      {label && (
        <EdgeLabelRenderer>
          <div
            className={`edge-label-pill nodrag nopan${data?.selected ? ' selected' : ''}`}
            style={{
              transform: `translate(-50%, -50%) translate(${midpointX + dx}px,${midpointY + dy}px)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
      {pulse && (
        <g key={pulse.id} className="packet-dot" aria-hidden="true">
          <rect
            x={-14}
            y={-10}
            width={28}
            height={20}
            rx={4}
            fill={dotColor}
            fillOpacity={0.18}
          />
          <rect
            x={-12}
            y={-8}
            width={24}
            height={16}
            rx={2.5}
            fill="#ffffff"
            stroke={dotColor}
            strokeWidth={2.2}
          />
          <path
            d="M-11 -7 L0 1.8 L11 -7"
            fill="none"
            stroke={dotColor}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M-11 7 L-4 0.8 M11 7 L4 0.8"
            fill="none"
            stroke={dotColor}
            strokeOpacity={0.45}
            strokeWidth={1.3}
            strokeLinecap="round"
          />
          <circle cx={8.2} cy={-5} r={2.1} fill={dotColor} />
          <animateMotion
            ref={motionRef}
            begin="indefinite"
            dur={`${durationMs}ms`}
            repeatCount="1"
            fill="freeze"
            calcMode="linear"
            keyPoints={pulse.reverse ? '1;0' : '0;1'}
            keyTimes="0;1"
            path={edgePath}
          />
        </g>
      )}
    </>
  );
}
