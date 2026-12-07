export interface RenderHostTelemetry {
  id: string;
  tier: string;
  mode: string;
  totalRenders: number;
  drawCalls: number;
  triangles: number;
  memoryGeometries: number;
  memoryTextures: number;
  programs: number;
  trackerTotal: number;
  isIdle: boolean;
  contextLost: boolean;
}

export interface VdRenderProbeApi {
  readonly hosts: Record<string, RenderHostTelemetry>;
  readonly webgl2ContextsCreated: number;
  getTotalRenders: () => number;
  getHost: (id: string) => RenderHostTelemetry | null;
  setToneMapping: (id: string, preset: 'aces' | 'agx' | 'none') => boolean;
}

const isProbeEnabled = (): boolean => {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return (
      import.meta.env.VITE_E2E === '1' ||
      import.meta.env.VITE_E2E === 'true' ||
      import.meta.env.DEV === true
    );
  }
  return false;
};

const hostsMap: Record<string, RenderHostTelemetry> = {};
const toneMappingHandlers = new Map<string, (preset: 'aces' | 'agx' | 'none') => void>();
let webgl2ContextsCreated = 0;

function ensureGlobalProbe(): void {
  if (!isProbeEnabled() || typeof window === 'undefined') return;
  const win = window as unknown as { __vdRenderProbe?: VdRenderProbeApi };
  if (!win.__vdRenderProbe) {
    win.__vdRenderProbe = {
      hosts: hostsMap,
      get webgl2ContextsCreated() {
        return webgl2ContextsCreated;
      },
      getTotalRenders() {
        return Object.values(hostsMap).reduce((sum, h) => sum + h.totalRenders, 0);
      },
      getHost(id: string) {
        return hostsMap[id] ?? null;
      },
      setToneMapping(id: string, preset: 'aces' | 'agx' | 'none') {
        const handler = toneMappingHandlers.get(id);
        if (!handler) return false;
        handler(preset);
        return true;
      },
    };
  }
}

export function registerProbeToneMappingHandler(
  id: string,
  handler: ((preset: 'aces' | 'agx' | 'none') => void) | null
): void {
  if (!isProbeEnabled()) return;
  ensureGlobalProbe();
  if (handler) {
    toneMappingHandlers.set(id, handler);
  } else {
    toneMappingHandlers.delete(id);
  }
}

export function recordWebGL2ContextCreated(): void {
  webgl2ContextsCreated += 1;
  ensureGlobalProbe();
}

export function updateRenderHostProbe(telemetry: RenderHostTelemetry): void {
  if (!isProbeEnabled()) return;
  ensureGlobalProbe();
  hostsMap[telemetry.id] = telemetry;
}

export function removeRenderHostProbe(id: string): void {
  if (!isProbeEnabled()) return;
  delete hostsMap[id];
}
