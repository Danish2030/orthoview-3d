import React, { useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';

interface FormulaTooltipProps {
  metric: string;
  formula: string;
}

export const FormulaTooltip: React.FC<FormulaTooltipProps> = ({ metric, formula }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();

  const updatePosition = () => {
    const el = btnRef.current;
    if (!el || typeof window === 'undefined') {
      setCoords(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const width = 240;
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const clampedLeft = Math.max(
      8,
      Math.min(vw - width - 8, rect.left + rect.width / 2 - width / 2)
    );
    const placeAbove = rect.bottom + 96 > vh && rect.top > 96;
    const top = placeAbove ? Math.max(8, rect.top - 72) : rect.bottom + 6;
    setCoords({ top, left: clampedLeft });
  };

  const handleOpen = () => {
    updatePosition();
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  return (
    <span className="relative inline-flex items-center">
      <button
        ref={btnRef}
        type="button"
        title={formula}
        aria-label={`Formula for ${metric}: ${formula}`}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            handleClose();
          }
        }}
        className="inline-flex items-center p-0.5 border-0 bg-transparent opacity-75 hover:opacity-100 focus:opacity-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-hex)] rounded cursor-help shrink-0"
      >
        <Info className="w-3 h-3" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          style={
            coords && (coords.top !== 0 || coords.left !== 0)
              ? { top: `${coords.top}px`, left: `${coords.left}px`, width: '240px' }
              : undefined
          }
          className="fixed z-50 px-2.5 py-2 rounded-xl text-[11px] font-normal leading-snug shadow-xl border pointer-events-none bg-zinc-900 text-zinc-100 border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-300 text-left whitespace-normal"
        >
          <span className="font-semibold block mb-0.5">{metric}</span>
          <span>{formula}</span>
        </span>
      )}
    </span>
  );
};
