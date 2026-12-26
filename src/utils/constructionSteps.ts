import type {
  HighlightTarget,
  LineProblemParams,
  PlanometricParams,
  SideViewMode,
  SolidDimensions,
  SolidRotation,
  SolidType,
  StudioModule,
  TransferMethod,
} from '../types';

export interface ConstructionStep {
  id: string;
  title: string;
  explanation: string;
  /** Semantic primitive IDs drawn/revealed by this step (cumulative by default). */
  primitives: string[];
  /** Highlight targets emphasized in UI / viewport while on this step. */
  highlights: string[];
  /** Optional orthographic quadrant spotlight when active on Solid Studio. */
  quadrantHighlight?: HighlightTarget;
  hint: string;
}

export type ConstructionInput =
  | { kind: 'lines'; params: LineProblemParams }
  | { kind: 'planometric'; params: PlanometricParams }
  | {
      kind: 'orthographic';
      solidType: SolidType;
      solidName: string;
      dimensions: SolidDimensions;
      rotation: SolidRotation;
      transferMethod: TransferMethod;
      sideViewMode: SideViewMode;
    };

/**
 * Data-driven step-by-step engineering graphics construction engine (`S8-04`).
 * Supports Straight Lines (`lines`), Planometric Builder (`planometric`),
 * and First-Angle Orthographic Solids (`orthographic`).
 */
export function buildConstructionSteps(input: ConstructionInput): ConstructionStep[] {
  if (input.kind === 'lines') {
    const { trueLength, distHP, distVP, thetaHP, phiVP } = input.params;
    const isValid = thetaHP + phiVP <= 90;
    if (!isValid) {
      return [
        {
          id: 'lines-invalid',
          title: 'Angle Sum Constraint Check (θ + φ ≤ 90°)',
          explanation: `θ (${thetaHP}°) + φ (${phiVP}°) = ${thetaHP + phiVP}° exceeds 90°. A real line in 3D space cannot have the sum of inclinations to HP and VP above 90°.`,
          primitives: ['xy', 'a-proj'],
          highlights: ['XY Datum'],
          hint: 'Reduce θ or φ until θ + φ ≤ 90° so the loci intersect validly.',
        },
      ];
    }

    const thetaRad = (thetaHP * Math.PI) / 180;
    const phiRad = (phiVP * Math.PI) / 180;
    const lenFV = (trueLength * Math.cos(phiRad)).toFixed(1);
    const lenTV = (trueLength * Math.cos(thetaRad)).toFixed(1);

    return [
      {
        id: 'lines-step-1',
        title: 'Draw XY Reference Line & Locate End A',
        explanation: `Draw horizontal X–Y reference line separating V.P. above and H.P. below. Plot a' at ${distHP} mm above XY and a at ${distVP} mm below XY on one vertical projector.`,
        primitives: ['xy', 'a-proj'],
        highlights: ['XY Line', "a'", 'a'],
        hint: 'Distances from HP always appear in Front View (above XY); distances from VP appear in Top View (below XY).',
      },
      {
        id: 'lines-step-2',
        title: "Plot Front True Length (θ) & Top Locus of b1'",
        explanation: `From a', draw true length ${trueLength} mm inclined at θ = ${thetaHP}° to XY to locate b1'. Draw horizontal locus of b' through b1' and horizontal locus through a'.`,
        primitives: ['xy', 'a-proj', 'tl-fv', 'locus-b-prime'],
        highlights: ["a'b1' (TL)", "Locus of b'"],
        hint: 'When rotating a line parallel to VP, Front View reveals True Length (TL) and true inclination θ to HP.',
      },
      {
        id: 'lines-step-3',
        title: 'Plot Top True Length (φ) & Locus of b2',
        explanation: `From a, draw true length ${trueLength} mm inclined at φ = ${phiVP}° below horizontal to mark b2. Draw the horizontal locus line through b2.`,
        primitives: ['xy', 'a-proj', 'tl-fv', 'locus-b-prime', 'tl-tv', 'locus-b'],
        highlights: ['a–b2 (TL)', 'Locus of b'],
        hint: 'When a line is parallel to HP, Top View shows True Length (TL) and true angle φ to VP.',
      },
      {
        id: 'lines-step-4',
        title: 'Project Arcs & Join Apparent Views (FV & TV)',
        explanation: `Project b2 upward onto locus of a' to get apparent plan-rotation length (${lenFV} mm), swing arc with compass centered at a' to meet locus of b' at b'. Project b' straight down to locus of b to mark b, giving Front View a'b' (${lenFV} mm) and Top View ab (${lenTV} mm).`,
        primitives: [
          'xy',
          'a-proj',
          'tl-fv',
          'locus-b-prime',
          'tl-tv',
          'locus-b',
          'b-proj',
          'final-fv',
          'final-tv',
        ],
        highlights: ["a'b' (FV)", 'ab (TV)', "b'b Projector"],
        hint: "b' and b must always lie on the same vertical projector perpendicular to XY!",
      },
      {
        id: 'lines-step-5',
        title: 'Locate Horizontal (HT) & Vertical (VT) Traces',
        explanation:
          "Extend Top View ab to meet XY at h and project vertically onto Front View extension a'b' to locate HT. Extend Front View a'b' to meet XY at v' and project vertically to Top View extension ab to mark VT.",
        primitives: [
          'xy',
          'a-proj',
          'tl-fv',
          'locus-b-prime',
          'tl-tv',
          'locus-b',
          'b-proj',
          'final-fv',
          'final-tv',
          'traces',
        ],
        highlights: ['HT', 'VT', 'Final Projections'],
        hint: 'Traces are where the infinitely extended line pierces H.P. (front elevation height = 0) and V.P. (plan depth = 0).',
      },
    ];
  }

  if (input.kind === 'planometric') {
    const { baseX, baseY, blocks } = input.params;
    return [
      {
        id: 'plano-step-1',
        title: 'Set 45° / 45° Planometric Axes & True Z Vertical',
        explanation:
          'Lay X and Y plan axes at 45° left and 45° right from horizontal so 90° floor corners keep true square plan proportions while heights stay strictly vertical along Z.',
        primitives: ['axes', 'base'],
        highlights: ['X (45°)', 'Y (45°)', `Base ${baseX}×${baseY}`],
        hint: 'Unlike 30° isometric, planometric preserves undistorted 90° corners on the horizontal floor plane.',
      },
      {
        id: 'plano-step-2',
        title: `Locate ${blocks.length} Footprint Zones on Base Plate`,
        explanation: `Plot the 2D XY origin corners for ${blocks.length} blocks inside the ${baseX} × ${baseY} mm plan grid relative to origin (0, 0).`,
        primitives: ['axes', 'base', 'footprints'],
        highlights: ['2D Plan Reference', 'Block Footprints'],
        hint: 'Always verify x + dx ≤ baseX and y + dy ≤ baseY before extruding vertical edges.',
      },
      {
        id: 'plano-step-3',
        title: 'Extrude Vertical Z Heights & Painter-Sort Surfaces',
        explanation:
          'Project vertical Z edges straight upward from every footprint corner by each block’s dz height and connect top faces parallel to X/Y plan axes.',
        primitives: ['axes', 'base', 'footprints', 'extrusions'],
        highlights: blocks.map((b) => b.label),
        hint: 'Draw rear/background blocks first (`x + y` largest) so closer blocks occlude cleanly.',
      },
      {
        id: 'plano-step-4',
        title: 'Resolve Visible & Dashed Hidden Edges',
        explanation:
          'Heavy up visible foreground silhouettes and keep concealed back-corner edges dashed behind opaque faces.',
        primitives: ['axes', 'base', 'footprints', 'extrusions', 'hidden'],
        highlights: ['Visible Outlines', 'Hidden Back Edges'],
        hint: 'Switch to "3D Diorama" or "Presentation" view to inspect realistic shading and true 35.3° isometric comparison.',
      },
    ];
  }

  // Orthographic Solid First-Angle Construction Steps (`orthographic`)
  const { solidName, dimensions, rotation, transferMethod, sideViewMode } = input;
  const sideLabel =
    sideViewMode === 'right' ? 'Right-Hand Side View (RHSV)' : 'Left-Hand Side View (LHSV)';
  const transferLabel = transferMethod === 'miter' ? '45° Miter Line' : 'Compass Quarter Arcs';

  return [
    {
      id: 'ortho-step-1',
      title: `Place ${solidName} in First Quadrant (HP/VP Base)`,
      explanation: `Position the ${solidName} (${dimensions.length} × ${dimensions.width} × ${dimensions.height} mm) inside the First Quadrant so observer sees Front View on V.P. and Top View looking down onto H.P.`,
      primitives: ['planes', 'base-solid'],
      highlights: [
        'VP (Front)',
        'HP (Top)',
        `${dimensions.length}×${dimensions.width}×${dimensions.height}`,
      ],
      quadrantHighlight: 'fv',
      hint: 'In First-Angle Projection, the object sits between the observer and the projection planes.',
    },
    {
      id: 'ortho-step-2',
      title: `Apply Two-Stage Inclination (Tilt X=${rotation.x}°, Spin Y=${rotation.y}°)`,
      explanation: `Rotate the solid axes according to the problem inclination (X=${rotation.x}° to HP, Y=${rotation.y}° to VP) so true foreshortened outlines and slant contours take position.`,
      primitives: ['planes', 'base-solid', 'rotation'],
      highlights: [`Tilt X=${rotation.x}°`, `Spin Y=${rotation.y}°`],
      quadrantHighlight: 'tv',
      hint: 'Tilt relative to H.P. alters Front View elevation first; rotation relative to V.P. reorients Top View.',
    },
    {
      id: 'ortho-step-3',
      title: 'Drop Vertical Alignment Projectors Between FV & TV',
      explanation:
        'Connect matching corner vertices and circular extrema vertically between Quadrant 1 (Front View) and Quadrant 3 (Top View) along thin continuous construction projectors.',
      primitives: ['planes', 'base-solid', 'rotation', 'projectors'],
      highlights: ['FV–TV Alignment Projectors', 'Top View Plan'],
      quadrantHighlight: 'tv',
      hint: 'Every vertex X-coordinate must match vertically between Front View and Top View.',
    },
    {
      id: 'ortho-step-4',
      title: `Transfer Depth via ${transferLabel} to ${sideLabel}`,
      explanation: `Carry Y-depth coordinates from Top View across Quadrant 4 via ${transferLabel} and intersect with horizontal projectors from Front View to construct ${sideLabel}, marking occluded contours as dashed lines.`,
      primitives: ['planes', 'base-solid', 'rotation', 'projectors', 'side-view', 'hidden-lines'],
      highlights: [transferLabel, sideLabel, 'Dashed Hidden Edges'],
      quadrantHighlight: 'sv',
      hint: 'Darken visible outer profile edges firmly; check every occluded step/hole for dashed hidden edges.',
    },
  ];
}

export function getModuleLabelForConstruction(mod: StudioModule): string {
  if (mod === 'lines') return 'Straight Line Projections';
  if (mod === 'planometric') return 'Planometric Projection';
  return 'Orthographic Solid Projection';
}
