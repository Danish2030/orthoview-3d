export type AccentId = 'mono' | 'cyan' | 'emerald' | 'amber';

export interface AccentConfig {
  id: AccentId;
  label: string;
  hex: string;
  lightHex: string;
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
    lightHex: '#0284c7',
    glow: 'rgba(56, 189, 248, 0.28)',
    lightGlow: 'rgba(2, 132, 199, 0.22)',
    soft: 'rgba(56, 189, 248, 0.14)',
    lightSoft: 'rgba(2, 132, 199, 0.11)',
    dotClass: 'bg-sky-400',
  },
  {
    id: 'emerald',
    label: 'AutoCAD Emerald',
    hex: '#34d399',
    lightHex: '#059669',
    glow: 'rgba(52, 211, 153, 0.28)',
    lightGlow: 'rgba(5, 150, 105, 0.22)',
    soft: 'rgba(52, 211, 153, 0.14)',
    lightSoft: 'rgba(5, 150, 105, 0.11)',
    dotClass: 'bg-emerald-400',
  },
  {
    id: 'amber',
    label: 'Amber Technical',
    hex: '#fbbf24',
    lightHex: '#d97706',
    glow: 'rgba(251, 191, 36, 0.28)',
    lightGlow: 'rgba(217, 119, 6, 0.22)',
    soft: 'rgba(251, 191, 36, 0.14)',
    lightSoft: 'rgba(217, 119, 6, 0.11)',
    dotClass: 'bg-amber-400',
  },
];

export function getSavedAccent(): AccentId {
  try {
    const saved = localStorage.getItem('orthoview-accent') as AccentId | null;
    if (saved && ACCENT_THEMES.some((a) => a.id === saved)) {
      return saved;
    }
  } catch {
    // fallback
  }
  return 'mono';
}

export function saveAccent(id: AccentId): void {
  try {
    localStorage.setItem('orthoview-accent', id);
  } catch {
    // ignore
  }
}

export function getAccentConfig(id: AccentId): AccentConfig {
  return ACCENT_THEMES.find((a) => a.id === id) || ACCENT_THEMES[0];
}

export function getResolvedAccent(id: AccentId, isDark: boolean): {
  hex: string;
  glow: string;
  soft: string;
  onAccent: string;
} {
  const cfg = getAccentConfig(id);
  if (isDark) {
    return {
      hex: cfg.hex,
      glow: cfg.glow,
      soft: cfg.soft,
      onAccent: '#09090b',
    };
  }
  return {
    hex: cfg.lightHex,
    glow: cfg.lightGlow,
    soft: cfg.lightSoft,
    onAccent: '#ffffff',
  };
}
