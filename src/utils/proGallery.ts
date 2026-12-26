import { DEFAULT_PRO_PROJECT, ProProjectState, sanitizeProProject } from '../types/pro';
import { applyStarterPreset, ProPresetId } from './proPresets';
import { readStorageJson, STORAGE_KEYS, writeStorageJson } from './storage';

export interface ProGalleryEntry {
  id: string;
  name: string;
  updatedAt: string;
  project: ProProjectState;
}

export interface ProGalleryState {
  activeProjectId: string;
  projects: ProGalleryEntry[];
}

function buildPresetSeedProject(
  base: ProProjectState,
  presetId: ProPresetId,
  id: string,
  title: string
): ProProjectState {
  const applied = applyStarterPreset(base, presetId);
  return {
    ...applied,
    id,
    name: title,
    gfcMeta: {
      ...applied.gfcMeta,
      projectTitle: title,
    },
  };
}

function createEntry(project: ProProjectState, updatedAt?: string): ProGalleryEntry {
  return {
    id: project.id,
    name: project.name,
    updatedAt: updatedAt || new Date().toISOString().slice(0, 10),
    project,
  };
}

function sanitizeGalleryState(
  raw: unknown,
  activeProject: ProProjectState,
  skipSync = false
): ProGalleryState {
  if (!raw || typeof raw !== 'object') {
    return buildDefaultGallery(skipSync ? DEFAULT_PRO_PROJECT : activeProject);
  }
  const obj = raw as Record<string, unknown>;
  const rawList = Array.isArray(obj.projects) ? obj.projects : [];
  const seen = new Set<string>();
  const entries: ProGalleryEntry[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const sanitizedProj = sanitizeProProject(rec.project);
    const id =
      typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 80) : sanitizedProj.id;
    if (seen.has(id)) continue;
    seen.add(id);
    const name =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim().slice(0, 120)
        : sanitizedProj.name;
    const updatedAt =
      typeof rec.updatedAt === 'string' && rec.updatedAt.trim()
        ? rec.updatedAt.trim().slice(0, 32)
        : new Date().toISOString().slice(0, 10);
    entries.push({
      id,
      name,
      updatedAt,
      project: { ...sanitizedProj, id, name },
    });
  }

  if (entries.length === 0) {
    return buildDefaultGallery(skipSync ? DEFAULT_PRO_PROJECT : activeProject);
  }

  if (skipSync) {
    const preservedActiveId =
      typeof obj.activeProjectId === 'string' && seen.has(obj.activeProjectId)
        ? obj.activeProjectId
        : entries[0].id;
    return {
      activeProjectId: preservedActiveId,
      projects: entries,
    };
  }

  const hasActive = entries.some((e) => e.id === activeProject.id);
  const synced = hasActive
    ? entries.map((e) => (e.id === activeProject.id ? createEntry(activeProject, e.updatedAt) : e))
    : [createEntry(activeProject), ...entries];

  return {
    activeProjectId: activeProject.id,
    projects: synced,
  };
}

/**
 * Seeds a cohesive initial gallery containing the active project plus starter architectural samples
 * without mutating `vectordesk-pro-project`.
 */
export function buildDefaultGallery(activeProject: ProProjectState): ProGalleryState {
  const entries: ProGalleryEntry[] = [createEntry(activeProject)];
  if (activeProject.id !== 'sample-1bhk-compact') {
    entries.push(
      createEntry(
        buildPresetSeedProject(
          DEFAULT_PRO_PROJECT,
          '1bhk-compact',
          'sample-1bhk-compact',
          'Courtyard 1BHK Compact'
        )
      )
    );
  }
  if (activeProject.id !== 'sample-3bhk-duplex') {
    entries.push(
      createEntry(
        buildPresetSeedProject(
          DEFAULT_PRO_PROJECT,
          '3bhk-duplex',
          'sample-3bhk-duplex',
          'Parkside 3BHK Duplex (G+1)'
        )
      )
    );
  }
  return {
    activeProjectId: activeProject.id,
    projects: entries,
  };
}

/**
 * Loads the persisted Pro project gallery, synchronized cleanly with the current active project.
 */
export function loadProGallery(
  activeProject: ProProjectState,
  options?: { skipSync?: boolean }
): ProGalleryState {
  const skipSync = Boolean(options?.skipSync);
  return readStorageJson<ProGalleryState>(
    STORAGE_KEYS.PRO_GALLERY,
    buildDefaultGallery(skipSync ? DEFAULT_PRO_PROJECT : activeProject),
    {
      validate: (raw) => sanitizeGalleryState(raw, activeProject, skipSync),
    }
  );
}

/**
 * Saves the Pro gallery registry cleanly without altering single-project backup contracts.
 */
export function saveProGallery(
  gallery: ProGalleryState,
  onQuotaExceeded?: (key: string) => void
): boolean {
  return writeStorageJson(STORAGE_KEYS.PRO_GALLERY, gallery, {
    wrapSchemaVersion: true,
    onQuotaExceeded,
  });
}

/**
 * Keeps the active project's gallery snapshot synchronized when edits occur in studios or rename inputs.
 */
export function syncActiveProjectInGallery(
  gallery: ProGalleryState,
  activeProject: ProProjectState
): ProGalleryState {
  const today = new Date().toISOString().slice(0, 10);
  const exists = gallery.projects.some((p) => p.id === activeProject.id);
  const nextProjects = exists
    ? gallery.projects.map((p) =>
        p.id === activeProject.id
          ? {
              id: activeProject.id,
              name: activeProject.name,
              updatedAt: today,
              project: activeProject,
            }
          : p
      )
    : [
        {
          id: activeProject.id,
          name: activeProject.name,
          updatedAt: today,
          project: activeProject,
        },
        ...gallery.projects,
      ];

  return {
    activeProjectId: activeProject.id,
    projects: nextProjects,
  };
}

/**
 * Creates a new project from a starter preset and makes it active in the gallery.
 */
export function createGalleryProjectFromPreset(
  gallery: ProGalleryState,
  baseProject: ProProjectState,
  presetId: ProPresetId,
  customName?: string
): { gallery: ProGalleryState; activeProject: ProProjectState } {
  const labelMap: Record<ProPresetId, string> = {
    '1bhk-compact': '1BHK Compact Residence',
    '2bhk-villa': '2BHK Villa Residence',
    '3bhk-duplex': '3BHK Duplex (G+1)',
    'commercial-shop': 'Commercial Shopfront',
  };
  const baseName = customName?.trim() || labelMap[presetId];
  let uniqueIdx = gallery.projects.length + 1;
  let id = `proj-${presetId}-${uniqueIdx}`;
  const existingIds = new Set(gallery.projects.map((p) => p.id));
  while (existingIds.has(id)) {
    uniqueIdx += 1;
    id = `proj-${presetId}-${uniqueIdx}`;
  }

  const nextProj = buildPresetSeedProject(baseProject, presetId, id, baseName);
  const nextGallery: ProGalleryState = {
    activeProjectId: nextProj.id,
    projects: [createEntry(nextProj), ...gallery.projects],
  };
  return { gallery: nextGallery, activeProject: nextProj };
}

/**
 * Duplicates a project entry in the gallery with a distinct ID and activates the copy.
 */
export function duplicateGalleryProject(
  gallery: ProGalleryState,
  sourceId: string
): { gallery: ProGalleryState; activeProject: ProProjectState } | null {
  const src = gallery.projects.find((p) => p.id === sourceId);
  if (!src) return null;
  let n = 1;
  let copyId = `${src.id}-copy`;
  const existingIds = new Set(gallery.projects.map((p) => p.id));
  while (existingIds.has(copyId)) {
    n += 1;
    copyId = `${src.id}-copy-${n}`;
  }
  const cloned = sanitizeProProject(structuredClone(src.project));
  const copyName = `${src.name} (Copy)`;
  const nextProject: ProProjectState = {
    ...cloned,
    id: copyId,
    name: copyName,
    gfcMeta: {
      ...cloned.gfcMeta,
      projectTitle: copyName,
    },
  };
  const nextGallery: ProGalleryState = {
    activeProjectId: copyId,
    projects: [createEntry(nextProject), ...gallery.projects],
  };
  return { gallery: nextGallery, activeProject: nextProject };
}

/**
 * Renames a project entry cleanly.
 */
export function renameGalleryProject(
  gallery: ProGalleryState,
  projectId: string,
  newName: string
): { gallery: ProGalleryState; updatedProject: ProProjectState | null } {
  const trimmed = newName.trim().slice(0, 120);
  if (!trimmed) return { gallery, updatedProject: null };
  let updatedProject: ProProjectState | null = null;
  const today = new Date().toISOString().slice(0, 10);
  const nextProjects = gallery.projects.map((entry) => {
    if (entry.id !== projectId) return entry;
    updatedProject = {
      ...entry.project,
      name: trimmed,
      gfcMeta: {
        ...entry.project.gfcMeta,
        projectTitle: trimmed,
      },
    };
    return {
      ...entry,
      name: trimmed,
      updatedAt: today,
      project: updatedProject,
    };
  });
  return {
    gallery: {
      ...gallery,
      projects: nextProjects,
    },
    updatedProject,
  };
}

/**
 * Switches the active project in the gallery and returns its sanitized state.
 */
export function switchGalleryProject(
  gallery: ProGalleryState,
  projectId: string
): { gallery: ProGalleryState; activeProject: ProProjectState } | null {
  const target = gallery.projects.find((p) => p.id === projectId);
  if (!target) return null;
  return {
    gallery: {
      ...gallery,
      activeProjectId: target.id,
    },
    activeProject: target.project,
  };
}

/**
 * Deletes a project from the gallery when more than one entry exists.
 */
export function deleteGalleryProject(
  gallery: ProGalleryState,
  projectId: string
): { gallery: ProGalleryState; activeProject: ProProjectState } | null {
  if (gallery.projects.length <= 1) return null;
  const remaining = gallery.projects.filter((p) => p.id !== projectId);
  if (remaining.length === gallery.projects.length) return null;
  const nextActive =
    gallery.activeProjectId === projectId
      ? remaining[0]
      : remaining.find((p) => p.id === gallery.activeProjectId) || remaining[0];
  return {
    gallery: {
      activeProjectId: nextActive.id,
      projects: remaining,
    },
    activeProject: nextActive.project,
  };
}
