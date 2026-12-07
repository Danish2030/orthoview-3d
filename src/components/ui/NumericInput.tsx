import React, { useId, useState } from 'react';
import { cn } from './cn';

export type NumericUnit = 'mm' | 'm' | 'ft-in' | 'deg' | 'number';

export type ParseNumericResult = { ok: true; value: number } | { ok: false; error: string };

const MM_PER_INCH = 25.4;
const MM_PER_FOOT = 304.8;

/**
 * Format numeric values cleanly without floating-point noise.
 * For `ft-in`, `value` is stored/committed in millimeters unless `rawUnit='number'`.
 */
export function formatNumericValue(value: number, unit: NumericUnit): string {
  if (!Number.isFinite(value)) return '0';
  if (unit === 'ft-in') {
    const sign = value < 0 ? '-' : '';
    const absMm = Math.abs(value);
    const totalInches = absMm / MM_PER_INCH;
    let feet = Math.floor(totalInches / 12);
    let inches = Math.round((totalInches % 12) * 100) / 100;
    if (inches >= 12) {
      feet += 1;
      inches = 0;
    }
    const inStr = Number.isInteger(inches) ? String(inches) : String(inches);
    return `${sign}${feet}'-${inStr}"`;
  }
  if (unit === 'm') {
    const meters = value / 1000;
    return Number.isInteger(meters) ? String(meters) : String(Number(meters.toFixed(3)));
  }
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

/**
 * Parse dimension input in `mm`, `m`, `ft-in`, `deg`, or `number`.
 * Supports feet-inches strings such as `10'6"`, `10'-6"`, `10ft 6in`, `10'`, and `6"`,
 * as well as explicit `m`, `cm`, `mm`, and `in` suffixes when parsing length units.
 * Returns structured errors on invalid input or range violations — never silent clamping.
 */
export function parseNumericUnitInput(
  raw: string,
  unit: NumericUnit,
  min?: number,
  max?: number
): ParseNumericResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Value is required.' };
  }

  let parsed: number | null = null;
  const isLength = unit === 'mm' || unit === 'm' || unit === 'ft-in';

  if (isLength) {
    // 1. Compound feet + optional inches: 10'6", 10'-6.5", 10ft 6in, 10 ft 6 in, 10'
    const ftInMatch = trimmed.match(
      /^([+-]?\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot)(?:\s*-?\s*(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?)?$/i
    );
    if (ftInMatch) {
      const feet = Number(ftInMatch[1]);
      const inches = ftInMatch[2] ? Number(ftInMatch[2]) : 0;
      const sign = trimmed.startsWith('-') ? -1 : 1;
      const absFeet = Math.abs(feet);
      if (Number.isFinite(absFeet) && Number.isFinite(inches)) {
        parsed = sign * (absFeet * MM_PER_FOOT + inches * MM_PER_INCH);
      }
    }

    // 2. Inches only: 6" or 6in
    if (parsed === null) {
      const inMatch = trimmed.match(/^([+-]?\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)$/i);
      if (inMatch) {
        parsed = Number(inMatch[1]) * MM_PER_INCH;
      }
    }

    // 3. Explicit metric unit suffix
    if (parsed === null) {
      const metricMatch = trimmed.match(/^([+-]?\d+(?:\.\d+)?)\s*(mm|cm|m)$/i);
      if (metricMatch) {
        const val = Number(metricMatch[1]);
        const suffix = metricMatch[2].toLowerCase();
        parsed = suffix === 'm' ? val * 1000 : suffix === 'cm' ? val * 10 : val;
      }
    }
  }

  // 4. Bare number fallback
  if (parsed === null) {
    const bare = trimmed.replace(/°$/, '').trim();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(bare)) {
      const num = Number(bare);
      if (unit === 'm') {
        parsed = num * 1000;
      } else if (unit === 'ft-in') {
        parsed = num * MM_PER_FOOT;
      } else {
        parsed = num;
      }
    }
  }

  if (parsed === null || !Number.isFinite(parsed)) {
    return {
      ok: false,
      error:
        unit === 'ft-in'
          ? `Enter a valid length (e.g. 10'6", 3.5m, or 3200mm).`
          : `Enter a valid number${unit === 'deg' ? ' in degrees' : ''}.`,
    };
  }

  if (min !== undefined && parsed < min) {
    return {
      ok: false,
      error: `Must be at least ${formatNumericValue(min, unit)}${unit === 'mm' || unit === 'm' || unit === 'deg' ? ` ${unit === 'deg' ? '°' : unit}` : ''}.`,
    };
  }
  if (max !== undefined && parsed > max) {
    return {
      ok: false,
      error: `Must be at most ${formatNumericValue(max, unit)}${unit === 'mm' || unit === 'm' || unit === 'deg' ? ` ${unit === 'deg' ? '°' : unit}` : ''}.`,
    };
  }

  return { ok: true, value: Math.round(parsed * 1000) / 1000 };
}

export interface NumericInputProps {
  id?: string;
  label: string;
  hideLabel?: boolean;
  value: number;
  onChange: (nextValue: number) => void;
  unit?: NumericUnit;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  placeholder?: string;
  hint?: string;
  className?: string;
  containerClassName?: string;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  id: providedId,
  label,
  hideLabel = false,
  value,
  onChange,
  unit = 'number',
  min,
  max,
  disabled = false,
  placeholder,
  hint,
  className,
  containerClassName,
}) => {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const msgId = `${inputId}-msg`;

  const [editState, setEditState] = useState<{ raw: string; error: string | null } | null>(null);

  const displayedValue = editState ? editState.raw : formatNumericValue(value, unit);
  const error = editState?.error ?? null;

  const unitSuffix =
    unit === 'mm'
      ? 'mm'
      : unit === 'm'
        ? 'm'
        : unit === 'ft-in'
          ? 'ft-in'
          : unit === 'deg'
            ? 'deg'
            : undefined;

  const commitValue = (nextRaw: string) => {
    const res = parseNumericUnitInput(nextRaw, unit, min, max);
    if (!res.ok) {
      setEditState({ raw: nextRaw, error: res.error });
      return;
    }
    setEditState(null);
    onChange(res.value);
  };

  return (
    <div className={cn('flex flex-col gap-1', containerClassName)}>
      <label
        htmlFor={inputId}
        className={
          hideLabel
            ? 'sr-only'
            : 'text-[11px] font-semibold tracking-wide text-[var(--ink-secondary)]'
        }
      >
        {label}
      </label>
      <div
        className={cn(
          'flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-md)] border bg-[var(--surface-card)] transition-colors focus-within:ring-2 focus-within:ring-[var(--focus-ring-color)]',
          error ? 'border-[var(--tone-danger-border)]' : 'border-[var(--border-subtle)]',
          disabled && 'opacity-50 pointer-events-none'
        )}
      >
        <input
          id={inputId}
          type="text"
          inputMode={unit === 'ft-in' ? 'text' : 'decimal'}
          value={displayedValue}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined}
          onFocus={() =>
            setEditState((prev) => prev ?? { raw: formatNumericValue(value, unit), error: null })
          }
          onChange={(e) => {
            const next = e.target.value;
            const res = parseNumericUnitInput(next, unit, min, max);
            if (res.ok) {
              setEditState({ raw: next, error: null });
              onChange(res.value);
            } else {
              setEditState({ raw: next, error: res.error });
            }
          }}
          onBlur={() => {
            if (editState) {
              commitValue(editState.raw);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitValue(displayedValue);
            } else if (e.key === 'Escape') {
              setEditState(null);
              e.currentTarget.blur();
            }
          }}
          className={cn(
            'w-full min-w-0 bg-transparent text-[12px] text-[var(--ink-primary)] vd-num-tabular placeholder:text-[var(--ink-muted)] focus:outline-none',
            className
          )}
        />
        {unitSuffix && (
          <span className="text-[10px] font-mono font-semibold text-[var(--ink-muted)] shrink-0 select-none">
            {unitSuffix}
          </span>
        )}
      </div>
      {error ? (
        <p
          id={msgId}
          role="alert"
          className="text-[11px] font-medium text-[var(--tone-danger-ink)]"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-[11px] text-[var(--ink-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
};
