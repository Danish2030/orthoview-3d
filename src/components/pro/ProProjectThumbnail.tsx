import React, { useMemo } from 'react';
import { ProProjectState } from '../../types/pro';
import { computeProjectThumbnailData } from '../../utils/proThumbnail';

export interface ProProjectThumbnailProps {
  project: ProProjectState;
  isDark?: boolean;
  accentHex?: string;
  className?: string;
}

/**
 * Deterministic real-geometry SVG thumbnail (`role="img"`) rendered directly from walls, slabs,
 * openings, and column grid coordinates of a `ProProjectState`.
 */
export const ProProjectThumbnail: React.FC<ProProjectThumbnailProps> = ({
  project,
  isDark = false,
  accentHex,
  className = 'w-full h-24 rounded-xl',
}) => {
  const model = useMemo(() => computeProjectThumbnailData(project), [project]);
  const resolvedAccent = accentHex || (isDark ? '#38bdf8' : '#0284c7');

  const slabFill = isDark ? 'rgba(56, 189, 248, 0.08)' : 'rgba(2, 132, 199, 0.07)';
  const slabStroke = isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(71, 85, 105, 0.25)';
  const extWallFill = isDark ? '#e2e8f0' : '#0f172a';
  const intWallFill = isDark ? '#94a3b8' : '#334155';
  const doorFill = isDark ? '#fbbf24' : '#d97706';
  const colFill = isDark ? '#f87171' : '#dc2626';

  return (
    <svg
      viewBox={model.viewBox}
      role="img"
      aria-label={model.ariaLabel}
      className={`${className} ${
        isDark ? 'bg-slate-950/75 border border-white/10' : 'bg-slate-50 border border-slate-900/10'
      }`}
    >
      {/* Subtle architectural reference grid border */}
      <rect
        x="6"
        y="6"
        width={model.width - 12}
        height={model.height - 12}
        fill="none"
        stroke={slabStroke}
        strokeWidth="0.6"
        strokeDasharray="3 3"
        rx="4"
      />

      {model.rects.map((r, idx) => {
        if (r.kind === 'slab') {
          return (
            <rect
              key={`s-${idx}`}
              x={r.x}
              y={r.y}
              width={r.width}
              height={r.height}
              fill={slabFill}
              stroke={slabStroke}
              strokeWidth="0.6"
            />
          );
        }
        if (r.kind === 'wall-ext') {
          return (
            <rect
              key={`we-${idx}`}
              x={r.x}
              y={r.y}
              width={r.width}
              height={r.height}
              fill={extWallFill}
            />
          );
        }
        if (r.kind === 'wall-int') {
          return (
            <rect
              key={`wi-${idx}`}
              x={r.x}
              y={r.y}
              width={r.width}
              height={r.height}
              fill={intWallFill}
            />
          );
        }
        if (r.kind === 'door') {
          return (
            <rect
              key={`d-${idx}`}
              x={r.x}
              y={r.y}
              width={r.width}
              height={r.height}
              fill={doorFill}
            />
          );
        }
        if (r.kind === 'window') {
          return (
            <rect
              key={`w-${idx}`}
              x={r.x}
              y={r.y}
              width={r.width}
              height={r.height}
              fill={resolvedAccent}
            />
          );
        }
        return (
          <rect
            key={`c-${idx}`}
            x={r.x}
            y={r.y}
            width={r.width}
            height={r.height}
            fill={colFill}
            rx="0.4"
          />
        );
      })}

      {model.lines.map((l, idx) => (
        <line
          key={`l-${idx}`}
          x1={l.x1}
          y1={l.y1}
          x2={l.x2}
          y2={l.y2}
          stroke={doorFill}
          strokeWidth="1"
          strokeDasharray="2 1"
        />
      ))}
    </svg>
  );
};
