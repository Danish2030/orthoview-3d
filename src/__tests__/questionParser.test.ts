import { describe, expect, it } from 'vitest';
import { EXAM_BANK_24EST1004C } from '../utils/examBank';
import {
  parseEngineeringQuestion,
  parseLineQuestion,
  parsePlanometricQuestion,
  SAMPLE_QUESTIONS,
} from '../utils/questionParser';

describe('questionParser (20+ exam-style inputs)', () => {
  it('parses straight line questions with distances, HP/VP zero conditions and angles', () => {
    const q1 = parseEngineeringQuestion(
      'A line AB 60 mm long has one end in HP and 30 mm in front of VP, inclined at 30° to HP and 45° to VP.'
    );
    expect(q1.targetModule).toBe('lines');
    expect(q1.lineParams).toEqual({
      trueLength: 60,
      distHP: 0,
      distVP: 30,
      thetaHP: 30,
      phiVP: 45,
    });
    expect(q1.confidence).toBe('high');

    const q2 = parseLineQuestion(
      'A line PQ 85 mm long has end P 15 mm above HP and 25 mm in front of VP, inclined at 35 and 40 degrees to HP and VP respectively.'
    );
    expect(q2.params).toEqual({
      trueLength: 85,
      distHP: 15,
      distVP: 25,
      thetaHP: 35,
      phiVP: 40,
    });

    const q3 = parseLineQuestion(
      'Determine projections of straight line length 70 mm with end in VP and 20 mm above HP, theta = 50 deg, phi = 25 deg.'
    );
    expect(q3.params.trueLength).toBe(70);
    expect(q3.params.distVP).toBe(0);
    expect(q3.params.distHP).toBe(20);
    expect(q3.params.thetaHP).toBe(50);
    expect(q3.params.phiVP).toBe(25);
  });

  it('parses planometric base plates, explicit XYZ blocks, anchors and fallback defaults', () => {
    const p1 = parseEngineeringQuestion(
      'Draw the planometric view of the 120x60 mm base with X/Y/Z blocks 30/20/25 and 40/30/15.'
    );
    expect(p1.targetModule).toBe('planometric');
    expect(p1.planometricParams?.baseX).toBe(120);
    expect(p1.planometricParams?.baseY).toBe(60);
    expect(p1.planometricParams?.blocks).toHaveLength(2);
    expect(p1.planometricParams?.blocks[0]).toMatchObject({ dx: 30, dy: 20, dz: 25 });
    expect(p1.planometricParams?.blocks[1]).toMatchObject({ dx: 40, dy: 30, dz: 15 });

    const p2 = parsePlanometricQuestion(
      'Planometric base 100x80 with X/Y/Z = 20/20/30 at top-right and 30/20/15 at center.'
    );
    expect(p2.params.blocks[0]).toMatchObject({ x: 80, y: 60 });
    expect(p2.params.blocks[1]).toMatchObject({ x: 35, y: 30 });

    const pFallback = parsePlanometricQuestion('Draw a planometric projection sheet.');
    expect(pFallback.params.blocks.length).toBeGreaterThanOrEqual(3);
  });

  it('classifies diverse engineering solids, dimensions, inclinations and side view modes', () => {
    const cases: Array<{
      prompt: string;
      expectedSolid: string;
      expectedSide?: 'left' | 'right';
      expectedRotX?: number;
      expectedRotY?: number;
    }> = [
      {
        prompt:
          'A hexagonal pyramid of base edge 25 mm and axis 60 mm is inclined at 45° to HP and 40° to VP.',
        expectedSolid: 'hex-pyramid',
        expectedRotX: 45,
        expectedRotY: 40,
      },
      {
        prompt:
          'A pentagonal pyramid of base 30 mm and height 65 mm rests on HP inclined at 35° to HP.',
        expectedSolid: 'pent-pyramid',
        expectedRotX: 35,
      },
      {
        prompt: 'Draw projections of a square pyramid 50x50x65 mm resting on ground.',
        expectedSolid: 'square-pyramid',
      },
      {
        prompt: 'A hexagonal prism of base 30 mm and axis 70 mm inclined at 30 deg to VP.',
        expectedSolid: 'hex-prism',
        expectedRotY: 30,
      },
      {
        prompt: 'A square prism 35x35x70 mm stands vertically on HP.',
        expectedSolid: 'square-prism',
      },
      {
        prompt: 'Draw views of a frustum of a cone diameter 60 mm height 50 mm.',
        expectedSolid: 'cone-frustum',
      },
      {
        prompt: 'A cone of diameter 40 mm and axis 60 mm rests on its generator in HP.',
        expectedSolid: 'cone',
        expectedRotX: 72,
      },
      {
        prompt: 'Draw front view, top view and right side view of a machined bracket 100x64x75mm.',
        expectedSolid: 'machined-bracket',
        expectedSide: 'right',
      },
      {
        prompt: 'Draw the tapered slotted ribbed block 86x34x56 mm in LHSV.',
        expectedSolid: 'ribbed-block',
        expectedSide: 'left',
      },
      {
        prompt: 'Orthographic views of a stepped counterbore bushing diameter 55 mm length 60 mm.',
        expectedSolid: 'counterbore',
      },
      {
        prompt: 'Draw projections of a hollow cylinder pipe 50x50x55 mm.',
        expectedSolid: 'cylinder-hole',
      },
      {
        prompt: 'Draw 3 views of a precision machinist v-block 60x50x45 mm.',
        expectedSolid: 'v-block',
      },
      {
        prompt: 'A triangular prism 60x45x50 mm rests on one rectangular face on HP.',
        expectedSolid: 'tri-prism',
      },
      {
        prompt: 'Draw the u-channel slotted block 70x50x45 mm.',
        expectedSolid: 'u-block',
      },
      {
        prompt: 'Draw orthographic projection of an l-block stepped block 80x40x50 mm.',
        expectedSolid: 'l-block',
      },
    ];

    for (const testCase of cases) {
      const res = parseEngineeringQuestion(testCase.prompt);
      expect(res.targetModule).toBe('orthographic');
      expect(res.solidType).toBe(testCase.expectedSolid);
      if (testCase.expectedSide) {
        expect(res.sideViewMode).toBe(testCase.expectedSide);
      }
      if (testCase.expectedRotX !== undefined) {
        expect(res.rotation.x).toBe(testCase.expectedRotX);
      }
      if (testCase.expectedRotY !== undefined) {
        expect(res.rotation.y).toBe(testCase.expectedRotY);
      }
    }
  });

  it('routes every SAMPLE_QUESTIONS and EXAM_BANK_24EST1004C statement cleanly', () => {
    for (const sample of SAMPLE_QUESTIONS) {
      const parsed = parseEngineeringQuestion(sample.text);
      expect(['orthographic', 'lines', 'planometric']).toContain(parsed.targetModule);
      expect(parsed.notes.length).toBeGreaterThan(0);
      expect(parsed.understood.length).toBeGreaterThan(0);
    }

    for (const examQ of EXAM_BANK_24EST1004C) {
      const parsed = parseEngineeringQuestion(examQ.statement);
      expect(['orthographic', 'lines', 'planometric']).toContain(parsed.targetModule);
      expect(parsed.understood.length).toBeGreaterThan(0);
    }
  });

  it('handles 20 additional representative exam prompts and edge cases explicitly', () => {
    const edgeCases: Array<{
      label: string;
      prompt: string;
      module: 'orthographic' | 'lines' | 'planometric';
      solid?: string;
      check: (r: ReturnType<typeof parseEngineeringQuestion>) => void;
    }> = [
      {
        label: 'Line with respective HP/VP order & distances',
        prompt:
          'A line PQ 80 mm long has end P 15 mm and 25 mm above HP and in front of VP, inclined at 35° and 40° to HP and VP.',
        module: 'lines',
        check: (r) => {
          expect(r.lineParams).toEqual({
            trueLength: 80,
            distHP: 15,
            distVP: 25,
            thetaHP: 35,
            phiVP: 40,
          });
          expect(r.missingFields).toHaveLength(0);
          expect(r.unsupportedConditions).toHaveLength(0);
        },
      },
      {
        label: 'Line lying in VP and 20 mm above HP',
        prompt:
          'A line AB 70 mm long has end A 20 mm above HP and lies in VP, θ = 45° to HP, φ = 30° to VP.',
        module: 'lines',
        check: (r) => {
          expect(r.lineParams?.distHP).toBe(20);
          expect(r.lineParams?.distVP).toBe(0);
          expect(r.lineParams?.thetaHP).toBe(45);
          expect(r.lineParams?.phiVP).toBe(30);
        },
      },
      {
        label: 'Line impossible angles theta + phi > 90',
        prompt: 'A line AB 65 mm long lies in HP and VP inclined 60 deg to HP and 55 deg to VP.',
        module: 'lines',
        check: (r) => {
          expect(r.unsupportedConditions.some((u) => u.includes('exceeds 90°'))).toBe(true);
        },
      },
      {
        label: 'Line missing all parameters flags missingFields',
        prompt: 'Draw the projections and traces of a straight line.',
        module: 'lines',
        check: (r) => {
          expect(r.missingFields.length).toBeGreaterThanOrEqual(4);
          expect(r.confidence).toBe('low');
        },
      },
      {
        label: 'Line clamping extreme lengths',
        prompt:
          'Draw traces of line AB 500 mm long above HP 120 mm before VP 90 mm at 85° to HP and 88° to VP.',
        module: 'lines',
        check: (r) => {
          expect(r.lineParams?.trueLength).toBe(110);
          expect(r.lineParams?.distHP).toBe(50);
          expect(r.lineParams?.distVP).toBe(50);
          expect(r.lineParams?.thetaHP).toBe(80);
          expect(r.lineParams?.phiVP).toBe(80);
        },
      },
      {
        label: 'Planometric custom cube 30mm on 120x80 base',
        prompt: 'Draw planometric view of base of 120 by 80 mm with a cube of 30mm centered.',
        module: 'planometric',
        check: (r) => {
          expect(r.planometricParams?.baseX).toBe(120);
          expect(r.planometricParams?.baseY).toBe(80);
          expect(r.planometricParams?.blocks[0]).toMatchObject({ dx: 30, dy: 30, dz: 30 });
        },
      },
      {
        label: 'Planometric missing base size flags missing base',
        prompt: 'Planometric view with blocks 20/20/30 and 15/15/10.',
        module: 'planometric',
        check: (r) => {
          expect(r.missingFields.some((f) => f.includes('Base Plate'))).toBe(true);
          expect(r.planometricParams?.blocks).toHaveLength(2);
        },
      },
      {
        label: 'Cube equal side orthographic solid',
        prompt: 'Projections of a cube side 45 mm inclined 35 deg to HP.',
        module: 'orthographic',
        solid: 'square-prism',
        check: (r) => {
          expect(r.dimensions).toEqual({ length: 45, width: 45, height: 45 });
          expect(r.rotation.x).toBe(35);
        },
      },
      {
        label: 'Cone length of axis syntax',
        prompt: 'A cone base diameter 55 mm and length of axis 75 mm tilted 40° to HP.',
        module: 'orthographic',
        solid: 'cone',
        check: (r) => {
          expect(r.dimensions).toEqual({ length: 55, width: 55, height: 75 });
          expect(r.rotation.x).toBe(40);
        },
      },
      {
        label: 'Hexagonal prism with diameter/edge and long axis',
        prompt: 'Hexagonal prism base side 28 mm, 68 mm long axis inclined 50° to VP.',
        module: 'orthographic',
        solid: 'hex-prism',
        check: (r) => {
          expect(r.dimensions).toEqual({ length: 28, width: 28, height: 68 });
          expect(r.rotation.y).toBe(50);
        },
      },
      {
        label: 'Pentagonal pyramid negative angle normalization & dims',
        prompt: 'Pentagonal pyramid base edge 32 mm, altitude 72 mm resting on HP.',
        module: 'orthographic',
        solid: 'pent-pyramid',
        check: (r) => {
          expect(r.dimensions.length).toBe(32);
          expect(r.dimensions.height).toBe(72);
          expect(r.missingFields).toHaveLength(0);
        },
      },
      {
        label: 'Dimension clamping low/high bounds',
        prompt: 'Square prism of 5x8x999 mm standing on HP.',
        module: 'orthographic',
        solid: 'square-prism',
        check: (r) => {
          expect(r.dimensions).toEqual({ length: 15, width: 15, height: 150 });
        },
      },
      {
        label: 'Empty input safely warns without crash',
        prompt: '   ',
        module: 'orthographic',
        check: (r) => {
          expect(r.confidence).toBe('low');
          expect(r.missingFields.length).toBeGreaterThanOrEqual(2);
        },
      },
      {
        label: 'Unsupported: Development of lateral surface',
        prompt: 'Draw the development of lateral surface of a square prism side 40 mm axis 60 mm.',
        module: 'orthographic',
        solid: 'square-prism',
        check: (r) => {
          expect(r.unsupportedConditions.some((u) => u.includes('Surface development'))).toBe(true);
        },
      },
      {
        label: 'Unsupported: Interpenetration of cylinders',
        prompt: 'Draw curves of interpenetration of two cylinders diameter 50 mm height 80 mm.',
        module: 'orthographic',
        solid: 'cylinder-hole',
        check: (r) => {
          expect(r.unsupportedConditions.some((u) => u.includes('interpenetration'))).toBe(true);
        },
      },
      {
        label: 'Unsupported: Auxiliary inclined plane (AIP)',
        prompt:
          'Projections of a hexagonal pyramid base 30 mm axis 60 mm on an auxiliary inclined plane at 45°.',
        module: 'orthographic',
        solid: 'hex-pyramid',
        check: (r) => {
          expect(r.unsupportedConditions.some((u) => u.includes('Auxiliary'))).toBe(true);
        },
      },
      {
        label: 'Unsupported: Section plane / true shape notice',
        prompt:
          'A cone base 50 mm height 65 mm cut by a section plane to find true shape of section.',
        module: 'orthographic',
        solid: 'cone',
        check: (r) => {
          expect(r.unsupportedConditions.some((u) => u.includes('Stencil Section'))).toBe(true);
        },
      },
      {
        label: 'Unsupported: Sphere / Tetrahedron specialized solid notice',
        prompt: 'Orthographic projections of a regular tetrahedron of 45 mm edge.',
        module: 'orthographic',
        check: (r) => {
          expect(r.unsupportedConditions.some((u) => u.includes('tetrahedron'))).toBe(true);
        },
      },
      {
        label: 'Solid missing dimensions explicitly listed in missingFields',
        prompt: 'Draw orthographic views of a machined bracket in RHSV.',
        module: 'orthographic',
        solid: 'machined-bracket',
        check: (r) => {
          expect(r.sideViewMode).toBe('right');
          expect(
            r.missingFields.some((f) => f.includes('Dimensions') || f.includes('L / W / H'))
          ).toBe(true);
        },
      },
      {
        label: 'Ambiguous noun-less prompt flags solid + dims missing',
        prompt: 'Make an engineering drawing for tomorrow homework.',
        module: 'orthographic',
        check: (r) => {
          expect(r.confidence).toBe('low');
          expect(r.missingFields.length).toBeGreaterThanOrEqual(2);
        },
      },
    ];

    expect(edgeCases.length).toBeGreaterThanOrEqual(20);
    for (const tc of edgeCases) {
      const result = parseEngineeringQuestion(tc.prompt);
      expect(result.targetModule, tc.label).toBe(tc.module);
      if (tc.solid) {
        expect(result.solidType, tc.label).toBe(tc.solid);
      }
      tc.check(result);
    }
  });
});
