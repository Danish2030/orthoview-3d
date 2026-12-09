import * as THREE from 'three';
import type { Point2D, ProProjectState, ProRoom } from '../../types/pro';
import { computeBuildingMetrics, type UnifiedBuildingMetrics } from '../../utils/proMetrics';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmToM } from '../core/units';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import { applyWorldSpaceBoxUVs } from '../materials/uv';
import { buildBuildingScene, type BuildingRenderMode } from './buildingScene';

export interface PlottedSiteRoom2D {
  roomId: string;
  name: string;
  polygonMm: Point2D[];
  centroidMm: Point2D;
  widthMm: number;
  depthMm: number;
  floorIndex: number;
}

export interface SiteFootprintTransform {
  offsetXMm: number;
  offsetYMm: number;
  envelopeMinXMm: number;
  envelopeMinYMm: number;
  envelopeMaxXMm: number;
  envelopeMaxYMm: number;
  drawnMinXMm: number;
  drawnMinYMm: number;
  drawnMaxXMm: number;
  drawnMaxYMm: number;
  fitsSetbackEnvelope: boolean;
  hasZeroBuildableArea: boolean;
  plottedRooms: PlottedSiteRoom2D[];
  wallSegmentsMm: ReadonlyArray<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    isExterior: boolean;
  }>;
}

/**
 * Resolves the active rooms for `floorIndex` consistently with `resolveProjectFloors` (`S7-04`).
 */
export function getRoomsForFloorIndex(project: ProProjectState, floorIndex: number): ProRoom[] {
  const explicit = project.floorPlans?.find((f) => f.floorIndex === floorIndex);
  return explicit?.rooms && explicit.rooms.length > 0 ? explicit.rooms : project.rooms;
}

/**
 * Pure footprint & envelope alignment calculator (`S7-04`, zero duplicated metrics).
 * Consumes `computeBuildingMetrics(project)` directly and maps the ground-floor
 * rooms & walls cleanly onto the plot buildable envelope.
 */
export function computeSiteFootprintTransform(
  project: ProProjectState,
  precomputedMetrics?: UnifiedBuildingMetrics
): SiteFootprintTransform {
  const metrics = precomputedMetrics ?? computeBuildingMetrics(project);
  const site = project.sitePlot;
  const groundFloor = metrics.floorMetrics[0];
  const groundRoomList = getRoomsForFloorIndex(project, 0);
  const roomNameById = new Map<string, string>(groundRoomList.map((r) => [r.id, r.name]));

  const hasZeroBuildableArea = metrics.hasZeroBuildableArea;
  const envelopeMinXMm = hasZeroBuildableArea ? 0 : site.setbackLeftMm;
  const envelopeMinYMm = hasZeroBuildableArea ? 0 : site.setbackFrontMm;
  const envelopeMaxXMm = hasZeroBuildableArea
    ? site.plotWidthMm
    : site.setbackLeftMm + metrics.buildableWidthMm;
  const envelopeMaxYMm = hasZeroBuildableArea
    ? site.plotDepthMm
    : site.setbackFrontMm + metrics.buildableDepthMm;

  const envCenterXMm = (envelopeMinXMm + envelopeMaxXMm) * 0.5;
  const envCenterYMm = (envelopeMinYMm + envelopeMaxYMm) * 0.5;
  const bldgCenterXMm = (metrics.minX + metrics.maxX) * 0.5;
  const bldgCenterYMm = (metrics.minY + metrics.maxY) * 0.5;

  const offsetXMm = envCenterXMm - bldgCenterXMm;
  const offsetYMm = envCenterYMm - bldgCenterYMm;

  const plottedRooms: PlottedSiteRoom2D[] = [];
  if (groundFloor) {
    for (const rm of groundFloor.geom.roomMetrics) {
      const shiftedPoly = rm.polygon.map((p) => ({
        x: p.x + offsetXMm,
        y: p.y + offsetYMm,
      }));
      let minPx = Infinity;
      let maxPx = -Infinity;
      let minPy = Infinity;
      let maxPy = -Infinity;
      for (const p of shiftedPoly) {
        if (p.x < minPx) minPx = p.x;
        if (p.x > maxPx) maxPx = p.x;
        if (p.y < minPy) minPy = p.y;
        if (p.y > maxPy) maxPy = p.y;
      }
      plottedRooms.push({
        roomId: rm.roomId,
        name: roomNameById.get(rm.roomId) || rm.roomId,
        polygonMm: shiftedPoly,
        centroidMm: {
          x: rm.centroid.x + offsetXMm,
          y: rm.centroid.y + offsetYMm,
        },
        widthMm: Math.max(0, maxPx - minPx),
        depthMm: Math.max(0, maxPy - minPy),
        floorIndex: 0,
      });
    }
  }

  const wallSegmentsMm = (groundFloor?.geom.walls ?? []).map((w) => ({
    x0: w.x0 + offsetXMm,
    y0: w.y0 + offsetYMm,
    x1: w.x1 + offsetXMm,
    y1: w.y1 + offsetYMm,
    isExterior: w.kind === 'exterior',
  }));

  return {
    offsetXMm,
    offsetYMm,
    envelopeMinXMm,
    envelopeMinYMm,
    envelopeMaxXMm,
    envelopeMaxYMm,
    drawnMinXMm: metrics.minX + offsetXMm,
    drawnMinYMm: metrics.minY + offsetYMm,
    drawnMaxXMm: metrics.maxX + offsetXMm,
    drawnMaxYMm: metrics.maxY + offsetYMm,
    fitsSetbackEnvelope: metrics.footprintFitsSetbackEnvelope,
    hasZeroBuildableArea,
    plottedRooms,
    wallSegmentsMm,
  };
}

export interface SiteEnvelope3DMetrics {
  plotWidthM: number;
  plotDepthM: number;
  roadWidthM: number;
  envelopeWidthM: number;
  envelopeDepthM: number;
  envelopeHeightM: number;
  envelopeCenterXM: number;
  envelopeCenterZM: number;
  buildingHeightM: number;
  fitsSetbackEnvelope: boolean;
  hasZeroBuildableArea: boolean;
}

export function computeSiteEnvelope3DMetrics(
  project: ProProjectState,
  precomputedMetrics?: UnifiedBuildingMetrics
): SiteEnvelope3DMetrics {
  const metrics = precomputedMetrics ?? computeBuildingMetrics(project);
  const site = project.sitePlot;
  const levels = project.buildingLevels;
  const plinthMm = Math.max(0, levels.plinthHeightMm ?? 450);
  const floorHMm = Math.max(2000, levels.floorHeightMm ?? 3000);
  const slabTMm = Math.max(80, levels.slabThicknessMm ?? 125);
  const parapetMm = Math.max(0, levels.parapetHeightMm ?? 900);
  const proposedFloors = Math.max(1, site.proposedFloors || metrics.numFloors);

  const envelopeHeightMm = plinthMm + proposedFloors * (floorHMm + slabTMm) + parapetMm;
  const envelopeWidthM = mmToM(metrics.buildableWidthMm);
  const envelopeDepthM = mmToM(metrics.buildableDepthMm);

  return {
    plotWidthM: mmToM(site.plotWidthMm),
    plotDepthM: mmToM(site.plotDepthMm),
    roadWidthM: Math.max(3.6, mmToM(site.roadWidthMm)),
    envelopeWidthM,
    envelopeDepthM,
    envelopeHeightM: mmToM(envelopeHeightMm),
    envelopeCenterXM: mmToM(site.setbackLeftMm + metrics.buildableWidthMm * 0.5),
    envelopeCenterZM: mmToM(site.setbackFrontMm + metrics.buildableDepthMm * 0.5),
    buildingHeightM: mmToM(metrics.totalHeightAboveGlMm),
    fitsSetbackEnvelope: metrics.footprintFitsSetbackEnvelope,
    hasZeroBuildableArea: metrics.hasZeroBuildableArea,
  };
}

export interface BuiltSiteVolumeSceneResult {
  group: THREE.Group;
  envelopeMesh: THREE.Mesh | null;
  envelopeEdges: THREE.LineSegments | null;
  envelopeMetrics: SiteEnvelope3DMetrics;
  floorCountRendered: number;
}

/**
 * Builds the Stage 7 Site Plan 3D Setback Envelope scene strictly in metres (`S7-04`, `A12`):
 * - Plot grass ground plane receiving sun shadows + abutting front road + front compound gate
 * - Full multi-storey real building geometry from `buildBuildingScene` + `resolveProjectFloors`
 * - Translucent allowable volumetric setback box (`depthWrite: false`) + dashed/crisp edge wireframe
 */
export function buildSiteVolumeScene(params: {
  scene: THREE.Scene;
  project: ProProjectState;
  mode: BuildingRenderMode;
  tier: Exclude<ResolvedQualityTier, 'technical-only'>;
  isDark: boolean;
  accentHex: string;
  anisotropy: number;
  tracker: ResourceTracker;
}): BuiltSiteVolumeSceneResult {
  const { scene, project, mode, tier, isDark, accentHex, anisotropy, tracker } = params;
  const metrics = computeBuildingMetrics(project);
  const footprint = computeSiteFootprintTransform(project, metrics);
  const envMetrics = computeSiteEnvelope3DMetrics(project, metrics);

  const root = new THREE.Group();
  root.name = 'SiteVolumeSceneRoot';

  const plotW = envMetrics.plotWidthM;
  const plotD = envMetrics.plotDepthM;
  const roadW = envMetrics.roadWidthM;
  const roadGapM = 0.9;

  // Surrounding terrain apron
  const apronW = plotW + 10;
  const apronD = plotD + roadW + 10;
  const apronGeom = tracker.trackGeometry(new THREE.BoxGeometry(apronW, 0.14, apronD));
  applyWorldSpaceBoxUVs(apronGeom, 4);
  const apronMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isDark ? 0x181c22 : 0xe2e8f0,
      roughness: 0.96,
      metalness: 0,
    })
  );
  const apronMesh = new THREE.Mesh(apronGeom, apronMat);
  apronMesh.name = 'SiteApronGround';
  apronMesh.position.set(plotW * 0.5, -0.075, plotD * 0.5 - roadW * 0.35);
  apronMesh.receiveShadow = true;
  root.add(apronMesh);

  // Plot terrain pad inside plot boundary
  const plotMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('grass', { anisotropy, tracker, tier })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x1e3326 : 0xbce3bd,
            roughness: 0.92,
            metalness: 0,
          })
        );
  const plotGeom = tracker.trackGeometry(new THREE.BoxGeometry(plotW, 0.08, plotD));
  applyWorldSpaceBoxUVs(plotGeom, PBR_MATERIAL_LIBRARY['grass'].tileSizeM);
  const plotMesh = new THREE.Mesh(plotGeom, plotMat);
  plotMesh.name = 'SitePlotTurf';
  plotMesh.position.set(plotW * 0.5, 0.04, plotD * 0.5);
  plotMesh.receiveShadow = true;
  root.add(plotMesh);

  // Plot boundary lines & compound perimeter with front gate opening
  const boundaryBox = tracker.trackGeometry(new THREE.BoxGeometry(plotW, 0.09, plotD));
  const boundaryEdgesGeom = tracker.trackGeometry(new THREE.EdgesGeometry(boundaryBox));
  const boundaryLineMat = tracker.trackMaterial(
    new THREE.LineBasicMaterial({ color: isDark ? 0x38bdf8 : 0x0f172a })
  );
  const boundaryLines = new THREE.LineSegments(boundaryEdgesGeom, boundaryLineMat);
  boundaryLines.position.set(plotW * 0.5, 0.045, plotD * 0.5);
  root.add(boundaryLines);

  // Abutting public road along Front (Z < 0)
  const roadMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('asphalt', { anisotropy, tracker, tier })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x27272a : 0x64748b,
            roughness: 0.88,
            metalness: 0.02,
          })
        );
  const roadLenX = plotW + 6;
  const roadCenterZ = -(roadGapM + roadW * 0.5);
  const roadGeom = tracker.trackGeometry(new THREE.BoxGeometry(roadLenX, 0.1, roadW));
  applyWorldSpaceBoxUVs(roadGeom, PBR_MATERIAL_LIBRARY['asphalt'].tileSizeM);
  const roadMesh = new THREE.Mesh(roadGeom, roadMat);
  roadMesh.name = 'SiteAbuttingRoad';
  roadMesh.position.set(plotW * 0.5, 0.05, roadCenterZ);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  // Road center lane stripe
  const stripeGeom = tracker.trackGeometry(new THREE.BoxGeometry(roadLenX - 1.2, 0.015, 0.14));
  const stripeMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 })
  );
  const stripeMesh = new THREE.Mesh(stripeGeom, stripeMat);
  stripeMesh.position.set(plotW * 0.5, 0.105, roadCenterZ);
  root.add(stripeMesh);

  // Front vehicular gate at Z = 0
  const gateWidthM = Math.min(3.8, Math.max(2.6, plotW * 0.28));
  const gateCenterX = plotW * 0.5;
  const gateMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('brushed-steel', { anisotropy, tracker, tier })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.7 })
        );
  const gatePanelGeom = tracker.trackGeometry(new THREE.BoxGeometry(gateWidthM, 1.35, 0.08));
  const gatePanel = new THREE.Mesh(gatePanelGeom, gateMat);
  gatePanel.name = 'SiteFrontGate';
  gatePanel.position.set(gateCenterX, 0.72, 0.06);
  gatePanel.castShadow = tier !== 'low';
  gatePanel.receiveShadow = true;
  root.add(gatePanel);

  // Low front/side compound wall pillars framing gate
  const pillarMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('plaster-warm', { anisotropy, tracker, tier })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x52525b : 0xd4d4d8,
            roughness: 0.75,
          })
        );
  const pillarOffsets = [
    gateCenterX - gateWidthM * 0.5 - 0.2,
    gateCenterX + gateWidthM * 0.5 + 0.2,
  ];
  for (const px of pillarOffsets) {
    const pg = tracker.trackGeometry(new THREE.BoxGeometry(0.32, 1.55, 0.32));
    const pm = new THREE.Mesh(pg, pillarMat);
    pm.position.set(px, 0.82, 0.12);
    pm.castShadow = tier !== 'low';
    pm.receiveShadow = true;
    root.add(pm);
  }

  // Real building storeys stacked cleanly in plotted coordinates
  const floorCount = Math.max(1, metrics.numFloors);
  const plinthM = mmToM(Math.max(0, project.buildingLevels.plinthHeightMm ?? 450));
  const floorHM = mmToM(Math.max(2000, project.buildingLevels.floorHeightMm ?? 3000));
  const slabTM = mmToM(Math.max(80, project.buildingLevels.slabThicknessMm ?? 125));
  const offXM = mmToM(footprint.offsetXMm);
  const offZM = mmToM(footprint.offsetYMm);

  // Plinth base mass aligned under ground floor
  const bSpanXM = Math.max(1, mmToM(metrics.totalWidthMm));
  const bSpanZM = Math.max(1, mmToM(metrics.totalDepthMm));
  const bCenterXM = mmToM(metrics.minX + metrics.totalWidthMm * 0.5) + offXM;
  const bCenterZM = mmToM(metrics.minY + metrics.totalDepthMm * 0.5) + offZM;
  if (plinthM > 0.02) {
    const plinthGeom = tracker.trackGeometry(new THREE.BoxGeometry(bSpanXM, plinthM, bSpanZM));
    applyWorldSpaceBoxUVs(plinthGeom, PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM);
    const plinthMat =
      mode === 'realistic'
        ? buildPbrMaterialForPreset('rcc-concrete', { anisotropy, tracker, tier })
        : tracker.trackMaterial(
            new THREE.MeshStandardMaterial({
              color: isDark ? 0x3f3f46 : 0x94a3b8,
              roughness: 0.82,
            })
          );
    const plinthMesh = new THREE.Mesh(plinthGeom, plinthMat);
    plinthMesh.name = 'SiteBuildingPlinth';
    plinthMesh.position.set(bCenterXM, 0.08 + plinthM * 0.5, bCenterZM);
    plinthMesh.castShadow = tier !== 'low';
    plinthMesh.receiveShadow = true;
    root.add(plinthMesh);
  }

  let floorCountRendered = 0;
  for (let idx = 0; idx < floorCount; idx += 1) {
    const floorRooms = getRoomsForFloorIndex(project, idx);
    if (floorRooms.length === 0) continue;
    const floorScene = new THREE.Scene();
    const isTopFloor = idx === floorCount - 1;
    const builtFloor = buildBuildingScene({
      scene: floorScene,
      rooms: floorRooms,
      floorHeightMm: project.buildingLevels.floorHeightMm || 3000,
      isDark,
      showWalls: true,
      showDoors: idx === 0,
      mode,
      anisotropy,
      tracker,
      tier,
      renderMaterials: project.render?.materials,
      renderPaintColors: project.render?.paintColors,
      exteriorConfig: isTopFloor
        ? project.render?.exterior
        : { ...project.render?.exterior, roofType: 'flat', showBalcony: false },
    });
    builtFloor.group.position.set(offXM, 0.08 + plinthM + idx * (floorHM + slabTM), offZM);
    root.add(builtFloor.group);
    floorCountRendered += 1;
  }

  // Translucent 3D Max Buildable Setback Envelope Volume (`depthWrite: false`)
  let envelopeMesh: THREE.Mesh | null = null;
  let envelopeEdges: THREE.LineSegments | null = null;
  if (
    !envMetrics.hasZeroBuildableArea &&
    envMetrics.envelopeWidthM > 0.2 &&
    envMetrics.envelopeDepthM > 0.2
  ) {
    const envGeom = tracker.trackGeometry(
      new THREE.BoxGeometry(
        envMetrics.envelopeWidthM,
        envMetrics.envelopeHeightM,
        envMetrics.envelopeDepthM
      )
    );
    const fits = envMetrics.fitsSetbackEnvelope;
    const envColor = new THREE.Color(fits ? accentHex : '#ef4444');
    const envMat = tracker.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        color: envColor,
        transparent: true,
        opacity: fits ? 0.16 : 0.22,
        roughness: 0.2,
        metalness: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    envelopeMesh = new THREE.Mesh(envGeom, envMat);
    envelopeMesh.name = 'SiteSetbackEnvelopeVolume';
    envelopeMesh.position.set(
      envMetrics.envelopeCenterXM,
      0.08 + envMetrics.envelopeHeightM * 0.5,
      envMetrics.envelopeCenterZM
    );
    envelopeMesh.renderOrder = 3;
    envelopeMesh.castShadow = false;
    envelopeMesh.receiveShadow = true;

    const edgeGeom = tracker.trackGeometry(new THREE.EdgesGeometry(envGeom));
    const edgeMat = tracker.trackMaterial(
      new THREE.LineBasicMaterial({
        color: fits ? envColor : 0xdc2626,
        transparent: true,
        opacity: 0.9,
      })
    );
    envelopeEdges = new THREE.LineSegments(edgeGeom, edgeMat);
    envelopeEdges.name = 'SiteSetbackEnvelopeEdges';
    envelopeEdges.position.copy(envelopeMesh.position);
    envelopeEdges.renderOrder = 4;

    root.add(envelopeMesh, envelopeEdges);
  }

  scene.add(root);

  return {
    group: root,
    envelopeMesh,
    envelopeEdges,
    envelopeMetrics: envMetrics,
    floorCountRendered,
  };
}
