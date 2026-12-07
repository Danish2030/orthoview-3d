import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import { buildFloorPlanGeometry } from '../utils/floorPlanGeometry';
import { buildProjectPlanThumbnailSvg, computeProjectThumbnailData } from '../utils/proThumbnail';
import {
  buildDefaultGallery,
  createGalleryProjectFromPreset,
  deleteGalleryProject,
  duplicateGalleryProject,
  renameGalleryProject,
  switchGalleryProject,
} from '../utils/proGallery';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  applyReducedMotionPreference,
  loadWorkspaceSettings,
  sanitizeWorkspaceSettings,
  saveWorkspaceSettings,
} from '../utils/workspaceSettings';

describe('Stage 2: Pro Thumbnails, Gallery, and Workspace Settings', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.motion;
  });

  it('derives thumbnail primitives from real FloorPlanGeometry walls, slabs, doors, and columns', () => {
    const geo = buildFloorPlanGeometry(DEFAULT_PRO_PROJECT.rooms);
    const data = computeProjectThumbnailData(DEFAULT_PRO_PROJECT);

    expect(data.roomCount).toBe(DEFAULT_PRO_PROJECT.rooms.length);
    expect(data.ariaLabel).toContain(DEFAULT_PRO_PROJECT.name);
    expect(data.ariaLabel).toContain(`${DEFAULT_PRO_PROJECT.rooms.length} rooms`);

    const slabs = data.rects.filter((r) => r.kind === 'slab');
    const walls = data.rects.filter((r) => r.kind === 'wall-ext' || r.kind === 'wall-int');
    const cols = data.rects.filter((r) => r.kind === 'column');

    expect(slabs.length).toBe(geo.floorSlabs.length);
    expect(walls.length).toBe(geo.walls.length);
    expect(cols.length).toBe(DEFAULT_PRO_PROJECT.columnGrid.columns.length);
  });

  it('renders deterministic escaped SVG thumbnail markup across calls', () => {
    const hostileProj = {
      ...DEFAULT_PRO_PROJECT,
      name: '<script>alert("xss")</script> Villa',
    };
    const svgA = buildProjectPlanThumbnailSvg(hostileProj, { isDark: false });
    const svgB = buildProjectPlanThumbnailSvg(hostileProj, { isDark: false });

    expect(svgA).toBe(svgB);
    expect(svgA).toContain('role="img"');
    expect(svgA).not.toContain('<script>');
    expect(svgA).toContain('&lt;script&gt;');
  });

  it('supports gallery create, duplicate, rename, switch, and safe delete without dropping the final project', () => {
    const initial = buildDefaultGallery(DEFAULT_PRO_PROJECT);
    expect(initial.projects.length).toBeGreaterThanOrEqual(3);

    const created = createGalleryProjectFromPreset(
      initial,
      DEFAULT_PRO_PROJECT,
      'commercial-shop',
      'Market Shopfront'
    );
    expect(created.activeProject.name).toBe('Market Shopfront');
    expect(created.gallery.projects.some((p) => p.id === created.activeProject.id)).toBe(true);

    const dup = duplicateGalleryProject(created.gallery, created.activeProject.id);
    expect(dup).not.toBeNull();
    expect(dup!.activeProject.name).toBe('Market Shopfront (Copy)');

    const renamed = renameGalleryProject(dup!.gallery, dup!.activeProject.id, 'Main Annex');
    expect(renamed.updatedProject?.name).toBe('Main Annex');

    const switched = switchGalleryProject(renamed.gallery, DEFAULT_PRO_PROJECT.id);
    expect(switched?.activeProject.id).toBe(DEFAULT_PRO_PROJECT.id);

    // Delete newly added entries down to 1 and verify final deletion is blocked
    let g = renamed.gallery;
    while (g.projects.length > 1) {
      const target = g.projects[g.projects.length - 1];
      const next = deleteGalleryProject(g, target.id);
      expect(next).not.toBeNull();
      g = next!.gallery;
    }
    expect(g.projects.length).toBe(1);
    expect(deleteGalleryProject(g, g.projects[0].id)).toBeNull();
  });

  it('sanitizes, persists, and applies workspace settings & reduced-motion override', () => {
    const sanitized = sanitizeWorkspaceSettings({
      gridVisible: false,
      snapMm: 999,
      autosaveEnabled: false,
      reducedMotion: 'reduce',
      renderQuality: 'high',
      drawingScale: '1:50',
    });

    expect(sanitized).toEqual({
      gridVisible: false,
      snapMm: DEFAULT_WORKSPACE_SETTINGS.snapMm,
      autosaveEnabled: false,
      reducedMotion: 'reduce',
      renderQuality: 'high',
      renderMode: 'technical',
      drawingScale: '1:50',
    });

    const withRealistic = sanitizeWorkspaceSettings({ ...sanitized, renderMode: 'realistic' });
    expect(withRealistic.renderMode).toBe('realistic');

    expect(saveWorkspaceSettings(sanitized)).toBe(true);
    expect(loadWorkspaceSettings()).toEqual(sanitized);

    applyReducedMotionPreference('reduce');
    expect(document.documentElement.dataset.motion).toBe('reduce');
    applyReducedMotionPreference('system');
    expect(document.documentElement.dataset.motion).toBeUndefined();
  });
});
