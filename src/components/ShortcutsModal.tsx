import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { ThemeMode } from '../types';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
}

const SHORTCUT_GROUPS = [
  {
    title: 'General & Command Palette',
    items: [
      { keys: ['Ctrl', 'K'], desc: 'Open Quick Command Palette (Dashboards & Pro Studio)' },
      { keys: ['Ctrl', ','], desc: 'Open Workspace Settings & Preferences (Pro)' },
      { keys: ['?'], desc: 'Open or close Keyboard Shortcuts' },
      { keys: ['Esc'], desc: 'Close active modal, command palette, or drawer' },
    ],
  },
  {
    title: 'Pro CAD Workstation Shell',
    items: [
      { keys: ['Ctrl', 'Z'], desc: 'Undo last Pro CAD change (40-step stack)' },
      { keys: ['Ctrl', 'Y'], desc: 'Redo undone change (or Ctrl + Shift + Z)' },
      { keys: ['G'], desc: 'Toggle drafting grid lines on/off' },
      { keys: ['I'], desc: 'Collapse desktop inspector or toggle mobile sheet' },
      { keys: ['1-7'], desc: 'Switch quickly between the 7 Pro engineering modules' },
      { keys: ['+', '-', '0'], desc: 'Zoom in, zoom out, or reset zoom to fit sheet' },
    ],
  },
  {
    title: '3D Viewport & Orthographic',
    items: [
      { keys: ['Left Drag'], desc: 'Orbit 3D model / Building massing freely' },
      { keys: ['Right Drag'], desc: 'Pan 3D camera across drafting table' },
      { keys: ['Scroll'], desc: 'Zoom camera / SVG viewport' },
      { keys: ['Double Click'], desc: 'Snap interactive preview orb to True Isometric' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose, theme }) => {
  const dialogRef = useFocusTrap(isOpen, onClose);
  if (!isOpen) return null;
  const isDark = theme === 'blueprint';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close shortcuts overlay"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-md border-0 p-0 cursor-default"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="VectorDesk Keyboard Shortcuts"
        tabIndex={-1}
        className={`relative z-10 w-full max-w-lg rounded-3xl glass-modal overflow-hidden shadow-2xl animate-panel-pop focus:outline-none ${
          isDark ? 'text-[#f4f4f6]' : 'text-[#0d0d10]'
        }`}
      >
        <div className="px-5 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-hex)] flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight">VectorDesk Shortcuts</h2>
              <p className="text-[11px] opacity-60">
                Fast CAD studio navigation &amp; editing controls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts modal"
            className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {SHORTCUT_GROUPS.map((grp) => (
            <div key={grp.title} className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider opacity-55 font-semibold">
                {grp.title}
              </div>
              <div className="space-y-1.5">
                {grp.items.map((item) => (
                  <div
                    key={item.desc}
                    className="px-3 py-2 rounded-2xl glass-card flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="opacity-85 leading-snug">{item.desc}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-2 py-0.5 rounded-lg border border-current/20 bg-current/10 font-mono text-[10px] font-semibold"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
