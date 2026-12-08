export interface VideoCaptureCapability {
  supported: boolean;
  mimeType: string;
  extension: 'webm' | 'mp4';
  reason?: string;
}

export const VIDEO_MIME_CANDIDATES: readonly { mime: string; ext: 'webm' | 'mp4' }[] = [
  { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
  { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
  { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
  { mime: 'video/mp4', ext: 'mp4' },
];

/**
 * Capability probe (`A15`, `S9-03`): checks `MediaRecorder.isTypeSupported` + `canvas.captureStream`
 * with deterministic fallback order (`webm/vp9` -> `vp8` -> `mp4`) and clear unsupported notice.
 */
export function detectVideoCaptureCapability(
  customIsTypeSupported?: (mime: string) => boolean,
  hasCaptureStream?: boolean
): VideoCaptureCapability {
  const canStream =
    hasCaptureStream ??
    (typeof HTMLCanvasElement !== 'undefined' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function');

  if (!canStream) {
    return {
      supported: false,
      mimeType: '',
      extension: 'webm',
      reason:
        'Canvas video capture (captureStream) is unavailable in this browser. Export high-res PNG stills instead.',
    };
  }

  const isTypeSupported =
    customIsTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);

  if (!isTypeSupported) {
    return {
      supported: false,
      mimeType: '',
      extension: 'webm',
      reason:
        'MediaRecorder video encoding is unsupported on this device/browser (common on restricted WebViews or older iOS).',
    };
  }

  for (const cand of VIDEO_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(cand.mime)) {
        return {
          supported: true,
          mimeType: cand.mime,
          extension: cand.ext,
        };
      }
    } catch {
      // probe next codec
    }
  }

  return {
    supported: false,
    mimeType: '',
    extension: 'webm',
    reason: 'No compatible VP9/VP8/MP4 MediaRecorder codec was reported by this browser.',
  };
}

export function estimateVideoSizeMB(durationSec: number, width: number, height: number): number {
  const px = Math.max(640 * 360, width * height);
  const scale = px / (1280 * 720);
  const bitsPerSec = Math.max(1_800_000, Math.min(10_000_000, Math.round(3_500_000 * scale)));
  const totalBytes = (bitsPerSec / 8) * Math.max(1, durationSec);
  return Math.round((totalBytes / (1024 * 1024)) * 10) / 10;
}

export interface RecordTurntableOptions {
  canvas: HTMLCanvasElement;
  stepOrbitFrame: (progress01: number) => void;
  restoreCamera: () => void;
  durationSec: number;
  fps?: number;
  signal?: AbortSignal;
  onProgress?: (pct: number) => void;
}

export interface RecordTurntableResult {
  blob: Blob;
  mimeType: string;
  extension: 'webm' | 'mp4';
  durationSec: number;
}

/**
 * Records a deterministic 360-degree orbital turntable video (`S9-03`) using `canvas.captureStream`
 * + `MediaRecorder`, safely cancelling and restoring initial camera pose if aborted.
 */
export async function recordTurntableVideo(
  opts: RecordTurntableOptions
): Promise<RecordTurntableResult> {
  const { canvas, stepOrbitFrame, restoreCamera, durationSec, fps = 30, signal, onProgress } = opts;

  const cap = detectVideoCaptureCapability();
  if (!cap.supported) {
    throw new Error(cap.reason ?? 'Video capture is unsupported on this browser.');
  }

  const stream = canvas.captureStream(fps);
  const chunks: BlobPart[] = [];
  const px = canvas.width * canvas.height;
  const bitsPerSecond = Math.max(
    2_000_000,
    Math.min(8_000_000, Math.round((px / (1280 * 720)) * 4_000_000))
  );

  const recorder = new MediaRecorder(stream, {
    mimeType: cap.mimeType,
    videoBitsPerSecond: bitsPerSecond,
  });

  const stopTracks = () => {
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  };

  return await new Promise<RecordTurntableResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;
    const totalFrames = Math.max(12, Math.round(durationSec * fps));
    let frameIdx = 0;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      stopTracks();
      restoreCamera();
    };

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('MediaRecorder encountered an encoding error.'));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (signal?.aborted) {
        reject(new DOMException('Video recording cancelled.', 'AbortError'));
        return;
      }
      resolve({
        blob: new Blob(chunks, { type: cap.mimeType }),
        mimeType: cap.mimeType,
        extension: cap.extension,
        durationSec,
      });
    };

    recorder.start(100);

    const frameIntervalMs = 1000 / fps;
    let lastStepTime = performance.now();

    const tick = (now: number) => {
      if (signal?.aborted) {
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          cleanup();
          reject(new DOMException('Video recording cancelled.', 'AbortError'));
        }
        return;
      }

      if (now - lastStepTime >= frameIntervalMs * 0.85 || frameIdx === 0) {
        lastStepTime = now;
        const progress = Math.min(1, frameIdx / totalFrames);
        stepOrbitFrame(progress);
        onProgress?.(Math.round(progress * 100));
        frameIdx += 1;
      }

      if (frameIdx <= totalFrames) {
        rafId = requestAnimationFrame(tick);
      } else {
        onProgress?.(100);
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }
    };

    rafId = requestAnimationFrame(tick);
  });
}
