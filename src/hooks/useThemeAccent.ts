import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeMode } from '../types';
import { AccentId, getResolvedAccent, getSavedAccent, saveAccent } from '../utils/accentTheme';
import { readStorageString, STORAGE_KEYS, writeStorageString } from '../utils/storage';

export function useThemeAccent(onQuotaExceeded?: (key: string) => void) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = readStorageString(STORAGE_KEYS.THEME, 'paper');
    return saved === 'blueprint' ? 'blueprint' : 'paper';
  });

  const [accentId, setAccentId] = useState<AccentId>(getSavedAccent);
  const isDark = theme === 'blueprint';
  const resolvedAccent = useMemo(() => getResolvedAccent(accentId, isDark), [accentId, isDark]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.dataset.theme = theme;
    root.dataset.accent = accentId;
    writeStorageString(STORAGE_KEYS.THEME, theme, onQuotaExceeded);
  }, [theme, isDark, accentId, onQuotaExceeded]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'blueprint' ? 'paper' : 'blueprint'));
  }, []);

  const selectAccent = useCallback((id: AccentId) => {
    setAccentId(id);
    saveAccent(id);
  }, []);

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
    accentId,
    resolvedAccent,
    selectAccent,
  };
}
