import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

interface GTAOPassInternalFields {
  normalRenderTarget?: THREE.WebGLRenderTarget;
  _renderGBuffer?: boolean;
}

/**
 * Fixed `three@0.160.0` `GTAOPass` wrapper (`S-6`).
 *
 * Addresses two bugs observed directly in `three/examples/jsm/postprocessing/GTAOPass.js`:
 * 1. Line 64 assigns typo `this.gtaoMaterial.definesPERSPECTIVE_CAMERA = ...` instead of `defines.PERSPECTIVE_CAMERA`.
 * 2. `dispose()` (lines 150–163) omits `gtaoMaterial`, `blendMaterial`, and owned `depthTexture` on internal G-buffer teardown.
 */
export class SafeGTAOPass extends GTAOPass {
  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    width?: number,
    height?: number,
    parameters?: { depthTexture?: THREE.DepthTexture; normalTexture?: THREE.Texture }
  ) {
    super(scene, camera, width, height, parameters);

    const isPerspective = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? 1 : 0;
    this.gtaoMaterial.defines.PERSPECTIVE_CAMERA = isPerspective;
    this.gtaoMaterial.needsUpdate = true;

    this.blendIntensity = 0.68;
    this.updateGtaoMaterial({
      radius: 0.42,
      distanceExponent: 1.8,
      thickness: 1.0,
      scale: 1.0,
      samples: 12,
    });
  }

  override dispose(): void {
    const internal = this as unknown as GTAOPassInternalFields;

    this.gtaoNoiseTexture?.dispose();
    this.pdNoiseTexture?.dispose();
    internal.normalRenderTarget?.dispose();
    this.gtaoRenderTarget?.dispose();
    this.pdRenderTarget?.dispose();

    if (internal._renderGBuffer && this.depthTexture) {
      this.depthTexture.dispose();
    }

    this.gtaoMaterial?.dispose();
    this.blendMaterial?.dispose();
    this.normalMaterial?.dispose();
    this.pdMaterial?.dispose();
    this.copyMaterial?.dispose();
    this.depthRenderMaterial?.dispose();
    this.fsQuad?.dispose();
  }
}
