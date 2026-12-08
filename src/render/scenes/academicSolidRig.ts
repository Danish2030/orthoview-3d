import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { RenderStyle } from '../../types';
import type { ResourceTracker } from '../core/ResourceTracker';
import { createSectionHatchTexture } from './elevationSectionRender';

export interface AcademicStylePreset {
  id: RenderStyle;
  label: string;
  shortDesc: string;
}

export const ACADEMIC_STYLE_PRESETS: readonly AcademicStylePreset[] = [
  { id: 'polymer', label: 'Technical Clay', shortDesc: 'Matte studio plaster clay' },
  { id: 'aluminum', label: 'Brushed Metal', shortDesc: 'Satin machined aluminium' },
  { id: 'glass', label: 'Transparent Acrylic', shortDesc: 'Refractive clear acrylic' },
  { id: 'anodized', label: 'Blueprint', shortDesc: 'Cobalt architectural finish' },
  { id: 'steel', label: 'Tool Steel', shortDesc: 'Dark brushed carbon steel' },
];

/**
 * Resolves curated Stage 8 Academic solid material finishes (`S8-01`).
 */
export function resolveAcademicSolidMaterial(params: {
  style: RenderStyle;
  isDark: boolean;
  isWireframe?: boolean;
  isXRay?: boolean;
  tracker: ResourceTracker;
}): THREE.Material {
  const { style, isDark, isWireframe = false, isXRay = false, tracker } = params;

  let mat: THREE.Material;
  if (style === 'aluminum') {
    mat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xd2dce6 : 0xe4eaf1,
      metalness: 0.88,
      roughness: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  } else if (style === 'steel') {
    mat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x64748b : 0x8795a7,
      metalness: 0.85,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  } else if (style === 'anodized') {
    mat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0ea5e9 : 0x0369a1,
      metalness: 0.28,
      roughness: 0.54,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  } else if (style === 'glass') {
    mat = new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x7dd3fc : 0x38bdf8,
      metalness: 0.04,
      roughness: 0.08,
      transmission: 0.72,
      ior: 1.49,
      thickness: 2.2,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  } else {
    // 'polymer' -> Technical Clay architectural matte finish
    mat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0xf1efe9,
      metalness: 0.04,
      roughness: 0.76,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  }

  if (isWireframe && 'wireframe' in mat) {
    (mat as THREE.MeshStandardMaterial).wireframe = true;
  }
  if (isXRay) {
    mat.transparent = true;
    mat.opacity = 0.32;
    mat.depthWrite = false;
  }

  return tracker.trackMaterial(mat);
}

export interface ThickSilhouetteResult {
  line: LineSegments2;
  material: LineMaterial;
  setResolution: (width: number, height: number) => void;
}

/**
 * Builds world-consistent `LineSegments2` + `LineMaterial` silhouette & crease outlines (`S8-01`)
 * so CAD edges remain crisp across styles (`linewidth >= 2 px` even where WebGL clamps `gl.lineWidth`).
 */
export function createThickSilhouetteEdges(params: {
  geometry: THREE.BufferGeometry;
  thresholdAngleDeg?: number;
  color: THREE.ColorRepresentation;
  linewidthPx?: number;
  width: number;
  height: number;
  clippingPlanes?: THREE.Plane[];
  tracker: ResourceTracker;
}): ThickSilhouetteResult {
  const {
    geometry,
    thresholdAngleDeg = 24,
    color,
    linewidthPx = 2.2,
    width,
    height,
    clippingPlanes = [],
    tracker,
  } = params;

  const rawEdges = tracker.trackGeometry(new THREE.EdgesGeometry(geometry, thresholdAngleDeg));
  const fatGeom = tracker.trackGeometry(new LineSegmentsGeometry().fromEdgesGeometry(rawEdges));
  const mat = new LineMaterial({
    color: new THREE.Color(color).getHex(),
    linewidth: linewidthPx,
    worldUnits: false,
    resolution: new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    clippingPlanes,
  });
  mat.clipping = clippingPlanes.length > 0;
  tracker.trackMaterial(mat);

  const line = new LineSegments2(fatGeom, mat);
  line.name = 'AcademicThickSilhouetteEdges';
  line.computeLineDistances();
  line.renderOrder = 1;

  return {
    line,
    material: mat,
    setResolution: (w: number, h: number) => {
      mat.resolution.set(Math.max(1, w), Math.max(1, h));
    },
  };
}

export interface StencilCutRigResult {
  group: THREE.Group;
  clipPlane: THREE.Plane;
  planeCenter: THREE.Vector3;
  capMesh: THREE.Mesh;
  handleMesh: THREE.Mesh;
  hatchTexture: THREE.Texture;
}

/**
 * Builds the Stage 8 stencil-capped hatched section cut rig (`S8-01`) + draggable cut-plane handle.
 * Renders a two-pass Stencil Wrap solid cap with world-space 45-degree hatch UVs cleanly
 * inside `SharedAcademicRenderer` / `Viewport3D`.
 */
export function buildAcademicStencilSectionGroup(params: {
  geometry: THREE.BufferGeometry;
  rotationEuler: THREE.Euler;
  sectionAxis: 'x' | 'y' | 'z';
  sectionFlip: boolean;
  planeCenter: THREE.Vector3;
  normal: THREE.Vector3;
  cutPlaneSize: number;
  isDark: boolean;
  accentColor: THREE.ColorRepresentation;
  tracker: ResourceTracker;
}): StencilCutRigResult {
  const {
    geometry,
    rotationEuler,
    sectionAxis,
    planeCenter,
    normal,
    cutPlaneSize,
    isDark,
    accentColor,
    tracker,
  } = params;

  const clipPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planeCenter);
  const group = new THREE.Group();
  group.name = 'AcademicStencilSectionGroup';

  // Two-pass Stencil Wrap matching solid's world transform (`rotationEuler`)
  const backStencilMat = tracker.trackMaterial(
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      clippingPlanes: [clipPlane],
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.IncrementWrapStencilOp,
      stencilZFail: THREE.IncrementWrapStencilOp,
      stencilZPass: THREE.IncrementWrapStencilOp,
    })
  );

  const frontStencilMat = tracker.trackMaterial(
    new THREE.MeshBasicMaterial({
      side: THREE.FrontSide,
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      clippingPlanes: [clipPlane],
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.DecrementWrapStencilOp,
      stencilZFail: THREE.DecrementWrapStencilOp,
      stencilZPass: THREE.DecrementWrapStencilOp,
    })
  );

  const backMesh = new THREE.Mesh(geometry, backStencilMat);
  backMesh.rotation.copy(rotationEuler);
  backMesh.renderOrder = 1;
  backMesh.frustumCulled = false;

  const frontMesh = new THREE.Mesh(geometry, frontStencilMat);
  frontMesh.rotation.copy(rotationEuler);
  frontMesh.renderOrder = 2;
  frontMesh.frustumCulled = false;

  group.add(backMesh, frontMesh);

  // World-space UV hatched cut-face cap quad oriented perpendicular to `normal`
  const capGeom = tracker.trackGeometry(new THREE.PlaneGeometry(cutPlaneSize, cutPlaneSize));
  const hatchTexture = createSectionHatchTexture(isDark, tracker);
  hatchTexture.repeat.set(cutPlaneSize / 16, cutPlaneSize / 16);

  const capMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: hatchTexture,
      color: isDark ? 0xe4e4e7 : 0xffffff,
      roughness: 0.85,
      metalness: 0.05,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.ZeroStencilOp,
      stencilZFail: THREE.ZeroStencilOp,
      stencilZPass: THREE.ZeroStencilOp,
    })
  );

  const capMesh = new THREE.Mesh(capGeom, capMat);
  capMesh.name = 'AcademicSectionHatchCap';
  capMesh.position.copy(planeCenter).addScaledVector(normal, 0.15);
  capMesh.lookAt(planeCenter.clone().add(normal));
  capMesh.renderOrder = 3;
  capMesh.frustumCulled = false;
  group.add(capMesh);

  // Subtle translucent section frame & draggable edge handle grip
  const framePlaneGeom = tracker.trackGeometry(new THREE.PlaneGeometry(cutPlaneSize, cutPlaneSize));
  const frameEdgeGeom = tracker.trackGeometry(new THREE.EdgesGeometry(framePlaneGeom));
  const frameEdgeMat = tracker.trackMaterial(
    new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.72,
    })
  );
  const frameEdges = new THREE.LineSegments(frameEdgeGeom, frameEdgeMat);
  frameEdges.position.copy(planeCenter);
  if (sectionAxis === 'x') {
    frameEdges.rotation.y = Math.PI / 2;
  } else if (sectionAxis === 'y') {
    frameEdges.rotation.x = Math.PI / 2;
  }
  frameEdges.renderOrder = 4;
  group.add(frameEdges);

  const handleGeom = tracker.trackGeometry(new THREE.CylinderGeometry(2.2, 2.2, 16, 12));
  const handleMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.5,
    })
  );
  const handleMesh = new THREE.Mesh(handleGeom, handleMat);
  handleMesh.name = 'AcademicCutPlaneHandle';
  handleMesh.position.copy(planeCenter);
  if (sectionAxis === 'x') {
    handleMesh.position.y += cutPlaneSize * 0.45;
    handleMesh.rotation.z = Math.PI / 2;
  } else if (sectionAxis === 'y') {
    handleMesh.position.x += cutPlaneSize * 0.45;
    handleMesh.rotation.x = Math.PI / 2;
  } else {
    handleMesh.position.x += cutPlaneSize * 0.45;
    handleMesh.rotation.z = Math.PI / 2;
  }
  handleMesh.renderOrder = 5;
  group.add(handleMesh);

  return {
    group,
    clipPlane,
    planeCenter: planeCenter.clone(),
    capMesh,
    handleMesh,
    hatchTexture,
  };
}

export interface ProjectorLinesResult {
  group: THREE.Group;
  material: THREE.LineDashedMaterial;
  setDashOffset: (offset: number, reducedMotion: boolean) => void;
}

/**
 * Builds dashed projection rays from key solid bounding vertices onto `VP` (`-Z`),
 * `HP` (`-Y`), and `RPP` (`+X`) planes (`S8-01`).
 */
export function buildProjectorLinesGroup(params: {
  box: THREE.Box3;
  boxSize: number;
  unfoldRatio: number;
  isDark: boolean;
  tracker: ResourceTracker;
}): ProjectorLinesResult {
  const { box, boxSize, unfoldRatio, isDark, tracker } = params;
  const half = boxSize * 0.5;
  const hpAngle = unfoldRatio * (Math.PI * 0.5);

  const pts: THREE.Vector3[] = [];
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
  ];

  for (const c of corners) {
    // Ray to VP (z = -half)
    pts.push(c.clone(), new THREE.Vector3(c.x, c.y, -half));
    // Ray to rotated HP resting around hinge (y = -half, z = -half)
    const localY = 0;
    const localZ = c.z + half;
    const rotY = localY * Math.cos(hpAngle) - localZ * Math.sin(hpAngle);
    const rotZ = localY * Math.sin(hpAngle) + localZ * Math.cos(hpAngle);
    pts.push(c.clone(), new THREE.Vector3(c.x, -half + rotY, -half + rotZ));
    // Ray to RPP (+half)
    pts.push(c.clone(), new THREE.Vector3(half, c.y, c.z));
  }

  const geom = tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(pts));
  const mat = tracker.trackMaterial(
    new THREE.LineDashedMaterial({
      color: isDark ? 0x38bdf8 : 0x0284c7,
      dashSize: 3.5,
      gapSize: 2.5,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );

  const lines = new THREE.LineSegments(geom, mat);
  lines.name = 'AcademicProjectorRays';
  lines.computeLineDistances();
  lines.renderOrder = 3;

  const group = new THREE.Group();
  group.name = 'AcademicProjectorLinesGroup';
  group.add(lines);

  return {
    group,
    material: mat,
    setDashOffset: (offset: number, reducedMotion: boolean) => {
      (mat as THREE.LineDashedMaterial & { dashOffset?: number }).dashOffset = reducedMotion
        ? 0
        : -offset;
    },
  };
}
