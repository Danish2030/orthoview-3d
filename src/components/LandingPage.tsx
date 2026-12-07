import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, User, Sun, Moon, Box, Compass, Building2, CheckCircle2 } from 'lucide-react';
import { SolidType, ThemeMode, UserProfile } from '../types';
import {
  AccentId,
  ACCENT_THEMES,
  getResolvedAccent,
  getSavedAccent,
  saveAccent,
} from '../utils/accentTheme';
import { APP_VERSION_TAG } from '../utils/appVersion';
import { HeroProjectionStage } from './HeroProjectionStage';

interface LandingPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: UserProfile | null;
  onOpenAuth: (context?: string) => void;
  onEnterDashboard: () => void;
  onOpenStudio: () => void;
  onOpenTheory: () => void;
  onSelectSolidAndOpen?: (type: SolidType) => void;
  accentId?: AccentId;
  onSelectAccent?: (id: AccentId) => void;
  onOpenProDashboard?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onToggleTheme,
  user,
  onOpenAuth,
  onEnterDashboard,
  onOpenStudio,
  onOpenTheory,
  onSelectSolidAndOpen,
  accentId: propAccentId,
  onSelectAccent: propOnSelectAccent,
  onOpenProDashboard,
}) => {
  const isDark = theme === 'blueprint';
  const heroRef = useRef<HTMLDivElement | null>(null);
  const coordRef = useRef<HTMLSpanElement | null>(null);

  const [internalAccentId, setInternalAccentId] = useState<AccentId>(getSavedAccent);
  const accentId = propAccentId ?? internalAccentId;

  const activeAccent = useMemo(
    () => ACCENT_THEMES.find((a) => a.id === accentId) || ACCENT_THEMES[0],
    [accentId]
  );
  const resolvedAccent = useMemo(() => getResolvedAccent(accentId, isDark), [accentId, isDark]);

  const handleSelectAccent = (id: AccentId) => {
    saveAccent(id);
    if (propOnSelectAccent) {
      propOnSelectAccent(id);
    } else {
      setInternalAccentId(id);
    }
  };

  // Zero-re-render pointer spotlight via CSS custom properties + DOM ref
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    el.style.setProperty('--spot-x', `${(rx * 100).toFixed(1)}%`);
    el.style.setProperty('--spot-y', `${(ry * 100).toFixed(1)}%`);
    if (coordRef.current) {
      coordRef.current.textContent = `X ${(rx * 420).toFixed(0)} • Y ${((1 - ry) * 297).toFixed(0)} MM`;
    }
  };

  const handleEnterClick = () => {
    if (user) {
      onEnterDashboard();
    } else {
      onOpenAuth(
        'Create a local browser profile or continue as Guest to unlock your Workspace, Question-to-CAD Solver, and saved sheets.'
      );
    }
  };

  return (
    <div
      className={`min-h-screen w-full flex flex-col justify-between select-none transition-colors duration-300 ${
        isDark ? 'bg-[#08080a] text-[#f4f4f6]' : 'bg-[#eceef0] text-[#0d0d10]'
      }`}
    >
      <div className="max-w-[1400px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 flex-1 flex flex-col justify-center">
        {/* Theme-Reactive Architectural Hero Stage */}
        <section
          ref={heroRef}
          onPointerMove={handlePointerMove}
          style={{ ['--spot-x' as string]: '50%', ['--spot-y' as string]: '38%' }}
          className={`relative min-h-[calc(100vh-2.5rem)] rounded-[28px] sm:rounded-[34px] overflow-hidden border flex flex-col justify-between gpu-layer transition-colors duration-300 ${
            isDark
              ? 'bg-[#0a0a0d] text-white border-white/10 shadow-[0_32px_90px_rgba(0,0,0,0.3)]'
              : 'bg-[#f8fafc] text-[#0d0d10] border-black/10 shadow-[0_24px_70px_rgba(15,23,42,0.09)]'
          }`}
        >
          {/* Subtle Architectural Sphere + Contour Artwork */}
          <svg
            className="absolute inset-0 w-full h-full object-cover pointer-events-none opacity-85"
            viewBox="0 0 1440 820"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="minGlow" cx="65%" cy="45%" r="58%">
                <stop
                  offset="0%"
                  stopColor={resolvedAccent.hex}
                  stopOpacity={isDark ? '0.22' : '0.12'}
                />
                <stop
                  offset="52%"
                  stopColor={isDark ? '#27272a' : '#e2e8f0'}
                  stopOpacity={isDark ? '0.16' : '0.35'}
                />
                <stop offset="100%" stopColor={isDark ? '#09090b' : '#f8fafc'} stopOpacity="1" />
              </radialGradient>
            </defs>
            <rect width="1440" height="820" fill={isDark ? '#0a0a0d' : '#f8fafc'} />
            <rect width="1440" height="820" fill="url(#minGlow)" />
            <line
              x1="0"
              y1="410"
              x2="1440"
              y2="410"
              stroke={isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.05)'}
              strokeWidth="1"
            />
            <line
              x1="720"
              y1="0"
              x2="720"
              y2="820"
              stroke={isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.05)'}
              strokeWidth="1"
            />
          </svg>

          {/* GPU Cursor Spotlight */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(560px circle at var(--spot-x) var(--spot-y), ${resolvedAccent.glow}, transparent 65%)`,
            }}
          />

          {/* Subtle A3 Corner Crop Marks */}
          <div
            className={`pointer-events-none hidden sm:block absolute top-4 left-4 w-4 h-4 border-t border-l ${isDark ? 'border-white/25' : 'border-black/20'}`}
          />
          <div
            className={`pointer-events-none hidden sm:block absolute top-4 right-4 w-4 h-4 border-t border-r ${isDark ? 'border-white/25' : 'border-black/20'}`}
          />
          <div
            className={`pointer-events-none hidden sm:block absolute bottom-4 left-4 w-4 h-4 border-b border-l ${isDark ? 'border-white/25' : 'border-black/20'}`}
          />
          <div
            className={`pointer-events-none hidden sm:block absolute bottom-4 right-4 w-4 h-4 border-b border-r ${isDark ? 'border-white/25' : 'border-black/20'}`}
          />

          {/* Top Navigation Bar */}
          <header className="relative z-10 px-5 sm:px-8 pt-5 sm:pt-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl border flex items-center justify-center ${isDark ? 'bg-white/10 border-white/20' : 'bg-black/[0.05] border-black/15'}`}
              >
                <Box className="w-4 h-4" style={{ color: resolvedAccent.hex }} />
              </div>
              <div>
                <span className="text-sm font-semibold tracking-[-0.02em] block leading-tight">
                  VectorDesk
                </span>
                <span className="text-[9px] font-cad-mono text-[var(--ink-muted)] block">
                  DUAL-STREAM CAD
                </span>
              </div>
            </div>

            <nav
              aria-label="Primary navigation"
              className={`hidden md:flex items-center gap-6 text-xs font-medium ${isDark ? 'text-white/80' : 'text-slate-700'}`}
            >
              <button
                onClick={onOpenStudio}
                className="hover:opacity-100 hover:text-current transition-colors cursor-pointer whitespace-nowrap"
              >
                3D Studio
              </button>
              {onOpenProDashboard && (
                <button
                  onClick={onOpenProDashboard}
                  className={`font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    isDark ? 'text-sky-400 hover:text-sky-300' : 'text-sky-700 hover:text-sky-900'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Builders CAD</span>
                  <span
                    className={`text-[9px] font-cad-mono uppercase px-1.5 py-0.5 rounded-full font-bold ${
                      isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-500/15 text-sky-800'
                    }`}
                  >
                    PRO
                  </span>
                </button>
              )}
              <button
                onClick={onOpenTheory}
                className="hover:text-current transition-colors cursor-pointer whitespace-nowrap"
              >
                Theory
              </button>
              <button
                onClick={handleEnterClick}
                className="hover:text-current transition-colors cursor-pointer whitespace-nowrap"
              >
                Workspace
              </button>
            </nav>

            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Accent color"
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border ${isDark ? 'bg-white/[0.07] border-white/15' : 'bg-black/[0.04] border-black/15'}`}
              >
                {ACCENT_THEMES.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    aria-label={`Select ${acc.label} accent`}
                    aria-pressed={accentId === acc.id}
                    onClick={() => handleSelectAccent(acc.id)}
                    title={acc.label}
                    className={`w-2.5 h-2.5 rounded-full ${acc.dotClass} transition-transform cursor-pointer ${
                      accentId === acc.id
                        ? isDark
                          ? 'ring-2 ring-white scale-110'
                          : 'ring-2 ring-[#0d0d10] scale-110'
                        : 'opacity-50 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                aria-label="Switch Dark or Light Mode"
                onClick={onToggleTheme}
                title="Switch Dark / Light Mode"
                className={`p-2 rounded-full border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                    : 'bg-black/[0.05] hover:bg-black/10 border-black/15 text-[#0d0d10]'
                }`}
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>

              <button
                onClick={handleEnterClick}
                className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'bg-white text-black hover:bg-zinc-200'
                    : 'bg-[#0d0d10] text-white hover:bg-zinc-800'
                }`}
              >
                {user ? (
                  <>
                    <span>Dashboard</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    <User className="w-3 h-3" />
                    <span>Create Profile</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Above-the-Fold 2-Column Hero Stage */}
          <div className="relative z-10 px-5 sm:px-8 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center my-auto">
            {/* Left Column: Headline + Value Prop + Dual Stream Cards */}
            <div className="lg:col-span-7 space-y-5">
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] font-cad-mono uppercase tracking-[0.2em] ${
                  isDark
                    ? 'bg-white/[0.07] border-white/15 text-white/75'
                    : 'bg-black/[0.04] border-black/15 text-zinc-700'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: resolvedAccent.hex }}
                />
                Browser-Native 3D &amp; 2D CAD Workbench
              </div>

              <h1 className="text-3xl sm:text-5xl xl:text-[54px] font-semibold tracking-[-0.04em] leading-[1.04]">
                Precision 3D, Orthographic &amp; Civil CAD.
              </h1>

              <p
                className={`text-sm sm:text-[15px] max-w-xl leading-relaxed ${isDark ? 'text-white/65' : 'text-zinc-600'}`}
              >
                Unite university B.Tech Engineering Graphics (First- &amp; Third-Angle projections)
                with a complete builders &amp; structural CAD workspace — live in your browser.
              </p>

              {/* Dual-Stream Entry Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                {/* Card 1: Academic Stream */}
                <div
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 group ${
                    isDark
                      ? 'bg-white/[0.05] hover:bg-white/[0.08] border-white/12'
                      : 'bg-black/[0.03] hover:bg-black/[0.05] border-black/10'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-cad-mono uppercase tracking-wider font-semibold ${isDark ? 'text-sky-400' : 'text-sky-700'}`}
                      >
                        Academic Stream
                      </span>
                      <span className="text-[10px] text-[var(--ink-muted)] font-cad-mono">
                        24EST1004-C
                      </span>
                    </div>
                    <h2 className="text-base font-semibold transition-colors">
                      B.Tech Graphics Lab
                    </h2>
                    <ul
                      className={`space-y-1 text-[11px] ${isDark ? 'text-white/65' : 'text-zinc-600'}`}
                    >
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${isDark ? 'text-sky-400' : 'text-sky-600'}`}
                        />
                        <span>First &amp; Third-Angle FV / TV / SV</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${isDark ? 'text-sky-400' : 'text-sky-600'}`}
                        />
                        <span>Live X/Y/Z Section Cuts &amp; CSG Solids</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${isDark ? 'text-sky-400' : 'text-sky-600'}`}
                        />
                        <span>Line Traces, Planometric &amp; DXF/PDF</span>
                      </li>
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onOpenStudio}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm whitespace-nowrap ${
                        isDark
                          ? 'bg-white text-black hover:bg-zinc-200'
                          : 'bg-[#0d0d10] text-white hover:bg-zinc-800'
                      }`}
                    >
                      <span>Launch Academic Studio</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={handleEnterClick}
                      className={`px-3 py-2 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                        isDark
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'bg-black/[0.06] hover:bg-black/10 text-[#0d0d10]'
                      }`}
                    >
                      {user ? 'Hub' : 'Create Profile'}
                    </button>
                  </div>
                </div>

                {/* Card 2: Professional Stream */}
                <div
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 group ${
                    isDark
                      ? 'bg-sky-500/[0.08] hover:bg-sky-500/[0.13] border-sky-400/25'
                      : 'bg-sky-500/[0.07] hover:bg-sky-500/[0.11] border-sky-600/25'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-cad-mono uppercase tracking-wider font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}
                      >
                        Professional Stream
                      </span>
                      <span
                        className={`text-[10px] font-cad-mono px-2 py-0.5 rounded-full font-bold ${
                          isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-600/15 text-sky-800'
                        }`}
                      >
                        7 PRO TOOLS
                      </span>
                    </div>
                    <h2 className="text-base font-semibold transition-colors">
                      Builders &amp; Civil CAD Hub
                    </h2>
                    <ul
                      className={`space-y-1 text-[11px] ${isDark ? 'text-white/65' : 'text-zinc-600'}`}
                    >
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                        />
                        <span>2D/3D Floor Plans &amp; 1/2/3BHK Presets</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                        />
                        <span>RCC Column Grids, Stairs &amp; Sections</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                        />
                        <span>MEP, FAR Compliance, BOQ &amp; GFC DXF</span>
                      </li>
                    </ul>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onOpenProDashboard || handleEnterClick}
                      className="px-4 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-sky-500/20 whitespace-nowrap"
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Open Pro Builders Hub</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Live Interactive 3D Hero Stage (Sleek CAD Screen Card) */}
            <div className="lg:col-span-5">
              <HeroProjectionStage
                theme={theme}
                accentHex={activeAccent.hex}
                accentGlow={activeAccent.glow}
                onLaunchSolid={onSelectSolidAndOpen}
              />
            </div>
          </div>

          {/* Quiet Minimalist Footer Bar */}
          <div
            className={`relative z-10 px-5 sm:px-8 py-3.5 border-t flex flex-wrap items-center justify-between gap-3 text-[10px] font-cad-mono ${
              isDark ? 'border-white/10 text-white/75' : 'border-black/15 text-slate-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              VECTORDESK {APP_VERSION_TAG.toUpperCase()}
            </span>
            <span ref={coordRef} className="tabular-nums">
              X 210 • Y 148 MM
            </span>
            <span>DXF (R12) • SVG • PDF • CSV • STL</span>
          </div>
        </section>
      </div>
    </div>
  );
};
