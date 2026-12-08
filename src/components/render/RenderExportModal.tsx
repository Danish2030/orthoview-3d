import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Sliders,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { HistoryUpdateOptions } from '../../hooks/useHistory';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import type { RenderHostHandle } from '../../render/core/RenderHost';
import {
  captureTiledStill,
  computeAspectDimensions,
  computeTiledRenderPlan,
  type StillAspectPreset,
} from '../../render/export/tiledCapture';
import {
  detectVideoCaptureCapability,
  estimateVideoSizeMB,
  recordTurntableVideo,
} from '../../render/export/videoCapture';
import {
  buildGalleryMetadataExportJson,
  deleteGalleryEntry,
  getRenderStorageEstimate,
  listGalleryEntries,
  saveRenderToGallery,
  type RenderGalleryEntry,
  type StorageUsageEstimate,
} from '../../render/export/renderGalleryDb';
import type { ProPhotoBookmark, ProPhotoModeConfig, ProRenderConfig } from '../../types/pro';

export interface RenderExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  projectId: string;
  projectName: string;
  host: RenderHostHandle | null;
  renderConfig?: ProRenderConfig;
  renderMode: 'technical' | 'shaded' | 'realistic';
  onUpdateRenderConfig: (
    next: ProRenderConfig | undefined,
    historyOpts?: HistoryUpdateOptions
  ) => void;
  onSwitchToRealistic: () => void;
  onResetHomeCamera?: () => void;
}

type StudioTab = 'still' | 'video' | 'photo' | 'gallery';

const DEFAULT_PHOTO: Required<Omit<ProPhotoModeConfig, 'bookmarks'>> = {
  exposure: 1.0,
  fov: 40,
  bokehEnabled: false,
  focusDistanceM: 12,
  aperture: 0.0025,
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const RenderExportModal: React.FC<RenderExportModalProps> = ({
  isOpen,
  onClose,
  isDark,
  projectId,
  projectName,
  host,
  renderConfig,
  renderMode,
  onUpdateRenderConfig,
  onSwitchToRealistic,
  onResetHomeCamera,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('still');

  // Still Export controls
  const [scaleMultiplier, setScaleMultiplier] = useState<number>(2);
  const [aspectPreset, setAspectPreset] = useState<StillAspectPreset>('16:9');
  const [customWidth, setCustomWidth] = useState<number>(3840);
  const [customHeight, setCustomHeight] = useState<number>(2160);
  const [isCustomSize, setIsCustomSize] = useState<boolean>(false);
  const [transparentBg, setTransparentBg] = useState<boolean>(false);
  const [includeWatermark, setIncludeWatermark] = useState<boolean>(true);
  const [stillTitle, setStillTitle] = useState<string>(`${projectName} — Render`);

  // Capture progress & results
  const [stillProgress, setStillProgress] = useState<{ done: number; total: number } | null>(null);
  const [stillError, setStillError] = useState<string | null>(null);
  const [lastStill, setLastStill] = useState<{
    previewUrl: string;
    blobUrl: string;
    width: number;
    height: number;
    transparentBg: boolean;
    tileCount: number;
  } | null>(null);

  // Turntable Video controls
  const [videoDurationSec, setVideoDurationSec] = useState<number>(4);
  const [videoFps, setVideoFps] = useState<number>(30);
  const [videoProgressPct, setVideoProgressPct] = useState<number | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [lastVideo, setLastVideo] = useState<{
    url: string;
    ext: 'webm' | 'mp4';
    bytes: number;
    mimeType: string;
  } | null>(null);

  // Gallery state
  const [galleryEntries, setGalleryEntries] = useState<RenderGalleryEntry[]>([]);
  const [storageEstimate, setStorageEstimate] = useState<StorageUsageEstimate>({
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
    supported: false,
  });
  const [galleryError, setGalleryError] = useState<string | null>(null);

  // Bookmarks state
  const [bookmarkName, setBookmarkName] = useState<string>('Hero Angle');

  const abortRef = useRef<AbortController | null>(null);
  const dialogRef = useFocusTrap(isOpen, onClose);
  const stillTitleId = useId();
  const bookmarkInputId = useId();
  const transparentBgId = useId();
  const watermarkId = useId();
  const bokehDofId = useId();

  const videoCap = useMemo(() => detectVideoCaptureCapability(), []);

  const photo: ProPhotoModeConfig = useMemo(
    () => ({
      exposure: renderConfig?.photo?.exposure ?? DEFAULT_PHOTO.exposure,
      fov: renderConfig?.photo?.fov ?? DEFAULT_PHOTO.fov,
      bokehEnabled: renderConfig?.photo?.bokehEnabled ?? DEFAULT_PHOTO.bokehEnabled,
      focusDistanceM: renderConfig?.photo?.focusDistanceM ?? DEFAULT_PHOTO.focusDistanceM,
      aperture: renderConfig?.photo?.aperture ?? DEFAULT_PHOTO.aperture,
      bookmarks: renderConfig?.photo?.bookmarks ?? [],
    }),
    [renderConfig?.photo]
  );

  // Cleanup blob URLs when closing or unmounting
  useEffect(() => {
    return () => {
      if (lastStill?.blobUrl) URL.revokeObjectURL(lastStill.blobUrl);
      if (lastVideo?.url) URL.revokeObjectURL(lastVideo.url);
      abortRef.current?.abort();
    };
  }, [lastStill?.blobUrl, lastVideo?.url]);

  const refreshGallery = async () => {
    const [entries, est] = await Promise.all([listGalleryEntries(), getRenderStorageEstimate()]);
    setGalleryEntries(entries);
    setStorageEstimate(est);
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void (async () => {
      const [entries, est] = await Promise.all([listGalleryEntries(), getRenderStorageEstimate()]);
      if (!active) return;
      setGalleryEntries(entries);
      setStorageEstimate(est);
    })();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const resolvedDims = useMemo(() => {
    if (isCustomSize) {
      return { width: customWidth, height: customHeight };
    }
    const baseW = Math.max(960, host?.canvas.clientWidth || 1280);
    const baseH = Math.max(540, host?.canvas.clientHeight || 720);
    return computeAspectDimensions(baseW, baseH, scaleMultiplier, aspectPreset);
  }, [isCustomSize, customWidth, customHeight, host, scaleMultiplier, aspectPreset]);

  const tilePlan = useMemo(
    () => computeTiledRenderPlan(resolvedDims.width, resolvedDims.height, 2048, 16),
    [resolvedDims.width, resolvedDims.height]
  );

  if (!isOpen) return null;

  const updatePhotoConfig = (patch: Partial<ProPhotoModeConfig>, coalesceKey?: string) => {
    const nextPhoto: ProPhotoModeConfig = {
      ...photo,
      ...patch,
    };
    const nextRender: ProRenderConfig = {
      ...(renderConfig ?? {}),
      photo: nextPhoto,
    };
    onUpdateRenderConfig(nextRender, coalesceKey ? { coalesceKey } : undefined);
  };

  const handleCaptureStill = async () => {
    setStillError(null);
    setGalleryError(null);
    if (!tilePlan.valid) {
      setStillError(tilePlan.error ?? 'Requested still dimensions exceed limits.');
      return;
    }
    if (!host || !host.renderer) {
      setStillError(
        'Switch 3D viewport into active Shaded or Realistic WebGL mode before rendering.'
      );
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setStillProgress({ done: 0, total: tilePlan.tiles.length });

    try {
      const res = await captureTiledStill({
        renderer: host.renderer,
        scene: host.scene,
        camera: host.camera,
        targetWidth: resolvedDims.width,
        targetHeight: resolvedDims.height,
        transparentBg,
        watermarkText: includeWatermark ? `VectorDesk • ${projectName}` : undefined,
        signal: ac.signal,
        onProgress: (done, total) => setStillProgress({ done, total }),
      });

      if (lastStill?.blobUrl) URL.revokeObjectURL(lastStill.blobUrl);
      const blobUrl = URL.createObjectURL(res.blob);
      setLastStill({
        previewUrl: res.previewDataUrl,
        blobUrl,
        width: res.width,
        height: res.height,
        transparentBg,
        tileCount: res.tileCount,
      });

      const entry: RenderGalleryEntry = {
        id: `rnd-${Date.now()}`,
        projectId,
        projectName,
        title: stillTitle.trim() || `${projectName} Render`,
        createdAt: new Date().toISOString(),
        width: res.width,
        height: res.height,
        transparentBg,
        mimeType: 'image/png',
        bytes: res.blob.size,
        thumbnailDataUrl: res.previewDataUrl,
        blob: res.blob,
        exposure: photo.exposure,
        fov: photo.fov,
      };
      const saved = await saveRenderToGallery(entry);
      if (!saved.ok) {
        setGalleryError(saved.message);
      } else {
        await refreshGallery();
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setStillError('High-res capture cancelled.');
      } else {
        setStillError(err instanceof Error ? err.message : 'Tiled render failed.');
      }
    } finally {
      setStillProgress(null);
      abortRef.current = null;
    }
  };

  const handleRecordTurntable = async () => {
    setVideoError(null);
    if (!videoCap.supported) {
      setVideoError(videoCap.reason ?? 'Video capture unsupported in this browser.');
      return;
    }
    if (!host || !host.renderer) {
      setVideoError('3D WebGL renderer is inactive. Enable Shaded or Realistic 3D mode first.');
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setVideoProgressPct(0);

    const startPose = host.getCameraPose();
    const targetVec = startPose.target;
    const dx = startPose.pos[0] - targetVec[0];
    const dy = startPose.pos[1] - targetVec[1];
    const dz = startPose.pos[2] - targetVec[2];
    const radius = Math.max(0.5, Math.hypot(dx, dz));
    const startAngle = Math.atan2(dz, dx);

    try {
      const result = await recordTurntableVideo({
        canvas: host.canvas,
        durationSec: videoDurationSec,
        fps: videoFps,
        signal: ac.signal,
        stepOrbitFrame: (t) => {
          const theta = startAngle + t * Math.PI * 2;
          host.setCameraPose(
            [
              targetVec[0] + Math.cos(theta) * radius,
              targetVec[1] + dy,
              targetVec[2] + Math.sin(theta) * radius,
            ],
            targetVec
          );
          host.renderNow();
        },
        restoreCamera: () => {
          host.setCameraPose(startPose.pos, startPose.target);
          host.renderNow();
        },
        onProgress: (pct) => setVideoProgressPct(pct),
      });

      if (lastVideo?.url) URL.revokeObjectURL(lastVideo.url);
      const url = URL.createObjectURL(result.blob);
      setLastVideo({
        url,
        ext: result.extension,
        bytes: result.blob.size,
        mimeType: result.mimeType,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setVideoError('Turntable video recording cancelled.');
      } else {
        setVideoError(err instanceof Error ? err.message : 'Turntable recording failed.');
      }
    } finally {
      setVideoProgressPct(null);
      abortRef.current = null;
    }
  };

  const handleAddBookmark = () => {
    if (!host) return;
    const pose = host.getCameraPose();
    const nextBm: ProPhotoBookmark = {
      id: `bm-${Date.now()}`,
      label: bookmarkName.trim() || `View ${(photo.bookmarks?.length ?? 0) + 1}`,
      pos: pose.pos,
      target: pose.target,
      fov: photo.fov ?? 40,
      exposure: photo.exposure ?? 1.0,
      createdAt: new Date().toISOString(),
    };
    const nextList = [nextBm, ...(photo.bookmarks ?? [])].slice(0, 12);
    updatePhotoConfig({ bookmarks: nextList });
  };

  const handleExportGalleryMeta = () => {
    const json = buildGalleryMetadataExportJson(galleryEntries);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/[^a-z0-9_-]+/gi, '_')}_gallery_metadata.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close Render and Photo Studio"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm border-0 p-0 cursor-default"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Render Export and Photo Mode Studio"
        data-testid="render-export-modal"
        tabIndex={-1}
        className={`relative z-10 w-full max-w-3xl rounded-2xl border shadow-2xl flex flex-col overflow-hidden max-h-[90vh] focus:outline-none ${
          isDark
            ? 'bg-[#0f172a] border-slate-700 text-slate-100'
            : 'bg-white border-slate-300 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-[#131c31]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 text-sky-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Render Export, Video &amp; Photo Mode Studio
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                4× Tiled High Stills (≤ 64 MP) • Alpha PNG • Turntable Video • IndexedDB Gallery
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Render and Photo Studio"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Render Studio Sections"
          className={`px-5 py-2.5 border-b grid grid-cols-4 gap-1.5 text-xs font-semibold ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          {(
            [
              { id: 'still', label: 'Tiled Stills', icon: ImageIcon },
              { id: 'video', label: 'Turntable Video', icon: Film },
              { id: 'photo', label: 'Photo Mode', icon: Sliders },
              { id: 'gallery', label: `Gallery (${galleryEntries.length})`, icon: Layers },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                data-testid={`render-tab-${t.id}`}
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors vd-focus-ring ${
                  activeTab === t.id
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : isDark
                      ? 'hover:bg-slate-800 text-slate-300'
                      : 'hover:bg-slate-200/70 text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 custom-scrollbar text-xs">
          {renderMode === 'technical' && (
            <div
              className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                isDark
                  ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <span>
                Currently in Technical wireframe mode. Switch to Realistic 3D for physical lighting,
                shadows, and PBR materials.
              </span>
              <button
                type="button"
                onClick={onSwitchToRealistic}
                className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
              >
                Switch to Realistic 3D
              </button>
            </div>
          )}

          {activeTab === 'still' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor={stillTitleId} className="font-semibold block">
                    Render Title
                  </label>
                  <input
                    id={stillTitleId}
                    type="text"
                    value={stillTitle}
                    onChange={(e) => setStillTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-current/20 bg-transparent"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold block">Resolution Scale &amp; Custom</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 4].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        data-testid={`still-scale-${mult}x`}
                        aria-pressed={!isCustomSize && scaleMultiplier === mult}
                        onClick={() => {
                          setIsCustomSize(false);
                          setScaleMultiplier(mult);
                        }}
                        className={`py-1.5 rounded-lg border font-mono font-bold cursor-pointer ${
                          !isCustomSize && scaleMultiplier === mult
                            ? 'bg-sky-500 border-sky-500 text-slate-950'
                            : 'border-current/20 hover:bg-current/5'
                        }`}
                      >
                        {mult}×
                      </button>
                    ))}
                    <button
                      type="button"
                      data-testid="still-scale-custom"
                      aria-pressed={isCustomSize}
                      onClick={() => setIsCustomSize(true)}
                      className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                        isCustomSize
                          ? 'bg-sky-500 border-sky-500 text-slate-950'
                          : 'border-current/20 hover:bg-current/5'
                      }`}
                    >
                      Custom
                    </button>
                  </div>
                </div>
              </div>

              {!isCustomSize ? (
                <div className="space-y-1.5">
                  <span className="font-semibold block">Aspect Ratio Preset</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'viewport', label: 'Viewport' },
                        { id: '16:9', label: '16:9 Widescreen' },
                        { id: '4:3', label: '4:3 Presentation' },
                        { id: '1:1', label: '1:1 Square' },
                        { id: 'a3-landscape', label: 'A3 Sheet (3:2)' },
                      ] as const
                    ).map((asp) => (
                      <button
                        key={asp.id}
                        type="button"
                        aria-pressed={aspectPreset === asp.id}
                        onClick={() => setAspectPreset(asp.id)}
                        className={`px-3 py-1 rounded-full border cursor-pointer ${
                          aspectPreset === asp.id
                            ? 'bg-sky-500 border-sky-500 text-slate-950 font-bold'
                            : 'border-current/20 hover:bg-current/5'
                        }`}
                      >
                        {asp.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold block">Custom Width (px)</span>
                    <input
                      type="number"
                      aria-label="Custom width pixels"
                      min={320}
                      max={16000}
                      value={customWidth}
                      onChange={(e) => setCustomWidth(Math.max(320, Number(e.target.value) || 320))}
                      className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold block">Custom Height (px)</span>
                    <input
                      type="number"
                      aria-label="Custom height pixels"
                      min={240}
                      max={16000}
                      value={customHeight}
                      onChange={(e) =>
                        setCustomHeight(Math.max(240, Number(e.target.value) || 240))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono"
                    />
                  </label>
                </div>
              )}

              <div
                data-testid="still-resolution-badge"
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] ${
                  tilePlan.valid
                    ? isDark
                      ? 'border-slate-700 bg-slate-900/50'
                      : 'border-slate-200 bg-slate-50'
                    : isDark
                      ? 'border-rose-500/50 bg-rose-950/35 text-rose-200'
                      : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                <span>
                  Output:{' '}
                  <strong>
                    {resolvedDims.width} × {resolvedDims.height} px
                  </strong>{' '}
                  ({((resolvedDims.width * resolvedDims.height) / 1_000_000).toFixed(2)} MP / 64.0
                  MP cap)
                </span>
                <span>
                  {tilePlan.valid
                    ? `${tilePlan.cols}×${tilePlan.rows} seamless view-offset tile${tilePlan.tiles.length === 1 ? '' : 's'} • OutputPass tone-mapped`
                    : tilePlan.error}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between p-3 rounded-xl border border-current/15">
                  <label htmlFor={transparentBgId} className="cursor-pointer pr-2 flex-1">
                    <div className="font-semibold">Transparent Background (PNG)</div>
                    <div className="text-[11px] opacity-80">
                      Clear alpha = 0 + straight alpha un-premultiply
                    </div>
                  </label>
                  <input
                    id={transparentBgId}
                    type="checkbox"
                    data-testid="render-transparent-bg"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl border border-current/15">
                  <label htmlFor={watermarkId} className="cursor-pointer pr-2 flex-1">
                    <div className="font-semibold">Include Watermark</div>
                    <div className="text-[11px] opacity-80">
                      Stamp project title badge bottom-right
                    </div>
                  </label>
                  <input
                    id={watermarkId}
                    type="checkbox"
                    data-testid="render-watermark-toggle"
                    checked={includeWatermark}
                    onChange={(e) => setIncludeWatermark(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 cursor-pointer"
                  />
                </div>
              </div>

              <p className="text-[11px] opacity-80">
                Note: Uses seamless High-tier tiled capture (`camera.setViewOffset`, screen-space
                passes excluded across tile edges). Experimental path-traced Ultra stills remain out
                of scope on Three r160.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="render-still-start"
                  disabled={!tilePlan.valid || Boolean(stillProgress)}
                  onClick={handleCaptureStill}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold flex items-center gap-2 disabled:opacity-45 cursor-pointer"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {stillProgress
                      ? `Rendering ${stillProgress.done}/${stillProgress.total}...`
                      : 'Capture PNG & Save to Gallery'}
                  </span>
                </button>
                {stillProgress && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="px-3 py-2 rounded-xl border border-rose-500/40 text-rose-400 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {stillError && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border text-[11px] flex items-center gap-2 ${
                    isDark
                      ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{stillError}</span>
                </div>
              )}

              {galleryError && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border text-[11px] flex items-center gap-2 ${
                    isDark
                      ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{galleryError}</span>
                </div>
              )}

              {lastStill && (
                <div
                  data-testid="still-capture-preview"
                  className="p-3 rounded-xl border border-current/15 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                      Captured {lastStill.width}×{lastStill.height} PNG ({lastStill.tileCount} tile
                      {lastStill.tileCount === 1 ? '' : 's'})
                    </span>
                    <a
                      href={lastStill.blobUrl}
                      download={`${stillTitle.replace(/[^a-z0-9_-]+/gi, '_') || 'render'}.png`}
                      className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download PNG
                    </a>
                  </div>
                  <div
                    className="rounded-lg overflow-hidden border border-current/15 max-h-56 flex items-center justify-center"
                    style={
                      lastStill.transparentBg
                        ? {
                            backgroundImage:
                              'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%)',
                            backgroundSize: '16px 16px',
                          }
                        : undefined
                    }
                  >
                    <img
                      src={lastStill.previewUrl}
                      alt={`Preview of ${stillTitle}`}
                      className="max-h-56 object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'video' && (
            <div className="space-y-4">
              {!videoCap.supported ? (
                <div
                  data-testid="video-unsupported-notice"
                  className={`p-3.5 rounded-xl border ${
                    isDark
                      ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <div className="font-semibold mb-1">
                    Video Capture Unavailable on This Browser
                  </div>
                  <p className="opacity-90">{videoCap.reason}</p>
                </div>
              ) : (
                <div
                  data-testid="video-codec-badge"
                  className={`p-3 rounded-xl border font-mono text-[11px] flex flex-wrap justify-between gap-2 ${
                    isDark ? 'border-slate-700 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <span>Codec: {videoCap.mimeType}</span>
                  <span>
                    Estimated size: ~
                    {estimateVideoSizeMB(
                      videoDurationSec,
                      host?.canvas.width || 1280,
                      host?.canvas.height || 720
                    )}{' '}
                    MB
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="font-semibold block">Turntable Duration</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[4, 6, 10].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={videoDurationSec === sec}
                        onClick={() => setVideoDurationSec(sec)}
                        className={`py-1.5 rounded-lg border font-mono font-bold cursor-pointer ${
                          videoDurationSec === sec
                            ? 'bg-sky-500 border-sky-500 text-slate-950'
                            : 'border-current/20'
                        }`}
                      >
                        {sec}s (360°)
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="font-semibold block">Frame Rate</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[24, 30].map((f) => (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={videoFps === f}
                        onClick={() => setVideoFps(f)}
                        className={`py-1.5 rounded-lg border font-mono font-bold cursor-pointer ${
                          videoFps === f
                            ? 'bg-sky-500 border-sky-500 text-slate-950'
                            : 'border-current/20'
                        }`}
                      >
                        {f} FPS
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="video-record-start"
                  disabled={!videoCap.supported || videoProgressPct !== null}
                  onClick={handleRecordTurntable}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold flex items-center gap-2 disabled:opacity-45 cursor-pointer"
                >
                  <Film className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {videoProgressPct !== null
                      ? `Recording ${videoProgressPct}%...`
                      : 'Record 360° Turntable Video'}
                  </span>
                </button>
                {videoProgressPct !== null && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="px-3 py-2 rounded-xl border border-rose-500/40 text-rose-400 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {videoError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-[11px]"
                >
                  {videoError}
                </div>
              )}

              {lastVideo && (
                <div className="p-3 rounded-xl border border-current/15 flex items-center justify-between gap-2">
                  <span>
                    Recorded turntable video ({formatBytes(lastVideo.bytes)} • {lastVideo.mimeType})
                  </span>
                  <a
                    href={lastVideo.url}
                    download={`${projectName.replace(/[^a-z0-9_-]+/gi, '_')}_turntable.${lastVideo.ext}`}
                    className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download Video
                  </a>
                </div>
              )}
            </div>
          )}

          {activeTab === 'photo' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-3 rounded-xl border border-current/15 space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Camera Exposure (EV)</span>
                    <span className="font-mono tabular-nums">
                      {(photo.exposure ?? 1).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="photo-exposure-slider"
                    aria-label="Camera exposure slider"
                    min={0.3}
                    max={2.2}
                    step={0.05}
                    value={photo.exposure ?? 1}
                    onChange={(e) =>
                      updatePhotoConfig({ exposure: Number(e.target.value) }, 'photo-exposure')
                    }
                    className="w-full cad-range"
                  />
                </label>

                <label className="p-3 rounded-xl border border-current/15 space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Field of View (Focal Length)</span>
                    <span className="font-mono tabular-nums">{photo.fov ?? 40}°</span>
                  </div>
                  <input
                    type="range"
                    data-testid="photo-fov-slider"
                    aria-label="Camera field of view slider"
                    min={20}
                    max={80}
                    step={1}
                    value={photo.fov ?? 40}
                    onChange={(e) =>
                      updatePhotoConfig({ fov: Number(e.target.value) }, 'photo-fov')
                    }
                    className="w-full cad-range"
                  />
                </label>
              </div>

              {/* Optional Bokeh DOF */}
              <div className="p-3 rounded-xl border border-current/15 space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor={bokehDofId} className="cursor-pointer pr-2 flex-1">
                    <div className="font-semibold">Depth of Field (Bokeh Blur)</div>
                    <div className="text-[11px] opacity-80">
                      Applies optical lens blur on Medium/High post-processing tiers
                    </div>
                  </label>
                  <input
                    id={bokehDofId}
                    type="checkbox"
                    data-testid="photo-dof-toggle"
                    checked={Boolean(photo.bokehEnabled)}
                    onChange={(e) => updatePhotoConfig({ bokehEnabled: e.target.checked })}
                    className="w-4 h-4 accent-sky-600 cursor-pointer"
                  />
                </div>

                {photo.bokehEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-current/10">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span>Focus Distance</span>
                        <span className="font-mono">
                          {(photo.focusDistanceM ?? 12).toFixed(1)} m
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="DOF focus distance metres"
                        min={2}
                        max={60}
                        step={0.5}
                        value={photo.focusDistanceM ?? 12}
                        onChange={(e) =>
                          updatePhotoConfig(
                            { focusDistanceM: Number(e.target.value) },
                            'photo-dof-focus'
                          )
                        }
                        className="w-full cad-range"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span>Lens Aperture Blur</span>
                        <span className="font-mono">{(photo.aperture ?? 0.0025).toFixed(4)}</span>
                      </div>
                      <input
                        type="range"
                        aria-label="DOF aperture blur"
                        min={0.0005}
                        max={0.01}
                        step={0.0005}
                        value={photo.aperture ?? 0.0025}
                        onChange={(e) =>
                          updatePhotoConfig(
                            { aperture: Number(e.target.value) },
                            'photo-dof-aperture'
                          )
                        }
                        className="w-full cad-range"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Camera Bookmarks */}
              <div className="p-3 rounded-xl border border-current/15 space-y-2.5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div className="flex-1 min-w-[180px] space-y-1">
                    <label htmlFor={bookmarkInputId} className="font-semibold block">
                      Save Current View Bookmark
                    </label>
                    <input
                      id={bookmarkInputId}
                      type="text"
                      value={bookmarkName}
                      onChange={(e) => setBookmarkName(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent"
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="photo-add-bookmark"
                    disabled={!host}
                    onClick={handleAddBookmark}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    Bookmark Pose
                  </button>
                  <button
                    type="button"
                    data-testid="photo-reset-defaults"
                    onClick={() => {
                      updatePhotoConfig({
                        ...DEFAULT_PHOTO,
                        bookmarks: photo.bookmarks,
                      });
                      onResetHomeCamera?.();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-current/20 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset to Defaults
                  </button>
                </div>

                {(photo.bookmarks ?? []).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {(photo.bookmarks ?? []).map((bm) => (
                      <div
                        key={bm.id}
                        className="p-2 rounded-lg border border-current/15 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            host?.setCameraPose(bm.pos, bm.target);
                            updatePhotoConfig({ fov: bm.fov, exposure: bm.exposure });
                          }}
                          className="text-left flex-1 cursor-pointer hover:underline"
                        >
                          <div className="font-semibold">{bm.label}</div>
                          <div className="text-[10px] font-mono opacity-80">
                            FOV {bm.fov}° • EV {bm.exposure.toFixed(2)}
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete bookmark ${bm.label}`}
                          onClick={() =>
                            updatePhotoConfig({
                              bookmarks: (photo.bookmarks ?? []).filter((b) => b.id !== bm.id),
                            })
                          }
                          className="p-1 text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'gallery' && (
            <div className="space-y-4">
              <div
                data-testid="gallery-quota-meter"
                className={`p-3 rounded-xl border space-y-1.5 ${
                  isDark ? 'border-slate-700 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    IndexedDB Storage Meter:{' '}
                    {storageEstimate.supported
                      ? `${formatBytes(storageEstimate.usageBytes)} / ${formatBytes(storageEstimate.quotaBytes)} (${storageEstimate.percentUsed}%)`
                      : 'Storage quota telemetry unavailable'}
                  </span>
                  <button
                    type="button"
                    data-testid="gallery-export-metadata"
                    onClick={handleExportGalleryMeta}
                    className="px-2.5 py-1 rounded-lg border border-current/20 font-mono text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    Export Metadata JSON
                  </button>
                </div>
                {storageEstimate.supported && (
                  <div className="w-full h-1.5 rounded-full bg-current/15 overflow-hidden">
                    <div
                      className="h-full bg-sky-500"
                      style={{
                        width: `${Math.min(100, Math.max(1, storageEstimate.percentUsed))}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {galleryEntries.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-current/20 text-center space-y-2">
                  <div className="font-semibold">No saved renders in IndexedDB yet</div>
                  <p className="opacity-80 text-[11px]">
                    Capture a high-res PNG still from the Tiled Stills tab to store full-resolution
                    architecture renders cleanly in browser IndexedDB without filling localStorage.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {galleryEntries.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl border border-current/15 space-y-2"
                    >
                      <img
                        data-testid="gallery-render-thumb"
                        src={item.thumbnailDataUrl}
                        alt={`Saved render thumbnail: ${item.title}`}
                        className="w-full h-36 object-cover rounded-lg border border-current/10"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{item.title}</div>
                          <div className="text-[10px] font-mono opacity-80">
                            {item.width}×{item.height} • {formatBytes(item.bytes)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Download ${item.title}`}
                            onClick={() => {
                              const url = URL.createObjectURL(item.blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `${item.title.replace(/[^a-z0-9_-]+/gi, '_')}.png`;
                              document.body.appendChild(a);
                              a.click();
                              document.body.removeChild(a);
                              URL.revokeObjectURL(url);
                            }}
                            className="p-1.5 rounded-lg border border-current/20 hover:bg-current/10 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.title}`}
                            onClick={async () => {
                              await deleteGalleryEntry(item.id);
                              await refreshGallery();
                            }}
                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
