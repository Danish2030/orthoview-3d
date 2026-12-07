export interface DailyChallengeItem {
  id: string;
  prompt: string;
  solidHint: string;
  options: string[];
  correctIdx: number;
  explanation: string;
}

export const DAILY_CHALLENGES: DailyChallengeItem[] = [
  {
    id: 'dc-1',
    prompt:
      'In First-Angle Projection (textbook ISO 128 convention), where is the Left-Hand Side View (LHSV) drawn?',
    solidHint: 'First-Angle Quadrant Rule',
    options: ['Left of Front View', 'Right of Front View', 'Below Top View'],
    correctIdx: 1,
    explanation:
      'In First-Angle Projection, the object sits between observer and plane, so LHSV projects onto the right of FV.',
  },
  {
    id: 'dc-2',
    prompt:
      'A Stepped T-Block has a vertical R10 semi-cylindrical groove on the rear wall. How does the arc appear in the Top View?',
    solidHint: 'Stepped T-Block (40×50×30)',
    options: ['Two straight dashed lines', 'A true semi-circular arc (R10)', 'An elliptical curve'],
    correctIdx: 1,
    explanation:
      'Because the groove axis is vertical (perpendicular to HP), its true circular shape appears directly in the Top View.',
  },
  {
    id: 'dc-3',
    prompt:
      'In an orthographic sheet, how is an internal blind hole (Ø40 × 24 deep) represented in the Front View?',
    solidHint: 'Slotted Cylinder Bracket',
    options: ['Thin continuous lines', 'Short-dash hidden lines', 'Chain thin centerlines only'],
    correctIdx: 1,
    explanation:
      'Internal unseen contours like blind bores are drawn using uniform short-dashed hidden lines.',
  },
  {
    id: 'dc-4',
    prompt:
      'When a straight line is inclined to both HP (θ) and VP (φ), what is always true about its Front & Top View lengths?',
    solidHint: 'Projection of Lines',
    options: [
      'Both are shorter than True Length',
      'One equals True Length',
      'Both exceed True Length',
    ],
    correctIdx: 0,
    explanation:
      'Inclination to both reference planes foreshortens both the elevation and plan relative to True Length.',
  },
];
