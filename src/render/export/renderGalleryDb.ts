import { STORAGE_KEYS } from '../../utils/storage';

export const RENDER_GALLERY_DB_NAME = 'vectordesk-render-gallery';
export const RENDER_GALLERY_STORE_NAME = 'renders';

export interface RenderGalleryEntry {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  createdAt: string;
  width: number;
  height: number;
  transparentBg: boolean;
  mimeType: string;
  bytes: number;
  thumbnailDataUrl: string;
  blob: Blob;
  exposure?: number;
  fov?: number;
}

export interface RenderGallerySummaryItem {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  createdAt: string;
  width: number;
  height: number;
  transparentBg: boolean;
  bytes: number;
}

export interface StorageUsageEstimate {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  supported: boolean;
}

export type GallerySaveResult =
  | { ok: true; id: string }
  | { ok: false; errorType: 'quota_exceeded' | 'unavailable'; message: string };

function syncGalleryMetadataSummary(entries: RenderGallerySummaryItem[]): void {
  try {
    // Store ONLY compact metadata indices in localStorage — never binary image blobs or data URLs (`S9-04`).
    const slim = entries.slice(0, 60).map((e) => ({
      id: e.id,
      projectId: e.projectId,
      projectName: e.projectName,
      title: e.title,
      createdAt: e.createdAt,
      width: e.width,
      height: e.height,
      transparentBg: e.transparentBg,
      bytes: e.bytes,
    }));
    window.localStorage.setItem(STORAGE_KEYS.GALLERY_META, JSON.stringify(slim));
  } catch {
    // Ignore localStorage quota blocks gracefully
  }
}

function openGalleryDb(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const idb = idbFactory ?? (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
  if (!idb) {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
  }

  return new Promise((resolve, reject) => {
    const req = idb.open(RENDER_GALLERY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(RENDER_GALLERY_STORE_NAME)) {
        const store = db.createObjectStore(RENDER_GALLERY_STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open render gallery database.'));
  });
}

export async function listGalleryEntries(idbFactory?: IDBFactory): Promise<RenderGalleryEntry[]> {
  try {
    const db = await openGalleryDb(idbFactory);
    return await new Promise<RenderGalleryEntry[]>((resolve, reject) => {
      const tx = db.transaction(RENDER_GALLERY_STORE_NAME, 'readonly');
      const req = tx.objectStore(RENDER_GALLERY_STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as RenderGalleryEntry[]) ?? [];
        rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        syncGalleryMetadataSummary(rows);
        resolve(rows);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read render gallery.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveRenderToGallery(
  entry: RenderGalleryEntry,
  idbFactory?: IDBFactory
): Promise<GallerySaveResult> {
  let db: IDBDatabase;
  try {
    db = await openGalleryDb(idbFactory);
  } catch (err) {
    return {
      ok: false,
      errorType: 'unavailable',
      message: err instanceof Error ? err.message : 'IndexedDB is unavailable.',
    };
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(RENDER_GALLERY_STORE_NAME, 'readwrite');
      const store = tx.objectStore(RENDER_GALLERY_STORE_NAME);
      const req = store.put(entry);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? tx.error ?? new Error('IndexedDB write failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
    });

    const latest = await listGalleryEntries(idbFactory);
    syncGalleryMetadataSummary(latest);
    return { ok: true, id: entry.id };
  } catch (err) {
    const domErr = err as { name?: string; code?: number; message?: string };
    const isQuota =
      domErr?.name === 'QuotaExceededError' ||
      domErr?.code === 22 ||
      (domErr?.message ?? '').toLowerCase().includes('quota');
    return {
      ok: false,
      errorType: isQuota ? 'quota_exceeded' : 'unavailable',
      message: isQuota
        ? 'Browser storage quota exceeded while saving render to gallery. Delete older gallery items or download the PNG directly.'
        : (domErr?.message ?? 'Could not persist render to IndexedDB gallery.'),
    };
  } finally {
    db.close();
  }
}

export async function deleteGalleryEntry(id: string, idbFactory?: IDBFactory): Promise<void> {
  try {
    const db = await openGalleryDb(idbFactory);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(RENDER_GALLERY_STORE_NAME, 'readwrite');
      const req = tx.objectStore(RENDER_GALLERY_STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    await listGalleryEntries(idbFactory);
  } catch {
    // Graceful no-op when storage unavailable
  }
}

export function buildGalleryMetadataExportJson(entries: RenderGallerySummaryItem[]): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      count: entries.length,
      items: entries.map((e) => ({
        id: e.id,
        projectId: e.projectId,
        projectName: e.projectName,
        title: e.title,
        createdAt: e.createdAt,
        width: e.width,
        height: e.height,
        transparentBg: e.transparentBg,
        bytes: e.bytes,
      })),
    },
    null,
    2
  );
}

export async function getRenderStorageEstimate(): Promise<StorageUsageEstimate> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const est = await navigator.storage.estimate();
      const usageBytes = est.usage ?? 0;
      const quotaBytes = est.quota ?? 0;
      const percentUsed =
        quotaBytes > 0 ? Math.min(100, Math.round((usageBytes / quotaBytes) * 1000) / 10) : 0;
      return {
        usageBytes,
        quotaBytes,
        percentUsed,
        supported: true,
      };
    }
  } catch {
    // ignore estimate failure
  }
  return { usageBytes: 0, quotaBytes: 0, percentUsed: 0, supported: false };
}
