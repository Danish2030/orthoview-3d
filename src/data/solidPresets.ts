import type { CompositePartSpec, SolidDimensions, SolidType } from '../types';

export const DEFAULT_SLOTTED_CYLINDER_SPEC: CompositePartSpec = {
  baseLength: 140,
  baseWidth: 50,
  baseThickness: 10,
  hasEndSlots: true,
  slotDepth: 30,
  slotWidth: 20,
  bossShape: 'cylinder',
  bossDiameter: 64,
  bossDepth: 64,
  totalHeight: 50,
  hasHole: true,
  holeDiameter: 40,
  holeDepth: 24,
};

export interface SolidPresetItem {
  id: SolidType;
  name: string;
  category: string;
  description: string;
  defaultDimensions: SolidDimensions;
  iconName: string;
}

export const SOLID_PRESETS: SolidPresetItem[] = [
  {
    id: 'l-block',
    name: 'Stepped L-Block (Machined)',
    category: 'Prismatic Solids',
    description:
      'Precision milled L-bracket with corner chamfers. Illustrates visible steps and profile alignment.',
    defaultDimensions: { length: 60, width: 40, height: 50 },
    iconName: 'CornerDownRight',
  },
  {
    id: 'u-block',
    name: 'Slotted U-Channel Block',
    category: 'Prismatic Solids',
    description:
      'Milled U-channel with longitudinal slot. Features crucial interior hidden lines in front and side views.',
    defaultDimensions: { length: 60, width: 50, height: 45 },
    iconName: 'SplitSquareVertical',
  },
  {
    id: 'hex-prism',
    name: 'Hexagonal Prism (ISO Standard)',
    category: 'Polyhedra',
    description:
      'Regular 6-sided prism. Demonstrates corner generators, face visibility, and symmetry axes.',
    defaultDimensions: { length: 50, width: 50, height: 60 },
    iconName: 'Hexagon',
  },
  {
    id: 'square-pyramid',
    name: 'Square Pyramid',
    category: 'Pyramids',
    description:
      'Square base with sloping triangular faces meeting at the vertex. Shows diagonal ridge lines in plan.',
    defaultDimensions: { length: 50, width: 50, height: 65 },
    iconName: 'Pyramid',
  },
  {
    id: 'cone-frustum',
    name: 'Frustum of a Cone (ISO Symbol)',
    category: 'Conics',
    description:
      'Truncated cone standard. This exact solid defines the official ISO First-Angle Projection symbol!',
    defaultDimensions: { length: 60, width: 60, height: 50 },
    iconName: 'Cone',
  },
  {
    id: 'counterbore',
    name: 'Counterbore Bushing (Dual Step)',
    category: 'Turned Parts',
    description:
      'Turned cylindrical component with stepped counterbore. Tests multi-tier hidden lines and concentric circles.',
    defaultDimensions: { length: 55, width: 55, height: 60 },
    iconName: 'CircleDot',
  },
  {
    id: 'cylinder-hole',
    name: 'Hollow Cylinder (Bushing)',
    category: 'Hollow Solids',
    description:
      'Solid cylinder with axial through-bore. Essential for practicing interior hidden lines and centerlines.',
    defaultDimensions: { length: 50, width: 50, height: 55 },
    iconName: 'CircleDot',
  },
  {
    id: 'v-block',
    name: 'Machinist V-Block (90° Groove)',
    category: 'Mechanical Fixtures',
    description:
      'Precision workshop locating fixture with 90° V-groove and central relief hole for clamping round bars.',
    defaultDimensions: { length: 60, width: 50, height: 45 },
    iconName: 'Spline',
  },
  {
    id: 'tri-prism',
    name: 'Triangular Prism',
    category: 'Polyhedra',
    description:
      'Equilateral triangular cross-section extruded horizontally. Ideal for learning apex projection.',
    defaultDimensions: { length: 60, width: 45, height: 50 },
    iconName: 'Triangle',
  },
  {
    id: 'square-prism',
    name: 'Square Prism (Q5 Base)',
    category: 'Prismatic Solids',
    description:
      'Regular square-base prism for vertical, inclined, and section-development problems.',
    defaultDimensions: { length: 30, width: 30, height: 70 },
    iconName: 'Box',
  },
  {
    id: 'hex-pyramid',
    name: 'Hexagonal Pyramid (Q3)',
    category: 'Pyramids',
    description:
      'Regular 6-sided pyramid ideal for resting-on-corner and slant-edge inclination problems.',
    defaultDimensions: { length: 50, width: 50, height: 60 },
    iconName: 'Pyramid',
  },
  {
    id: 'pent-pyramid',
    name: 'Pentagonal Pyramid (Q8)',
    category: 'Pyramids',
    description:
      'Regular 5-sided pyramid used in two-stage solid projections and perspective problems.',
    defaultDimensions: { length: 42, width: 42, height: 60 },
    iconName: 'Pyramid',
  },
  {
    id: 'cone',
    name: 'Right Circular Cone (Q4 & Q6)',
    category: 'Conics',
    description:
      'Full circular cone for resting-on-generator projections and conic section problems.',
    defaultDimensions: { length: 40, width: 40, height: 60 },
    iconName: 'Cone',
  },
  {
    id: 'machined-bracket',
    name: 'Slotted Machined Bracket (Q9)',
    category: 'Exam Machine Parts',
    description:
      'Complex slotted and stepped bracket designed for FV, TV, and Right-Hand Side View (RHSV).',
    defaultDimensions: { length: 100, width: 64, height: 75 },
    iconName: 'SplitSquareVertical',
  },
  {
    id: 'ribbed-block',
    name: 'Tapered Slotted Block (Q10)',
    category: 'Exam Machine Parts',
    description:
      'Tapered symmetrical block with central slot for FV, TV, and Left-Hand Side View (LHSV).',
    defaultDimensions: { length: 86, width: 34, height: 56 },
    iconName: 'Spline',
  },
  {
    id: 'slotted-cylinder-bracket',
    name: 'Slotted Cylinder Bracket (Ø64 / Ø40×24)',
    category: 'Exam Machine Parts',
    description:
      '140×50 mm forked base plate (10 mm thick, 30 mm slots) with central Ø64×50 mm cylinder boss and Ø40×24 mm blind hole.',
    defaultDimensions: { length: 140, width: 50, height: 50 },
    iconName: 'CircleDot',
  },
  {
    id: 'stepped-t-block',
    name: 'Stepped T-Block (R10 Groove • 40×50×30)',
    category: 'Exam Machine Parts',
    description:
      '40×50×30 mm T-shaped stepped block with 20 mm tongue and R10 semi-cylindrical vertical groove on the rear wall.',
    defaultDimensions: { length: 40, width: 50, height: 30 },
    iconName: 'Spline',
  },
];
