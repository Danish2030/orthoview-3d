import React, { useState } from 'react';
import '../styles/fonts-mono.css';
import {
  Download,
  BookOpen,
  Sun,
  Moon,
  Box,
  Sparkles,
  Share2,
  Check,
  Github,
  Wand2,
  LayoutDashboard,
  User,
  Ruler,
  Layers,
  HelpCircle,
  Undo2,
  Redo2,
} from 'lucide-react';
import { SolidDimensions, StudioModule, ThemeMode, UserProfile } from '../types';
import { AccentId, ACCENT_THEMES } from '../utils/accentTheme';
import { APP_VERSION_TAG } from '../utils/appVersion';

interface HeaderProps {
  activeModule: StudioModule;
  onSelectModule: (mod: StudioModule) => void;
  solidName: string;
  dimensions: SolidDimensions;
  theme: ThemeMode;
  user: UserProfile | null;
  accentId: AccentId;
  onSelectAccent: (id: AccentId) => void;
  onBackToDashboard: () => void;
  onGoHome: () => void;
  onToggleTheme: () => void;
  onOpenTheory: () => void;
  onOpenQuiz: () => void;
  onOpenSolver: () => void;
  onExportSheet: () => void;
  onOpenShortcuts?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  isExporting: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeModule,
  onSelectModule,
  solidName,
  dimensions,
  theme,
  user,
  accentId,
  onSelectAccent,
  onBackToDashboard,
  onGoHome,
  onToggleTheme,
  onOpenTheory,
  onOpenQuiz,
  onOpenSolver,
  onExportSheet,
  onOpenShortcuts,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  isExporting,
}) => {
  const isDark = theme === 'blueprint';
  const [copied, setCopied] = useState(false);

  const handleShareLink = () => {
    const shareUrl =
      window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
        ? 'https://danish2030.github.io/orthoview-3d/'
        : window.location.href;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2200);
        })
        .catch(() => {
          prompt('Copy live application link:', shareUrl);
        });
    } else {
      prompt('Copy live application link:', shareUrl);
    }
  };

  return (
    <header
      className={`h-14 px-3 sm:px-4 border-b glass-panel flex items-center justify-between gap-2 select-none transition-all duration-300 z-40 shrink-0 ${
        isDark ? 'text-[#f4f4f6]' : 'text-[#0d0d10]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="px-2.5 sm:px-3 py-1.5 rounded-full glass-pill text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 vd-focus-ring"
        >
          {user ? <LayoutDashboard className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
          <span className="sm:hidden sr-only">{user ? 'Dashboard' : 'Create Profile'}</span>
          <span className="hidden sm:inline">{user ? 'Dashboard' : 'Create Profile'}</span>
        </button>

        <button
          type="button"
          onClick={onGoHome}
          className="hidden xl:flex items-center gap-2 cursor-pointer shrink-0 vd-focus-ring"
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
              isDark ? 'bg-white text-black' : 'bg-[#0d0d10] text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
          </div>
          <div className="flex flex-col text-left">
            <span className="font-semibold text-xs tracking-[-0.02em] leading-tight">
              VectorDesk
            </span>
            <span className="text-[9px] opacity-50 font-mono">{APP_VERSION_TAG}</span>
          </div>
        </button>

        {/* Module Switcher */}
        <div
          className={`flex items-center p-0.5 rounded-full border text-[11px] font-medium shrink-0 ${
            isDark ? 'bg-white/[0.04] border-white/10' : 'bg-black/[0.04] border-black/10'
          }`}
        >
          <button
            type="button"
            aria-label="Solids module"
            aria-pressed={activeModule === 'orthographic'}
            onClick={() => onSelectModule('orthographic')}
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
              activeModule === 'orthographic'
                ? 'glass-pill-active font-semibold'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Solids</span>
          </button>
          <button
            type="button"
            aria-label="Lines module"
            aria-pressed={activeModule === 'lines'}
            onClick={() => onSelectModule('lines')}
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
              activeModule === 'lines'
                ? 'glass-pill-active font-semibold'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Lines</span>
          </button>
          <button
            type="button"
            aria-label="Planometric module"
            aria-pressed={activeModule === 'planometric'}
            onClick={() => onSelectModule('planometric')}
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all cursor-pointer vd-focus-ring ${
              activeModule === 'planometric'
                ? 'glass-pill-active font-semibold'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Planometric</span>
          </button>
        </div>

        {activeModule === 'orthographic' && (
          <div className="hidden 2xl:flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-xs min-w-0">
            <span className="font-medium truncate max-w-[150px]">{solidName}</span>
            <span className="opacity-35">•</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
              {dimensions.length}×{dimensions.width}×{dimensions.height} mm
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSolver}
          className="px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-full glass-pill-active flex items-center gap-1.5 transition-all cursor-pointer vd-focus-ring"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span className="sm:hidden sr-only">Exam Bank &amp; Solver</span>
          <span className="hidden sm:inline">Exam Bank &amp; Solver</span>
        </button>

        <button
          onClick={onOpenTheory}
          className="hidden lg:flex px-2.5 py-1.5 text-xs font-medium rounded-full glass-pill items-center gap-1.5 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 opacity-80" />
          <span>Theory</span>
        </button>

        <button
          onClick={onOpenQuiz}
          className="hidden lg:flex px-2.5 py-1.5 text-xs font-medium rounded-full glass-pill items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 opacity-80" />
          <span>Quiz</span>
        </button>

        {/* Liquid-Glass Accent Switcher */}
        <div
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full glass-pill"
          title="Liquid-Glass Accent Theme"
        >
          {ACCENT_THEMES.map((acc) => (
            <button
              key={acc.id}
              type="button"
              aria-label={`Select ${acc.label} accent`}
              aria-pressed={accentId === acc.id}
              onClick={() => onSelectAccent(acc.id)}
              title={`Accent: ${acc.label}`}
              className={`w-3 h-3 rounded-full transition-all cursor-pointer vd-focus-ring ${acc.dotClass} ${
                accentId === acc.id
                  ? 'ring-2 ring-offset-1 ring-current scale-110'
                  : 'opacity-45 hover:opacity-100'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          aria-label="Switch Dark or Light Mode"
          onClick={onToggleTheme}
          title="Switch Dark / Light Mode"
          className="p-2 rounded-full glass-pill cursor-pointer vd-focus-ring"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {onOpenShortcuts && (
          <button
            type="button"
            aria-label="Keyboard Shortcuts"
            onClick={onOpenShortcuts}
            title="Keyboard Shortcuts (?)"
            className="hidden md:flex p-2 rounded-full glass-pill items-center justify-center cursor-pointer vd-focus-ring"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        )}

        {(onUndo || onRedo) && (
          <div className="hidden md:flex items-center p-0.5 rounded-full glass-pill gap-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-1.5 rounded-full hover:bg-current/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="p-1.5 rounded-full hover:bg-current/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          aria-label="Copy Live Link"
          onClick={handleShareLink}
          title="Copy Live Link"
          className="hidden xl:flex p-2 rounded-full glass-pill items-center justify-center cursor-pointer vd-focus-ring"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Share2 className="w-3.5 h-3.5" />
          )}
        </button>

        <a
          href="https://github.com/Danish2030/orthoview-3d"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View VectorDesk repository on GitHub"
          title="View on GitHub"
          className="hidden 2xl:flex p-2 rounded-full glass-pill items-center justify-center vd-focus-ring"
        >
          <Github className="w-3.5 h-3.5" />
        </a>

        {activeModule === 'orthographic' && (
          <button
            type="button"
            onClick={onExportSheet}
            disabled={isExporting}
            className={`px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded-full flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer vd-focus-ring ${
              isDark
                ? 'bg-white text-black hover:bg-zinc-200'
                : 'bg-[#0d0d10] text-white hover:bg-zinc-800'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="sm:hidden sr-only">
              {isExporting ? 'Exporting...' : 'Export / DWG'}
            </span>
            <span className="hidden sm:inline">
              {isExporting ? 'Exporting...' : 'Export / DWG'}
            </span>
          </button>
        )}
      </div>
    </header>
  );
};
