import { SavedQuestionRecord, UserProfile } from '../types';
import { DEFAULT_PRO_PROJECT, ProProjectState, sanitizeProProject } from '../types/pro';
import {
  backupCorruptProProject,
  backupPreV1ProProject,
  inspectStorageSchema,
  readStorageJson,
  readStorageString,
  removeStorageKey,
  STORAGE_KEYS,
  StorageSchemaStatus,
  writeStorageJson,
} from '../utils/storage';

/**
 * Generates up to 2 uppercase initials from a display name.
 */
export function makeProfileInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function sanitizeUserProfile(raw: unknown): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  const cleanName = obj.name.trim().slice(0, 80);
  const cleanEmail = typeof obj.email === 'string' ? obj.email.trim().slice(0, 120) : '';
  const cleanBranch =
    typeof obj.branch === 'string' && obj.branch.trim()
      ? obj.branch.trim().slice(0, 80)
      : 'B.Tech Engineering';
  const cleanInitials =
    typeof obj.initials === 'string' && obj.initials.trim()
      ? obj.initials.trim().slice(0, 3).toUpperCase()
      : makeProfileInitials(cleanName);

  return {
    name: cleanName,
    email: cleanEmail,
    branch: cleanBranch,
    initials: cleanInitials,
    ...(obj.isGuest === true ? { isGuest: true } : {}),
    ...(obj.isDemo === true ? { isDemo: true } : {}),
  };
}

/**
 * Client-side workspace profile persistence seam.
 *
 * VectorDesk runs offline/in-browser with zero authentication server,
 * credentials, or access control. The default LocalStorageAuthProvider stores
 * only non-sensitive display metadata (name, optional contact, branch) locally.
 */
export interface AuthProvider {
  readonly kind: string;
  getProfile(): UserProfile | null;
  saveProfile(profile: UserProfile): UserProfile;
  createGuestProfile(): UserProfile;
  createDemoProfile(): UserProfile;
  clearProfile(): void;
}

/**
 * Persistence seam for Pro Builder projects and Academic saved question decks.
 * Implementations can swap localStorage for IndexedDB or a remote store later
 * without changing hooks or components.
 */
export interface ProjectStore {
  readonly kind: string;
  loadProProject(fallback?: ProProjectState): ProProjectState;
  saveProProject(project: ProProjectState): boolean;
  clearProProject(): void;
  loadSavedQuestions(fallback: SavedQuestionRecord[]): SavedQuestionRecord[];
  saveSavedQuestions(records: SavedQuestionRecord[]): boolean;
}

export interface LocalProviderOptions {
  onQuotaExceeded?: (key: string) => void;
  onFutureSchema?: (key: string, schemaVersion: number) => void;
  onCorruptSchema?: (key: string) => void;
}

export class LocalStorageAuthProvider implements AuthProvider {
  readonly kind = 'localStorage';
  private readonly onQuotaExceeded?: (key: string) => void;

  constructor(options?: LocalProviderOptions) {
    this.onQuotaExceeded = options?.onQuotaExceeded;
  }

  getProfile(): UserProfile | null {
    return readStorageJson<UserProfile | null>(STORAGE_KEYS.USER, null, {
      validate: sanitizeUserProfile,
    });
  }

  saveProfile(profile: UserProfile): UserProfile {
    const clean = sanitizeUserProfile(profile) ?? this.createGuestProfile();
    writeStorageJson(STORAGE_KEYS.USER, clean, {
      onQuotaExceeded: this.onQuotaExceeded,
    });
    return clean;
  }

  createGuestProfile(): UserProfile {
    const guest: UserProfile = {
      name: 'Guest Workspace',
      email: '',
      branch: 'Local Guest Session',
      initials: 'GW',
      isGuest: true,
    };
    return this.saveProfile(guest);
  }

  createDemoProfile(): UserProfile {
    const demo: UserProfile = {
      name: 'Alex Morgan',
      email: '',
      branch: 'Demo Profile • B.Tech & Civil CAD',
      initials: 'AM',
      isDemo: true,
    };
    return this.saveProfile(demo);
  }

  clearProfile(): void {
    removeStorageKey(STORAGE_KEYS.USER);
  }
}

export class LocalStorageProjectStore implements ProjectStore {
  readonly kind = 'localStorage';
  private readonly onQuotaExceeded?: (key: string) => void;
  private readonly onFutureSchema?: (key: string, schemaVersion: number) => void;
  private readonly onCorruptSchema?: (key: string) => void;

  constructor(options?: LocalProviderOptions) {
    this.onQuotaExceeded = options?.onQuotaExceeded;
    this.onFutureSchema = options?.onFutureSchema;
    this.onCorruptSchema = options?.onCorruptSchema;
  }

  inspectProProjectSchema(): StorageSchemaStatus {
    return inspectStorageSchema(STORAGE_KEYS.PRO_PROJECT);
  }

  loadProProject(fallback: ProProjectState = DEFAULT_PRO_PROJECT): ProProjectState {
    const schemaStatus = this.inspectProProjectSchema();
    if (schemaStatus.status === 'future' && schemaStatus.schemaVersion !== null) {
      this.onFutureSchema?.(STORAGE_KEYS.PRO_PROJECT, schemaStatus.schemaVersion);
      return fallback;
    }
    if (schemaStatus.status === 'corrupt') {
      const rawCorrupt = readStorageString(STORAGE_KEYS.PRO_PROJECT, '');
      if (rawCorrupt) {
        backupCorruptProProject(rawCorrupt);
      }
      this.onCorruptSchema?.(STORAGE_KEYS.PRO_PROJECT);
      return fallback;
    }
    const rawLegacy =
      schemaStatus.status === 'legacy' ? readStorageString(STORAGE_KEYS.PRO_PROJECT, '') : '';
    const loaded = readStorageJson<ProProjectState>(STORAGE_KEYS.PRO_PROJECT, fallback, {
      validate: sanitizeProProject,
      onFutureSchema: (version) => this.onFutureSchema?.(STORAGE_KEYS.PRO_PROJECT, version),
    });
    if (schemaStatus.status === 'legacy') {
      if (rawLegacy) {
        backupPreV1ProProject(rawLegacy);
      }
      this.saveProProject(loaded);
    }
    return loaded;
  }

  saveProProject(project: ProProjectState): boolean {
    return writeStorageJson(STORAGE_KEYS.PRO_PROJECT, project, {
      wrapSchemaVersion: true,
      onQuotaExceeded: this.onQuotaExceeded,
    });
  }

  clearProProject(): void {
    removeStorageKey(STORAGE_KEYS.PRO_PROJECT);
  }

  loadSavedQuestions(fallback: SavedQuestionRecord[]): SavedQuestionRecord[] {
    return readStorageJson<SavedQuestionRecord[]>(STORAGE_KEYS.QUESTIONS, fallback, {
      validate: (raw) =>
        Array.isArray(raw) && raw.length > 0 ? (raw as SavedQuestionRecord[]) : fallback,
    });
  }

  saveSavedQuestions(records: SavedQuestionRecord[]): boolean {
    return writeStorageJson(STORAGE_KEYS.QUESTIONS, records, {
      onQuotaExceeded: this.onQuotaExceeded,
    });
  }
}

export const localAuthProvider = new LocalStorageAuthProvider();
export const localProjectStore = new LocalStorageProjectStore();
