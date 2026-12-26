import { AppView, ProModuleId, StudioModule } from '../types';

export interface AppRouteState {
  view: AppView;
  studioModule?: StudioModule;
  proModule?: ProModuleId;
  sharedProjectToken?: string;
}

export function isSharedProjectHash(rawHash: string): boolean {
  return rawHash.trim().startsWith('#project=');
}

const VALID_PRO_MODULES: readonly ProModuleId[] = [
  'floor-plan',
  'column-grid',
  'staircase',
  'elevation-section',
  'mep-overlay',
  'site-far',
  'boq-schedule',
];

const VALID_STUDIO_MODULES: readonly StudioModule[] = ['orthographic', 'lines', 'planometric'];

export function isProModuleId(value: string): value is ProModuleId {
  return (VALID_PRO_MODULES as readonly string[]).includes(value);
}

export function isStudioModule(value: string): value is StudioModule {
  return (VALID_STUDIO_MODULES as readonly string[]).includes(value);
}

/**
 * Parses a URL hash (e.g. `#/pro/staircase`, `#/studio/lines`, `#/dashboard`)
 * into typed application route state. Unknown routes safely fall back to landing.
 */
export function parseHashRoute(rawHash: string): AppRouteState {
  const trimmed = rawHash.trim();
  if (trimmed.startsWith('#project=')) {
    return {
      view: 'pro-studio',
      proModule: 'floor-plan',
      sharedProjectToken: trimmed,
    };
  }
  const cleaned = trimmed.replace(/^#\/?/, '').replace(/\/+$/, '').toLowerCase();
  if (!cleaned) {
    return { view: 'landing' };
  }

  const segments = cleaned.split('/').filter(Boolean);
  const root = segments[0];
  const sub = segments[1];

  if (root === 'dashboard') {
    return { view: 'dashboard' };
  }

  if (root === 'studio') {
    if (sub && isStudioModule(sub)) {
      return { view: 'studio', studioModule: sub };
    }
    return { view: 'studio', studioModule: 'orthographic' };
  }

  if (root === 'pro') {
    if (sub && isProModuleId(sub)) {
      return { view: 'pro-studio', proModule: sub };
    }
    return { view: 'pro-dashboard' };
  }

  return { view: 'landing' };
}

/**
 * Formats application state into a normalized hash path (always starting with `#/`),
 * working identically under Vercel (`/`) and GitHub Pages (`/orthoview-3d/`).
 */
export function buildHashRoute(
  view: AppView,
  studioModule: StudioModule = 'orthographic',
  proModule: ProModuleId = 'floor-plan'
): string {
  switch (view) {
    case 'dashboard':
      return '#/dashboard';
    case 'studio':
      return studioModule === 'orthographic' ? '#/studio' : `#/studio/${studioModule}`;
    case 'pro-dashboard':
      return '#/pro';
    case 'pro-studio':
      return `#/pro/${proModule}`;
    case 'landing':
    default:
      return '#/';
  }
}
