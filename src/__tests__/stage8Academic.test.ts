import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ResourceTracker } from '../render/core/ResourceTracker';
import { startAcademicTween } from '../render/controls/academicTween';
import {
  ACADEMIC_STYLE_PRESETS,
  buildAcademicStencilSectionGroup,
  buildProjectorLinesGroup,
  createThickSilhouetteEdges,
  resolveAcademicSolidMaterial,
} from '../render/scenes/academicSolidRig';
import {
  buildPlanometricDioramaScene,
  computeIsometricCameraPose,
  computePlanometricCameraPose,
} from '../render/scenes/planometricDioramaScene';
import { buildConstructionSteps } from '../utils/constructionSteps';
import { Q1_DEFAULT_LINE, Q2_DEFAULT_PLANOMETRIC } from '../utils/examBank';
import {
  computeWeakestTopic,
  createEmptyPracticeProgress,
  EXTENDED_QUIZ_QUESTIONS,
  PRACTICE_BADGES,
  recordPracticeAttempt,
  safeParsePracticeProgressJson,
  serializePracticeProgressJson,
} from '../utils/practiceProgress';

describe('Stage 8 Academic & Presentation Visual Upgrade (`S8-01`..`S8-05`)', () => {
  it('resolves all 5 academic style materials cleanly and releases 100% of tracked resources', () => {
    const tracker = new ResourceTracker();

    expect(ACADEMIC_STYLE_PRESETS).toHaveLength(5);
    for (const preset of ACADEMIC_STYLE_PRESETS) {
      const mat = resolveAcademicSolidMaterial({
        style: preset.id,
        isDark: false,
        tracker,
      });
      if (preset.id === 'glass') {
        expect(mat).toBeInstanceOf(THREE.MeshPhysicalMaterial);
        expect((mat as THREE.MeshPhysicalMaterial).transmission).toBeGreaterThan(0.5);
      } else {
        expect(mat).toBeInstanceOf(THREE.MeshStandardMaterial);
      }
    }

    const xrayMat = resolveAcademicSolidMaterial({
      style: 'polymer',
      isDark: true,
      isWireframe: true,
      isXRay: true,
      tracker,
    });
    expect(xrayMat.transparent).toBe(true);
    expect(xrayMat.depthWrite).toBe(false);

    expect(tracker.getTotalCount()).toBeGreaterThan(0);
    tracker.disposeAll();
    expect(tracker.getCounts()).toEqual({
      geometries: 0,
      materials: 0,
      textures: 0,
      renderTargets: 0,
      disposables: 0,
    });
  });

  it('builds thick silhouette edges, 2-pass stencil section cap + handle, and projector rays with 0 resource leaks', () => {
    const tracker = new ResourceTracker();
    const geom = tracker.trackGeometry(new THREE.BoxGeometry(40, 40, 40));

    const edges = createThickSilhouetteEdges({
      geometry: geom,
      thresholdAngleDeg: 18,
      color: '#111827',
      linewidthPx: 2.4,
      width: 800,
      height: 600,
      tracker,
    });
    expect(edges.line.name).toBe('AcademicThickSilhouetteEdges');
    edges.setResolution(1024, 768);
    expect(edges.material.resolution.x).toBe(1024);

    const stencilRig = buildAcademicStencilSectionGroup({
      geometry: geom,
      rotationEuler: new THREE.Euler(0.2, 0.4, 0),
      sectionAxis: 'y',
      sectionFlip: false,
      planeCenter: new THREE.Vector3(0, 10, 0),
      normal: new THREE.Vector3(0, -1, 0),
      cutPlaneSize: 90,
      isDark: true,
      accentColor: '#38bdf8',
      tracker,
    });
    expect(stencilRig.group.name).toBe('AcademicStencilSectionGroup');
    expect(stencilRig.capMesh.name).toBe('AcademicSectionHatchCap');
    expect(stencilRig.capMesh.renderOrder).toBe(3);
    expect(stencilRig.handleMesh.name).toBe('AcademicCutPlaneHandle');

    const projRig = buildProjectorLinesGroup({
      box: new THREE.Box3(new THREE.Vector3(-20, -20, -20), new THREE.Vector3(20, 20, 20)),
      boxSize: 120,
      unfoldRatio: 0.5,
      isDark: false,
      tracker,
    });
    expect(projRig.group.children.length).toBeGreaterThan(0);
    projRig.setDashOffset(1.2, true);

    expect(tracker.getTotalCount()).toBeGreaterThan(0);
    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('completes academicTween instantaneously under reduced-motion mode', () => {
    const onUpdate = vi.fn();
    const onComplete = vi.fn();

    const handle = startAcademicTween({
      durationMs: 420,
      reducedMotion: true,
      onUpdate,
      onComplete,
    });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(handle.isActive()).toBe(false);
  });

  it('constructs Planometric 3D diorama with true 35.26deg isometric math and 0 leaked resources', () => {
    const tracker = new ResourceTracker();
    const res = buildPlanometricDioramaScene({
      params: Q2_DEFAULT_PLANOMETRIC,
      mode: 'realistic',
      tier: 'high',
      isDark: false,
      presentationMode: true,
      anisotropy: 4,
      tracker,
    });

    expect(res.blockMeshCount).toBe(Q2_DEFAULT_PLANOMETRIC.blocks.length);
    expect(res.presentationBackdrop).toBe(true);
    expect(res.group.children.length).toBeGreaterThan(2);

    const isoPose = computeIsometricCameraPose(res.centerM, res.spanMaxM);
    const dx = isoPose.pos[0] - res.centerM[0];
    const dy = isoPose.pos[1] - res.centerM[1];
    const dz = isoPose.pos[2] - res.centerM[2];
    const elevRad = Math.atan2(dy, Math.hypot(dx, dz));
    const elevDeg = (elevRad * 180) / Math.PI;
    expect(elevDeg).toBeCloseTo(35.264, 2);

    const planoPose = computePlanometricCameraPose(res.centerM, res.spanMaxM);
    expect(planoPose.pos[1]).toBeGreaterThan(isoPose.pos[1]);

    expect(tracker.getTotalCount()).toBeGreaterThan(0);
    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('builds deterministic construction steps across Lines, Planometric, and Orthographic modules', () => {
    const lineSteps = buildConstructionSteps({ kind: 'lines', params: Q1_DEFAULT_LINE });
    expect(lineSteps).toHaveLength(5);
    expect(lineSteps[0].primitives).toContain('xy');
    expect(lineSteps[4].primitives).toContain('traces');

    const planoSteps = buildConstructionSteps({
      kind: 'planometric',
      params: Q2_DEFAULT_PLANOMETRIC,
    });
    expect(planoSteps).toHaveLength(4);
    expect(planoSteps[1].primitives).toContain('footprints');
    expect(planoSteps[3].primitives).toContain('hidden');

    const orthoSteps = buildConstructionSteps({
      kind: 'orthographic',
      solidType: 'hex-pyramid',
      solidName: 'Hexagonal Pyramid',
      dimensions: { length: 50, width: 50, height: 65 },
      rotation: { x: 0, y: 0, z: 0 },
      transferMethod: 'miter',
      sideViewMode: 'right',
    });
    expect(orthoSteps).toHaveLength(4);
    expect(orthoSteps[3].explanation).toContain('Right-Hand Side View');
  });

  it('tracks practice badges, weak-topic analytics, and rejects corrupted progress JSON imports', () => {
    expect(EXTENDED_QUIZ_QUESTIONS.length).toBeGreaterThanOrEqual(12);
    expect(PRACTICE_BADGES.length).toBeGreaterThanOrEqual(5);

    let state = createEmptyPracticeProgress();
    state = recordPracticeAttempt(state, {
      id: 's1',
      timestamp: '2026-12-08T10:00:00Z',
      mode: 'mock',
      topicFilter: 'all',
      correct: 10,
      total: 12,
      durationSec: 95,
      topicBreakdown: {
        'projection-rules': { correct: 4, total: 4 },
        'lines-traces': { correct: 3, total: 3 },
        'solids-sections': { correct: 3, total: 3 },
        planometric: { correct: 0, total: 2 },
      },
    });

    expect(state.earnedBadges).toContain('first-angle-explorer');
    expect(state.earnedBadges).toContain('trace-navigator');
    expect(state.earnedBadges).toContain('section-inspector');
    expect(state.earnedBadges).toContain('mock-sprinter');

    const weak = computeWeakestTopic(state);
    expect(weak?.topic).toBe('planometric');
    expect(weak?.accuracyPct).toBe(0);
    expect(weak?.studyModule).toBe('planometric');

    const roundTrip = safeParsePracticeProgressJson(serializePracticeProgressJson(state));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.state.bestMockPct).toBe(83);
      expect(roundTrip.state.attempts).toHaveLength(1);
    }

    expect(safeParsePracticeProgressJson('{bad json').ok).toBe(false);
    expect(safeParsePracticeProgressJson('{"version": 99, "attempts": []}').ok).toBe(false);
    expect(
      safeParsePracticeProgressJson(
        JSON.stringify({
          version: 1,
          attempts: [{ id: 'bad', timestamp: '2026', mode: 'mock', correct: 99, total: 5 }],
        })
      ).ok
    ).toBe(false);
  });
});
