import React, { useId, useRef, useState } from 'react';
import { Check, Download, RotateCcw, Save, Sun, Moon, Upload } from 'lucide-react';
import { ProProjectState, sanitizeProProject } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId, ACCENT_THEMES } from '../../utils/accentTheme';
import {
  DRAWING_SCALE_OPTIONS,
  DrawingScaleOption,
  ReducedMotionPref,
  RenderQualityPref,
  SNAP_INTERVAL_OPTIONS,
  SnapIntervalMm,
  WorkspaceSettings,
} from '../../utils/workspaceSettings';
import type { ProSaveStatus } from '../../hooks/useProProjectState';
import { ProSaveStatusBadge } from './ProSaveStatusBadge';
import { Button, Input, Modal, Select, Tabs } from '../ui';
import { ToastItem } from '../ToastHost';

export type ProSettingsTab = 'workspace' | 'gfc' | 'data';

export interface ProSettingsModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: ProSettingsTab;
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  accentId: AccentId;
  onSelectAccent: (id: AccentId) => void;
  settings: WorkspaceSettings;
  onUpdateSettings: (updater: Partial<WorkspaceSettings>) => void;
  onResetSettings: () => void;
  saveStatus?: ProSaveStatus;
  onFlushSave?: () => void;
  onDownloadBackup?: () => void;
  onRequestResetProject?: () => void;
  onToast?: (toast: Omit<ToastItem, 'id'>) => void;
}

/**
 * Unified Pro Workspace Settings, GFC Title Block & Storage Backup/Restore modal (`S2-03`).
 */
export const ProSettingsModal: React.FC<ProSettingsModalProps> = ({
  open,
  onClose,
  initialTab = 'workspace',
  project,
  onUpdateProject,
  theme,
  onToggleTheme,
  accentId,
  onSelectAccent,
  settings,
  onUpdateSettings,
  onResetSettings,
  saveStatus = 'saved',
  onFlushSave,
  onDownloadBackup,
  onRequestResetProject,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<ProSettingsTab>(initialTab);
  const gfcId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDark = theme === 'blueprint';

  const latestRevision =
    project.gfcMeta.revisions[project.gfcMeta.revisions.length - 1]?.rev || 'R2';

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      let candidate: unknown = parsed;
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (obj.storage && typeof obj.storage === 'object') {
          const storageObj = obj.storage as Record<string, unknown>;
          const proBundle = storageObj['vectordesk-pro-project'];
          if (proBundle && typeof proBundle === 'object' && 'data' in proBundle) {
            candidate = (proBundle as { data: unknown }).data;
          } else if (proBundle) {
            candidate = proBundle;
          }
        } else if ('__vdSchema' in obj && 'data' in obj) {
          candidate = obj.data;
        }
      }
      if (!candidate || typeof candidate !== 'object' || !('rooms' in candidate)) {
        onToast?.({
          title: 'Invalid project backup JSON',
          detail: 'Expected a VectorDesk Pro project or full storage backup file.',
          tone: 'warning',
        });
        return;
      }
      const clean = sanitizeProProject(candidate);
      onUpdateProject(clean);
      onToast?.({
        title: 'Project restored from JSON',
        detail: `${clean.name} (${clean.rooms.length} rooms)`,
        tone: 'success',
      });
    } catch (err) {
      onToast?.({
        title: 'Could not read JSON backup',
        detail: err instanceof Error ? err.message : String(err),
        tone: 'warning',
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Workspace Settings & Sheet Setup"
      subtitle="Preferences, GFC drawing title block, and JSON backup management"
      size="lg"
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          <Check className="w-3.5 h-3.5" />
          <span>Save &amp; Close</span>
        </Button>
      }
    >
      <div className="space-y-4">
        <Tabs
          ariaLabel="Settings sections"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'workspace', label: 'Workspace & Preferences' },
            { id: 'gfc', label: 'GFC Title Block' },
            { id: 'data', label: 'Backup & Restore' },
          ]}
        />

        {activeTab === 'workspace' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Units */}
            <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2">
              <div className="font-semibold text-[var(--ink-primary)]">Measurement Units</div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Applied across Floor Plan dimensions, Site &amp; FAR, and BOQ exports.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant={project.unitSystem === 'metric' ? 'primary' : 'secondary'}
                  onClick={() => onUpdateProject({ ...project, unitSystem: 'metric' })}
                >
                  Metric (mm / m²)
                </Button>
                <Button
                  size="sm"
                  variant={project.unitSystem === 'imperial' ? 'primary' : 'secondary'}
                  onClick={() => onUpdateProject({ ...project, unitSystem: 'imperial' })}
                >
                  Imperial (ft-in / sq.ft)
                </Button>
              </div>
            </div>

            {/* Theme & Accent */}
            <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--ink-primary)]">Theme &amp; Accent</span>
                <Button size="xs" variant="secondary" onClick={onToggleTheme}>
                  {isDark ? (
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                  <span>{isDark ? 'Blueprint Dark' : 'Paper Light'}</span>
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {ACCENT_THEMES.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    aria-label={`Select ${acc.label} accent`}
                    aria-pressed={accentId === acc.id}
                    onClick={() => onSelectAccent(acc.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer vd-focus-ring ${
                      accentId === acc.id
                        ? 'border-[var(--accent-hex)] bg-[var(--accent-soft)] text-[var(--ink-primary)] font-semibold'
                        : 'border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${acc.dotClass}`} />
                    <span>{acc.label.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Drafting Grid & Snap */}
            <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ink-primary)]">
                  Drafting Grid &amp; Snap
                </span>
                <Button
                  size="xs"
                  variant={settings.gridVisible ? 'primary' : 'secondary'}
                  aria-pressed={settings.gridVisible}
                  onClick={() => onUpdateSettings({ gridVisible: !settings.gridVisible })}
                >
                  Grid: {settings.gridVisible ? 'Visible' : 'Hidden'}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Select
                  label="Snap Interval"
                  value={String(settings.snapMm)}
                  onChange={(val) => onUpdateSettings({ snapMm: Number(val) as SnapIntervalMm })}
                  options={SNAP_INTERVAL_OPTIONS.map((v) => ({
                    value: String(v),
                    label: `${v} mm`,
                  }))}
                />
                <Select
                  label="Default Scale"
                  value={settings.drawingScale}
                  onChange={(val) => onUpdateSettings({ drawingScale: val as DrawingScaleOption })}
                  options={DRAWING_SCALE_OPTIONS.map((s) => ({ value: s, label: s }))}
                />
              </div>
            </div>

            {/* Autosave */}
            <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--ink-primary)]">Autosave &amp; Sync</span>
                <ProSaveStatusBadge saveStatus={saveStatus} isDark={isDark} />
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Debounced ~300 ms persistence into local browser storage with pre-upgrade recovery
                snapshots.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  size="xs"
                  variant={settings.autosaveEnabled ? 'primary' : 'secondary'}
                  aria-pressed={settings.autosaveEnabled}
                  onClick={() => onUpdateSettings({ autosaveEnabled: !settings.autosaveEnabled })}
                >
                  Autosave: {settings.autosaveEnabled ? 'On' : 'Paused'}
                </Button>
                {onFlushSave && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      onFlushSave();
                      onToast?.({ title: 'Project saved locally', tone: 'success' });
                    }}
                  >
                    <Save className="w-3 h-3" />
                    <span>Save Now</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Motion & Render Tier Preference */}
            <Select
              label="Reduced Motion Preference"
              value={settings.reducedMotion}
              onChange={(val) => onUpdateSettings({ reducedMotion: val as ReducedMotionPref })}
              options={[
                { value: 'system', label: 'Follow OS / System setting' },
                { value: 'reduce', label: 'Reduce Motion (Minimize transitions)' },
                { value: 'full', label: 'Full UI Motion' },
              ]}
            />

            <Select
              label="3D Viewport Render Tier (Stage 3+ Ready)"
              value={settings.renderQuality}
              onChange={(val) => onUpdateSettings({ renderQuality: val as RenderQualityPref })}
              options={[
                { value: 'auto', label: 'Auto (Recommended hardware tier)' },
                { value: 'low', label: 'Low (Battery saver)' },
                { value: 'medium', label: 'Medium (Integrated GPU)' },
                { value: 'high', label: 'High (Desktop GPU)' },
              ]}
            />
          </div>
        )}

        {activeTab === 'gfc' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <Input
              id={`${gfcId}-title`}
              label="Project Title"
              value={project.gfcMeta.projectTitle}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, projectTitle: e.target.value },
                })
              }
            />
            <Input
              id={`${gfcId}-dwgno`}
              label="Drawing Number"
              value={project.gfcMeta.drawingNo}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, drawingNo: e.target.value },
                })
              }
            />
            <Input
              id={`${gfcId}-client`}
              label="Client Name"
              value={project.gfcMeta.clientName}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, clientName: e.target.value },
                })
              }
            />
            <Input
              id={`${gfcId}-arch`}
              label="Architect / Engineer"
              value={project.gfcMeta.architectName}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, architectName: e.target.value },
                })
              }
            />
            <Input
              id={`${gfcId}-builder`}
              label="Contractor / Builder"
              value={project.gfcMeta.contractorName}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, contractorName: e.target.value },
                })
              }
            />
            <Select
              id={`${gfcId}-size`}
              label="Sheet Size"
              value={project.gfcMeta.sheetSize}
              onChange={(val) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, sheetSize: val as 'A1' | 'A2' | 'A3' },
                })
              }
              options={[
                { value: 'A1', label: 'ISO A1 (841 × 594 mm)' },
                { value: 'A2', label: 'ISO A2 (594 × 420 mm)' },
                { value: 'A3', label: 'ISO A3 (420 × 297 mm)' },
              ]}
            />
            <Input
              id={`${gfcId}-rev`}
              label="Revision Tag"
              value={latestRevision}
              onChange={(e) => {
                const revs = [...project.gfcMeta.revisions];
                if (revs.length > 0) {
                  revs[revs.length - 1] = { ...revs[revs.length - 1], rev: e.target.value };
                } else {
                  revs.push({
                    rev: e.target.value,
                    date: new Date().toLocaleDateString('en-GB'),
                    description: 'GFC Release',
                    status: 'GFC',
                  });
                }
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, revisions: revs },
                });
              }}
            />
            <Input
              id={`${gfcId}-north`}
              label="North Rotation (°)"
              type="number"
              value={String(project.gfcMeta.northAngle)}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  gfcMeta: { ...project.gfcMeta, northAngle: Number(e.target.value) || 0 },
                })
              }
              className="font-cad-mono"
            />
          </div>
        )}

        {activeTab === 'data' && (
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
              <div className="font-semibold text-[var(--ink-primary)]">
                Export &amp; Restore Local Project JSON
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Download your full local workspace snapshot (active project, gallery, recovery
                backups, and preferences) or import an exported JSON backup safely through schema
                sanitization.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onDownloadBackup && (
                  <Button size="sm" variant="primary" onClick={onDownloadBackup}>
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Backup JSON</span>
                  </Button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  aria-label="Import project JSON backup file"
                  onChange={handleImportJsonFile}
                  className="hidden"
                />
                <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Restore from JSON</span>
                </Button>
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-[var(--tone-warning-border)] bg-[var(--tone-warning-bg)] space-y-2">
              <div className="font-semibold text-[var(--tone-warning-ink)]">
                Reset Preferences or Project Defaults
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    onResetSettings();
                    onToast?.({
                      title: 'Workspace preferences restored to defaults',
                      tone: 'info',
                    });
                  }}
                >
                  Reset UI Settings
                </Button>
                {onRequestResetProject && (
                  <Button
                    size="xs"
                    variant="danger"
                    onClick={() => {
                      onClose();
                      onRequestResetProject();
                    }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Active Project</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
