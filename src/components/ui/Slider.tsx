import React, { useId } from 'react';
import { cn } from './cn';

export interface SliderProps {
  id?: string;
  label: string;
  hideLabel?: boolean;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  showValue?: boolean;
  formatValue?: (val: number) => string;
  className?: string;
}

export const Slider: React.FC<SliderProps> = ({
  id: providedId,
  label,
  hideLabel = false,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  disabled = false,
  showValue = true,
  formatValue,
  className,
}) => {
  const generatedId = useId();
  const sliderId = providedId || generatedId;
  const formatted = formatValue
    ? formatValue(value)
    : `${Number.isInteger(value) ? value : value.toFixed(1)}${unit ? ` ${unit}` : ''}`;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {(!hideLabel || showValue) && (
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={sliderId}
            className={
              hideLabel
                ? 'sr-only'
                : 'text-[11px] font-semibold tracking-wide text-[var(--ink-secondary)]'
            }
          >
            {label}
          </label>
          {showValue && (
            <span className="text-[11px] font-mono font-semibold text-[var(--ink-primary)] vd-num-tabular">
              {formatted}
            </span>
          )}
        </div>
      )}
      <input
        id={sliderId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={hideLabel ? label : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ accentColor: 'var(--accent-hex)' }}
        className="w-full h-1.5 rounded-full bg-[var(--surface-sunken)] cursor-pointer vd-focus-ring disabled:opacity-50"
      />
    </div>
  );
};
