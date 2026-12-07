import React from 'react';
import {
  Building2,
  Compass,
  Columns,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Grid,
  Grid3X3,
  Home,
  Keyboard,
  Layers,
  Magnet,
  Printer,
  Redo2,
  Settings,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  Undo2,
  Box,
} from 'lucide-react';
import { ProModuleId, ProProjectState } from '../../types/pro';
import { ThemeMode } from '../../types';
import { SNAP_INTERVAL_OPTIONS, WorkspaceSettings } from '../../utils/workspaceSettings';
import { CommandPaletteItem } from '../ui';

export interface BuildProCommandsOptions {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  settings: WorkspaceSettings;
  onUpdateSettings: (updater: Partial<WorkspaceSettings>) => void;
  onOpenModule: (mod: ProModuleId) => void;
  onOpenSettings: (tab?: 'workspace' | 'gfc' | 'data') => void;
  onOpenShortcuts?: () => void;
  onBackToProHub?: () => void;
  onNavigateAcademicStudio?: () => void;
  onNavigateAcademicDashboard?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onExportDxf: () => void;
  onExportSvg: () => void;
  onExportCsv: () => void;
  onPrintSheet?: () => void;
}

const MODULE_META: Array<{ id: ProModuleId; label: string; icon: React.ReactNode; num: string }> = [
  { id: 'floor-plan', label: 'Floor Plan Studio', icon: <Home className="w-4 h-4" />, num: '1' },
  { id: 'column-grid', label: 'Column Grid & RCC', icon: <Grid className="w-4 h-4" />, num: '2' },
  {
    id: 'staircase',
    label: 'Staircase Designer',
    icon: <TrendingUp className="w-4 h-4" />,
    num: '3',
  },
  {
    id: 'elevation-section',
    label: 'Elevation & Section',
    icon: <Columns className="w-4 h-4" />,
    num: '4',
  },
  {
    id: 'mep-overlay',
    label: 'MEP & Services Overlay',
    icon: <Cpu className="w-4 h-4" />,
    num: '5',
  },
  { id: 'site-far', label: 'Site Plan & FAR', icon: <Compass className="w-4 h-4" />, num: '6' },
  {
    id: 'boq-schedule',
    label: 'BOQ & Joinery Schedule',
    icon: <FileSpreadsheet className="w-4 h-4" />,
    num: '7',
  },
];

/**
 * Generates shared Command Palette (`Ctrl/Cmd+K`) items spanning Pro modules,
 * Academic workspace navigation, workspace settings, view toggles, history, and CAD exports.
 */
export function buildProCommandPaletteItems(opts: BuildProCommandsOptions): CommandPaletteItem[] {
  const items: CommandPaletteItem[] = MODULE_META.map((m) => ({
    id: `pro-mod-${m.id}`,
    label: `Open ${m.label}`,
    category: 'Pro Modules',
    keywords: [m.id, 'studio', 'pro'],
    icon: m.icon,
    shortcut: m.num,
    onSelect: () => opts.onOpenModule(m.id),
  }));

  if (opts.onBackToProHub) {
    items.push({
      id: 'nav-pro-hub',
      label: 'Go to Pro Builders Hub & Project Gallery',
      category: 'Navigation',
      keywords: ['home', 'dashboard', 'gallery', 'projects'],
      icon: <Building2 className="w-4 h-4" />,
      onSelect: opts.onBackToProHub,
    });
  }

  if (opts.onNavigateAcademicStudio) {
    items.push({
      id: 'nav-academic-studio',
      label: 'Switch to Academic 3D Orthographic Studio',
      category: 'Navigation',
      keywords: ['academic', 'orthographic', 'engineering graphics', 'solid'],
      icon: <Box className="w-4 h-4" />,
      onSelect: opts.onNavigateAcademicStudio,
    });
  }

  if (opts.onNavigateAcademicDashboard) {
    items.push({
      id: 'nav-academic-dashboard',
      label: 'Switch to Academic Engineering Graphics Hub',
      category: 'Navigation',
      keywords: ['academic', 'dashboard', 'questions'],
      icon: <Layers className="w-4 h-4" />,
      onSelect: opts.onNavigateAcademicDashboard,
    });
  }

  if (opts.onUndo && opts.canUndo) {
    items.push({
      id: 'edit-undo',
      label: 'Undo Last Change',
      category: 'History',
      keywords: ['revert', 'back'],
      icon: <Undo2 className="w-4 h-4" />,
      shortcut: ['Ctrl', 'Z'],
      onSelect: opts.onUndo,
    });
  }

  if (opts.onRedo && opts.canRedo) {
    items.push({
      id: 'edit-redo',
      label: 'Redo Undone Change',
      category: 'History',
      keywords: ['forward'],
      icon: <Redo2 className="w-4 h-4" />,
      shortcut: ['Ctrl', 'Y'],
      onSelect: opts.onRedo,
    });
  }

  items.push(
    {
      id: 'view-toggle-theme',
      label:
        opts.theme === 'blueprint'
          ? 'Switch to Paper (Light) Theme'
          : 'Switch to Blueprint (Dark) Theme',
      category: 'View & Workspace',
      keywords: ['dark', 'light', 'contrast', 'appearance'],
      icon: <Sun className="w-4 h-4" />,
      onSelect: opts.onToggleTheme,
    },
    {
      id: 'view-toggle-units',
      label:
        opts.project.unitSystem === 'metric'
          ? 'Switch Units to Imperial (ft-in / sq.ft)'
          : 'Switch Units to Metric (mm / m²)',
      category: 'View & Workspace',
      keywords: ['metric', 'imperial', 'mm', 'feet'],
      icon: <SlidersHorizontal className="w-4 h-4" />,
      onSelect: () =>
        opts.onUpdateProject({
          ...opts.project,
          unitSystem: opts.project.unitSystem === 'metric' ? 'imperial' : 'metric',
        }),
    },
    {
      id: 'view-toggle-grid',
      label: opts.settings.gridVisible ? 'Hide Drafting Grid' : 'Show Drafting Grid',
      category: 'View & Workspace',
      keywords: ['grid', 'lines'],
      icon: <Grid3X3 className="w-4 h-4" />,
      shortcut: 'G',
      onSelect: () => opts.onUpdateSettings({ gridVisible: !opts.settings.gridVisible }),
    },
    {
      id: 'view-cycle-snap',
      label: `Cycle Snap Spacing (Currently ${opts.settings.snapMm} mm)`,
      category: 'View & Workspace',
      keywords: ['snap', 'grid'],
      icon: <Magnet className="w-4 h-4" />,
      onSelect: () => {
        const idx = SNAP_INTERVAL_OPTIONS.indexOf(opts.settings.snapMm);
        opts.onUpdateSettings({
          snapMm: SNAP_INTERVAL_OPTIONS[(idx + 1) % SNAP_INTERVAL_OPTIONS.length],
        });
      },
    },
    {
      id: 'open-settings',
      label: 'Open Workspace Settings & Preferences',
      category: 'Settings & Help',
      keywords: ['units', 'autosave', 'motion', 'backup'],
      icon: <Settings className="w-4 h-4" />,
      shortcut: ['Ctrl', ','],
      onSelect: () => opts.onOpenSettings('workspace'),
    },
    {
      id: 'open-gfc-settings',
      label: 'Edit GFC Sheet & Title Block Metadata',
      category: 'Settings & Help',
      keywords: ['title block', 'drawing number', 'client', 'revision'],
      icon: <FileText className="w-4 h-4" />,
      onSelect: () => opts.onOpenSettings('gfc'),
    }
  );

  if (opts.onOpenShortcuts) {
    items.push({
      id: 'open-shortcuts',
      label: 'Open Keyboard Shortcuts Reference',
      category: 'Settings & Help',
      keywords: ['help', 'hotkeys'],
      icon: <Keyboard className="w-4 h-4" />,
      shortcut: '?',
      onSelect: opts.onOpenShortcuts,
    });
  }

  items.push(
    {
      id: 'export-dxf',
      label: 'Export AutoCAD Vector Plan (.DXF)',
      category: 'Export',
      keywords: ['cad', 'autocad', 'download'],
      icon: <Download className="w-4 h-4" />,
      onSelect: opts.onExportDxf,
    },
    {
      id: 'export-svg',
      label: 'Export GFC Drawing Sheet (.SVG)',
      category: 'Export',
      keywords: ['vector', 'sheet', 'print'],
      icon: <FileText className="w-4 h-4" />,
      onSelect: opts.onExportSvg,
    },
    {
      id: 'export-csv',
      label: 'Export BOQ & Joinery Schedule (.CSV)',
      category: 'Export',
      keywords: ['boq', 'excel', 'quantities'],
      icon: <FileSpreadsheet className="w-4 h-4" />,
      onSelect: opts.onExportCsv,
    }
  );

  if (opts.onPrintSheet) {
    items.push({
      id: 'print-gfc',
      label: 'Print Active GFC Drawing Sheet',
      category: 'Export',
      keywords: ['pdf', 'print'],
      icon: <Printer className="w-4 h-4" />,
      onSelect: opts.onPrintSheet,
    });
  }

  return items;
}
