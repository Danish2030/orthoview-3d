import * as THREE from 'three';

export interface DisposableResource {
  dispose: () => void;
}

export interface TrackerCounts {
  geometries: number;
  materials: number;
  textures: number;
  renderTargets: number;
  disposables: number;
}

const MATERIAL_TEXTURE_SLOTS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularMap',
] as const;

/**
 * Deterministic registry for Three.js GPU allocations (`S-6`).
 * Guarantees complete teardown across scene rebuilds, mode changes, and context loss.
 */
export class ResourceTracker {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();
  private readonly renderTargets = new Set<THREE.WebGLRenderTarget>();
  private readonly disposables = new Set<DisposableResource>();

  trackGeometry<T extends THREE.BufferGeometry>(geom: T): T {
    this.geometries.add(geom);
    return geom;
  }

  trackTexture<T extends THREE.Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  trackRenderTarget<T extends THREE.WebGLRenderTarget>(target: T): T {
    this.renderTargets.add(target);
    return target;
  }

  trackDisposable<T extends DisposableResource>(item: T): T {
    this.disposables.add(item);
    return item;
  }

  trackMaterial<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    const record = mat as unknown as Record<string, unknown>;
    for (const slot of MATERIAL_TEXTURE_SLOTS) {
      const candidate = record[slot];
      if (candidate && typeof candidate === 'object' && 'isTexture' in candidate) {
        this.textures.add(candidate as THREE.Texture);
      }
    }
    const shaderLike = mat as unknown as {
      uniforms?: Record<string, { value?: unknown }>;
    };
    if (shaderLike.uniforms) {
      for (const u of Object.values(shaderLike.uniforms)) {
        if (u?.value && typeof u.value === 'object' && 'isTexture' in u.value) {
          this.textures.add(u.value as THREE.Texture);
        }
      }
    }
    return mat;
  }

  /**
   * Walks a scene or Object3D graph and registers all owned geometries, materials,
   * textures, and helper `.dispose()` hooks (excluding caller-owned `skipGeometries`).
   */
  trackObject3D(root: THREE.Object3D, skipGeometries?: ReadonlySet<THREE.BufferGeometry>): void {
    root.traverse((obj) => {
      const candidate = obj as THREE.Object3D & {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
        dispose?: () => void;
      };
      if (candidate.geometry && (!skipGeometries || !skipGeometries.has(candidate.geometry))) {
        this.trackGeometry(candidate.geometry);
      }
      if (candidate.material) {
        if (Array.isArray(candidate.material)) {
          candidate.material.forEach((m) => this.trackMaterial(m));
        } else {
          this.trackMaterial(candidate.material);
        }
      }
      if (obj !== root && typeof candidate.dispose === 'function' && !(obj as THREE.Mesh).isMesh) {
        this.trackDisposable(candidate as unknown as DisposableResource);
      }
    });
  }

  getCounts(): TrackerCounts {
    return {
      geometries: this.geometries.size,
      materials: this.materials.size,
      textures: this.textures.size,
      renderTargets: this.renderTargets.size,
      disposables: this.disposables.size,
    };
  }

  getTotalCount(): number {
    const c = this.getCounts();
    return c.geometries + c.materials + c.textures + c.renderTargets + c.disposables;
  }

  /**
   * Disposes every tracked GPU allocation once and clears internal sets to zero.
   */
  disposeAll(): void {
    for (const item of this.disposables) {
      try {
        item.dispose();
      } catch {
        // guard against already-disposed external helpers
      }
    }
    this.disposables.clear();

    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures.clear();

    for (const rt of this.renderTargets) {
      rt.dispose();
    }
    this.renderTargets.clear();

    for (const mat of this.materials) {
      mat.dispose();
    }
    this.materials.clear();

    for (const geom of this.geometries) {
      geom.dispose();
    }
    this.geometries.clear();
  }
}
