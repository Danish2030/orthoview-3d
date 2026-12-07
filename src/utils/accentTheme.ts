import { readStorageString, STORAGE_KEYS, writeStorageString } from './storage';

export type AccentId = 'mono' | 'cyan' | 'emerald' | 'amber';

export interface AccentConfig {
  id: AccentId;
  label: string;
  hex: string;
  lightHex: string;
  lightTextHex: string;
  glow: string;
  lightGlow: string;
  soft: string;
  lightSoft: string;
  dotClass: string;
}

export const ACCENT_THEMES: AccentConfig[] = [
  {
    id: 'mono',
    label: 'Pure Mono',
    hex: '#f4f4f6',
    lightHex: '#0d0d10',
    lightTextHex: '#0d0d10',
    glow: 'rgba(244, 244, 246, 0.22)',
    lightGlow: 'rgba(13, 13, 16, 0.16)',
    soft: 'rgba(244, 244, 246, 0.10)',
    lightSoft: 'rgba(13, 13, 16, 0.08)',
    dotClass: 'bg-zinc-400',
  },
  {
    id: 'cyan',
    label: 'Blueprint Cyan',
    hex: '#38bdf8',
    lightHex: '#0369a1',
    lightTextHex: '#0369a1',
    glow: 'rgba(56, 189, 248, 0.28)',
    lightGlow: 'rgba(3, 105, 161, 0.22)',
    soft: 'rgba(56, 189, 248, 0.14)',
    lightSoft: 'rgba(3, 105, 161, 0.11)',
    dotClass: 'bg-sky-400',
  },
  {
    id: 'emerald',
    label: 'AutoCAD Emerald',
    hex: '#34d399',
    lightHex: '#047857',
    lightTextHex: '#047857',
    glow: 'rgba(52, 211, 153, 0.28)',
    lightGlow: 'rgba(4, 120, 87, 0.22)',
    soft: 'rgba(52, 211, 153, 0.14)',
    lightSoft: 'rgba(4, 120, 87, 0.11)',
    dotClass: 'bg-emerald-400',
  },
  {
    id: 'amber',
    label: 'Amber Technical',
    hex: '#fbbf24',
    lightHex: '#b45309',
    lightTextHex: '#92400e',
    glow: 'rgba(251, 191, 36, 0.28)',
    lightGlow: 'rgba(180, 83, 9, 0.22)',
    soft: 'rgba(251, 191, 36, 0.14)',
    lightSoft: 'rgba(180, 83, 9, 0.11)',
    dotClass: 'bg-amber-400',
  },
];

export function getSavedAccent(): AccentId {
  const saved = readStorageString(STORAGE_KEYS.ACCENT, 'mono') as AccentId;
  return ACCENT_THEMES.some((a) => a.id === saved) ? saved : 'mono';
}

export function saveAccent(id: AccentId): void {
  writeStorageString(STORAGE_KEYS.ACCENT, id);
}

export function getAccentConfig(id: AccentId): AccentConfig {
  return ACCENT_THEMES.find((a) => a.id === id) || ACCENT_THEMES[0];
}

export function getResolvedAccent(
  id: AccentId,
  isDark: boolean
): {
  hex: string;
  ink: string;
  glow: string;
  soft: string;
  onAccent: string;
} {
  const cfg = getAccentConfig(id);
  if (isDark) {
    return {
      hex: cfg.hex,
      ink: cfg.hex,
      glow: cfg.glow,
      soft: cfg.soft,
      onAccent: '#09090b',
    };
  }
  return {
    hex: cfg.lightHex,
    ink: cfg.lightTextHex,
    glow: cfg.lightGlow,
    soft: cfg.lightSoft,
    onAccent: '#ffffff',
  };
}
