import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import type { QualityConfig } from '../core/QualityManager';
import { SafeGTAOPass } from './SafeGTAOPass';

export interface PostBokehOptions {
  enabled: boolean;
  focus: number;
  aperture: number;
}

export interface PostPipelineOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  width: number;
  height: number;
  pixelRatio: number;
  quality: QualityConfig;
  mode: 'technical' | 'shaded' | 'realistic';
  bokeh?: PostBokehOptions;
}

export interface PostPipelineHandle {
  render: () => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setCamera: (camera: THREE.Camera) => void;
  setBokehParams: (focus: number, aperture: number) => void;
  dispose: () => void;
}

/**
 * EffectComposer post-processing pipeline (`S-6`, `A8`, `A9`, `S9-05`).
 * - Medium / High tiers compose `RenderPass -> [SafeGTAOPass] -> [BokehPass] -> OutputPass -> SMAAPass` (`A8`).
 * - Low / Technical tiers bypass composer and render direct-to-screen with hardware MSAA (`A8`).
 * - HDR Bloom is strictly disabled (`threshold > 1.0`, off in Stage 3 daylight scenes per `A9`).
 */
export function createPostPipeline(opts: PostPipelineOptions): PostPipelineHandle | null {
  const { renderer, scene, camera, width, height, pixelRatio, quality, mode, bokeh } = opts;

  if (!quality.useComposer || mode === 'technical') {
    return null;
  }

  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const bufW = Math.max(1, Math.round(safeW * pixelRatio));
  const bufH = Math.max(1, Math.round(safeH * pixelRatio));

  const renderTarget = new THREE.WebGLRenderTarget(bufW, bufH, {
    type: quality.renderTargetType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(safeW, safeH);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let gtaoPass: SafeGTAOPass | null = null;
  if (quality.useGtao) {
    gtaoPass = new SafeGTAOPass(scene, camera, bufW, bufH);
    composer.addPass(gtaoPass);
  }

  let bokehPass: BokehPass | null = null;
  if (bokeh?.enabled) {
    bokehPass = new BokehPass(scene, camera, {
      focus: bokeh.focus,
      aperture: bokeh.aperture,
      maxblur: 0.012,
    });
    bokehPass.setSize(bufW, bufH);
    composer.addPass(bokehPass);
  }

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let smaaPass: SMAAPass | null = null;
  if (quality.useSmaa) {
    smaaPass = new SMAAPass(bufW, bufH);
    composer.addPass(smaaPass);
  }

  return {
    render() {
      composer.render();
    },
    setSize(newWidth: number, newHeight: number, newPixelRatio: number) {
      const w = Math.max(1, Math.round(newWidth));
      const h = Math.max(1, Math.round(newHeight));
      composer.setPixelRatio(newPixelRatio);
      composer.setSize(w, h);
    },
    setCamera(nextCamera: THREE.Camera) {
      renderPass.camera = nextCamera;
      if (gtaoPass) {
        gtaoPass.camera = nextCamera;
        const isPersp = (nextCamera as THREE.PerspectiveCamera).isPerspectiveCamera ? 1 : 0;
        gtaoPass.gtaoMaterial.defines.PERSPECTIVE_CAMERA = isPersp;
        gtaoPass.gtaoMaterial.needsUpdate = true;
      }
      if (bokehPass) {
        bokehPass.camera = nextCamera;
      }
    },
    setBokehParams(focus: number, aperture: number) {
      if (!bokehPass) return;
      const uniforms = bokehPass.uniforms as Record<string, THREE.IUniform>;
      if (uniforms.focus) uniforms.focus.value = focus;
      if (uniforms.aperture) uniforms.aperture.value = aperture;
    },
    dispose() {
      for (const pass of composer.passes) {
        const disposablePass = pass as unknown as { dispose?: () => void };
        disposablePass.dispose?.();
      }
      composer.dispose();
      renderTarget.dispose();
    },
  };
}
