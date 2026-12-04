import React from 'react';

interface StudioSkeletonProps {
  label?: string;
}

export const StudioSkeleton: React.FC<StudioSkeletonProps> = ({
  label = 'Loading CAD module...',
}) => (
  <div
    role="status"
    aria-label={label}
    className="w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-3 p-6 text-xs font-cad-mono opacity-65"
  >
    <div className="w-7 h-7 rounded-full border-2 border-current/20 border-t-[var(--accent-hex,#38bdf8)] animate-spin" />
    <span>{label}</span>
  </div>
);
