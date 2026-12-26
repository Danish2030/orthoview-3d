import { StudioModule } from '../types';

export type QuizTopic = 'projection-rules' | 'lines-traces' | 'solids-sections' | 'planometric';

export interface PracticeQuestion {
  id: number;
  topic: QuizTopic;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  studyModule: StudioModule;
  studyLabel: string;
}

export interface TopicStat {
  correct: number;
  total: number;
}

export interface QuizAttemptSummary {
  id: string;
  timestamp: string;
  mode: 'practice' | 'mock';
  topicFilter: QuizTopic | 'all';
  correct: number;
  total: number;
  durationSec: number;
  topicBreakdown: Partial<Record<QuizTopic, TopicStat>>;
}

export interface PracticeProgressState {
  version: 1;
  attempts: QuizAttemptSummary[];
  bestMockPct: number;
  totalAnswered: number;
  earnedBadges: string[];
}

export interface AchievementBadgeMeta {
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  glyph: 'compass' | 'traces' | 'cube' | 'shield' | 'stopwatch';
}

export const PRACTICE_PROGRESS_KEY = 'vectordesk-practice-progress';

export const QUIZ_TOPIC_LABELS: Record<QuizTopic, string> = {
  'projection-rules': 'Projection Rules',
  'lines-traces': 'Lines & Traces',
  'solids-sections': 'Solids & Sections',
  planometric: 'Planometric',
};

const TOPIC_STUDY_CTA: Record<QuizTopic, { module: StudioModule; label: string; tip: string }> = {
  'projection-rules': {
    module: 'orthographic',
    label: 'Open 3D Orthographic Sheet',
    tip: 'Review First-Angle HP rotation & Front/Top/Side placement in Orthographic Sheet.',
  },
  'lines-traces': {
    module: 'lines',
    label: 'Practice in Line Solver',
    tip: 'Step through a’b1’/ab2 apparent rotations & HT/VT traces in Line Solver.',
  },
  'solids-sections': {
    module: 'orthographic',
    label: 'Inspect Sectioned Solids in 3D',
    tip: 'Use the 3D Stencil Section slider and Construction Engine on pyramids and cones.',
  },
  planometric: {
    module: 'planometric',
    label: 'Launch Planometric Builder',
    tip: 'Compare 45°/45° true floor plans against 35.3° isometric projection in 3D Diorama.',
  },
};

export const PRACTICE_BADGES: AchievementBadgeMeta[] = [
  {
    id: 'first-angle-explorer',
    title: 'First-Angle Explorer',
    subtitle: 'Completed first quiz session',
    accent: '#0284c7',
    glyph: 'compass',
  },
  {
    id: 'trace-navigator',
    title: 'Trace Navigator',
    subtitle: '75%+ accuracy on Lines & Traces',
    accent: '#7c3aed',
    glyph: 'traces',
  },
  {
    id: 'section-inspector',
    title: 'Section Inspector',
    subtitle: '75%+ accuracy on Solids & Sections',
    accent: '#059669',
    glyph: 'cube',
  },
  {
    id: 'mock-sprinter',
    title: 'Timed Mock Pro',
    subtitle: 'Scored >= 80% in Timed Mock mode',
    accent: '#d97706',
    glyph: 'stopwatch',
  },
  {
    id: 'clean-drafter',
    title: 'Zero-Error Drafter',
    subtitle: '100% score on any session (>= 5 Qs)',
    accent: '#e11d48',
    glyph: 'shield',
  },
];

export const EXTENDED_QUIZ_QUESTIONS: PracticeQuestion[] = [
  {
    id: 1,
    topic: 'projection-rules',
    question:
      'In First-Angle Projection textbooks, where is the Top View (Plan) drawn relative to the Front View?',
    options: [
      'Directly BELOW the Front View, on the Horizontal Plane (H.P.)',
      'Directly ABOVE the Front View, on the Vertical Plane (V.P.)',
      'To the right of the Front View, on the Profile Plane (P.P.)',
      'At any arbitrary position as long as dimensions are noted',
    ],
    correctIndex: 0,
    explanation:
      'In First-Angle projection, looking down projects onto H.P. Rotating H.P. 90° clockwise places Top View directly BELOW Front View.',
    studyModule: 'orthographic',
    studyLabel: 'Open Orthographic Studio',
  },
  {
    id: 2,
    topic: 'projection-rules',
    question:
      'When drawing a First-Angle projection, which side view is placed to the RIGHT of the Front View?',
    options: [
      'Left-Hand Side View (LHSV)',
      'Right-Hand Side View (RHSV)',
      'Bottom View (Inverted Plan)',
      'Axonometric Isometric View',
    ],
    correctIndex: 0,
    explanation:
      'Observing from the left projects onto the Right Profile Plane (R.P.P.), which unfolds to the RIGHT of Front View.',
    studyModule: 'orthographic',
    studyLabel: 'Compare LHSV vs RHSV',
  },
  {
    id: 3,
    topic: 'projection-rules',
    question:
      'What is the spatial relationship between Observer, Object, and Projection Plane in First-Angle projection?',
    options: [
      'Observer → Object → Plane (Object lies between observer and plane)',
      'Observer → Plane → Object (Plane lies between observer and object)',
      'Plane → Observer → Object',
      'Object → Observer → Plane',
    ],
    correctIndex: 0,
    explanation:
      'First-Angle places the solid in the First Quadrant between the viewer and the opaque projection planes.',
    studyModule: 'orthographic',
    studyLabel: 'Inspect First-Angle Planes',
  },
  {
    id: 4,
    topic: 'projection-rules',
    question:
      'Why do 2nd-Angle and 4th-Angle projections fail to produce clear engineering sheets?',
    options: [
      'Rotating H.P. 90° clockwise causes Front View and Top View to overlap on the same side of X-Y',
      'They do not support metric millimeter scaling',
      'Orthogonal projectors cannot stay vertical in quadrants II and IV',
      'They require four profile planes instead of one',
    ],
    correctIndex: 0,
    explanation:
      'In quadrants II and IV, unfolding H.P. downward overlaps H.P. onto V.P., mixing plan and elevation lines.',
    studyModule: 'orthographic',
    studyLabel: 'Review Projection Theory',
  },
  {
    id: 5,
    topic: 'solids-sections',
    question:
      'In engineering graphics drafting conventions, what line style depicts hidden interior edges behind opaque faces?',
    options: [
      'Dashed medium line',
      'Continuous thick outline',
      'Long chain thin center line',
      'Short freehand break line',
    ],
    correctIndex: 0,
    explanation:
      'Hidden features occluded by foreground geometry are drawn with evenly spaced dashed medium-weight strokes.',
    studyModule: 'orthographic',
    studyLabel: 'Toggle Hidden Edges',
  },
  {
    id: 6,
    topic: 'solids-sections',
    question:
      'In the classic First-Angle projection symbol, what appears on the RIGHT of the truncated cone trapezoid?',
    options: [
      'Concentric circles with center crosshairs (viewed from the smaller left end)',
      'A larger truncated trapezoid mirrored horizontally',
      'An equilateral hatch block',
      'Two concentric squares aligned along X-Y',
    ],
    correctIndex: 0,
    explanation:
      'Observing the frustum from its smaller left circle projects concentric circles onto the right profile plane.',
    studyModule: 'orthographic',
    studyLabel: 'Inspect Cone Frustum',
  },
  {
    id: 7,
    topic: 'lines-traces',
    question:
      'For any straight line AB inclined at θ to H.P. and φ to V.P. in Euclidean space, what constraint holds?',
    options: ['θ + φ ≤ 90°', 'θ + φ = 180°', 'θ must strictly exceed φ', 'θ + φ ≥ 90°'],
    correctIndex: 0,
    explanation:
      'Because sin²θ + sin²φ ≤ 1 along a unit direction vector, the true inclinations cannot sum beyond 90°.',
    studyModule: 'lines',
    studyLabel: 'Test Angles in Line Solver',
  },
  {
    id: 8,
    topic: 'lines-traces',
    question:
      'In the straight-line rotation construction, how is the Horizontal Trace (H.T.) located?',
    options: [
      'Extend Front View a’b’ to meet XY at h’, then project vertically onto Top View extension ab',
      'Extend Front View a’b’ to XY at v’ and stop on the XY reference line',
      'Swing compass radius equal to True Length directly above end a’',
      'Project midpoint b’ horizontally onto the locus of a',
    ],
    correctIndex: 0,
    explanation:
      'H.T. is where the extended line pierces H.P. (elevation height = 0), so extend Front View a’b’ to XY at h’ and drop a vertical projector to meet Top View extension ab.',
    studyModule: 'lines',
    studyLabel: 'Step Through Traces',
  },
  {
    id: 9,
    topic: 'lines-traces',
    question:
      'When a straight line has θ + φ = 90° (parallel to the Profile Plane), where are its Front and Top Views seen?',
    options: [
      'Both a’b’ and ab appear vertically aligned on one projector and show foreshortened lengths',
      'Front View reveals full True Length directly',
      'Top View always equals True Length regardless of θ',
      'The line has no intersection with H.P. or V.P.',
    ],
    correctIndex: 0,
    explanation:
      'When θ + φ = 90°, the line lies in a Profile Plane so both Front and Top projections appear perpendicular to XY and Side View / rotation gives True Length.',
    studyModule: 'lines',
    studyLabel: 'Open Line Solver',
  },
  {
    id: 10,
    topic: 'solids-sections',
    question:
      'When a cutting plane slices a solid parallel to an orthogonal viewing plane, what does the 45° hatched section represent?',
    options: [
      'The True Shape of the cut cross-section of material intersected by the plane',
      'Only hidden interior edges projected along the viewing axis',
      'A distorted foreshortened silhouette with zero area significance',
      'An auxiliary tangent plane outside the solid',
    ],
    correctIndex: 0,
    explanation:
      'Cut solid interiors are filled with angled section hatching so interior walls, bores, and true cut contours read unambiguously.',
    studyModule: 'orthographic',
    studyLabel: 'Try 3D Stencil Section',
  },
  {
    id: 11,
    topic: 'planometric',
    question:
      'What key advantage separates a 45°/45° Planometric projection from a 30°/30° Isometric projection?',
    options: [
      'Horizontal 90° floor plan angles and square/circular plans stay geometrically undistorted',
      'Vertical Z edges are foreshortened by 0.816 automatically',
      'It omits the Z-axis completely so heights cannot be read',
      'All parallel edges converge toward two horizon vanishing points',
    ],
    correctIndex: 0,
    explanation:
      'Planometric rotates the orthographic plan 45° while preserving true 90° floor corners and extruding true-scale vertical Z edges.',
    studyModule: 'planometric',
    studyLabel: 'Compare 2D/3D Planometric',
  },
  {
    id: 12,
    topic: 'planometric',
    question:
      'Why does Planometric construction sort blocks by depth (`x + y` largest first) in 2D architectural plates?',
    options: [
      'Painter’s order ensures rear blocks are drawn behind foreground blocks before foreground opaque faces occlude them',
      'It scales block heights inversely with distance from XY',
      'It flips Top View above Front View automatically',
      'It rotates the base plate from 45° to 35.26° isometric elevation',
    ],
    correctIndex: 0,
    explanation:
      'Back-to-front depth sorting prevents rear faces from painting over closer foreground masses on 2D orthographic or planometric sheets.',
    studyModule: 'planometric',
    studyLabel: 'Inspect Planometric Steps',
  },
];

export function createEmptyPracticeProgress(): PracticeProgressState {
  return {
    version: 1,
    attempts: [],
    bestMockPct: 0,
    totalAnswered: 0,
    earnedBadges: [],
  };
}

export function loadPracticeProgress(): PracticeProgressState {
  try {
    const raw = window.localStorage.getItem(PRACTICE_PROGRESS_KEY);
    if (!raw) return createEmptyPracticeProgress();
    const parsed = safeParsePracticeProgressJson(raw);
    return parsed.ok ? parsed.state : createEmptyPracticeProgress();
  } catch {
    return createEmptyPracticeProgress();
  }
}

export function savePracticeProgress(state: PracticeProgressState): void {
  try {
    window.localStorage.setItem(PRACTICE_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Storage quota or private browsing — never crash the modal
  }
}

export function recordPracticeAttempt(
  prev: PracticeProgressState,
  attempt: QuizAttemptSummary
): PracticeProgressState {
  const pct = attempt.total > 0 ? Math.round((attempt.correct / attempt.total) * 100) : 0;
  const attempts = [attempt, ...prev.attempts].slice(0, 50);
  const totalAnswered = prev.totalAnswered + attempt.total;
  const bestMockPct = attempt.mode === 'mock' ? Math.max(prev.bestMockPct, pct) : prev.bestMockPct;

  const earned = new Set(prev.earnedBadges);
  earned.add('first-angle-explorer');
  const linesStat = attempt.topicBreakdown['lines-traces'];
  if (linesStat && linesStat.total > 0 && linesStat.correct / linesStat.total >= 0.75) {
    earned.add('trace-navigator');
  }
  const solidsStat = attempt.topicBreakdown['solids-sections'];
  if (solidsStat && solidsStat.total > 0 && solidsStat.correct / solidsStat.total >= 0.75) {
    earned.add('section-inspector');
  }
  if (attempt.mode === 'mock' && pct >= 80) {
    earned.add('mock-sprinter');
  }
  if (attempt.total >= 5 && attempt.correct === attempt.total) {
    earned.add('clean-drafter');
  }

  return {
    version: 1,
    attempts,
    bestMockPct,
    totalAnswered,
    earnedBadges: Array.from(earned),
  };
}

export function computeWeakestTopic(state: PracticeProgressState): {
  topic: QuizTopic;
  label: string;
  accuracyPct: number;
  studyModule: StudioModule;
  studyLabel: string;
  tip: string;
} | null {
  const totals: Record<QuizTopic, { correct: number; total: number }> = {
    'projection-rules': { correct: 0, total: 0 },
    'lines-traces': { correct: 0, total: 0 },
    'solids-sections': { correct: 0, total: 0 },
    planometric: { correct: 0, total: 0 },
  };

  for (const att of state.attempts) {
    for (const topic of Object.keys(totals) as QuizTopic[]) {
      const s = att.topicBreakdown[topic];
      if (s) {
        totals[topic].correct += s.correct;
        totals[topic].total += s.total;
      }
    }
  }

  let worst: { topic: QuizTopic; acc: number } | null = null;
  for (const topic of Object.keys(totals) as QuizTopic[]) {
    const t = totals[topic];
    if (t.total === 0) continue;
    const acc = t.correct / t.total;
    if (!worst || acc < worst.acc) {
      worst = { topic, acc };
    }
  }

  if (!worst) return null;
  const cta = TOPIC_STUDY_CTA[worst.topic];
  return {
    topic: worst.topic,
    label: QUIZ_TOPIC_LABELS[worst.topic],
    accuracyPct: Math.round(worst.acc * 100),
    studyModule: cta.module,
    studyLabel: cta.label,
    tip: cta.tip,
  };
}

export function serializePracticeProgressJson(state: PracticeProgressState): string {
  return JSON.stringify(state, null, 2);
}

const VALID_TOPICS = new Set<string>([
  'projection-rules',
  'lines-traces',
  'solids-sections',
  'planometric',
]);

export function safeParsePracticeProgressJson(
  raw: string
): { ok: true; state: PracticeProgressState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Progress JSON must be an object.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    return { ok: false, error: 'Unsupported practice progress schema version (expected 1).' };
  }
  if (!Array.isArray(obj.attempts)) {
    return { ok: false, error: 'Missing "attempts" array.' };
  }

  const cleanAttempts: QuizAttemptSummary[] = [];
  for (const item of obj.attempts.slice(0, 50)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'Invalid attempt entry inside JSON.' };
    }
    const a = item as Record<string, unknown>;
    if (typeof a.id !== 'string' || typeof a.timestamp !== 'string') {
      return { ok: false, error: 'Attempt entry is missing id or timestamp.' };
    }
    const mode = a.mode === 'mock' ? 'mock' : a.mode === 'practice' ? 'practice' : null;
    if (!mode) {
      return { ok: false, error: 'Attempt entry has unknown quiz mode.' };
    }
    const correct =
      typeof a.correct === 'number' && Number.isFinite(a.correct)
        ? Math.max(0, Math.round(a.correct))
        : -1;
    const total =
      typeof a.total === 'number' && Number.isFinite(a.total)
        ? Math.max(1, Math.round(a.total))
        : -1;
    if (correct < 0 || total < 1 || correct > total) {
      return { ok: false, error: 'Attempt score numbers are invalid.' };
    }
    const topicFilter =
      a.topicFilter === 'all' ||
      (typeof a.topicFilter === 'string' && VALID_TOPICS.has(a.topicFilter))
        ? (a.topicFilter as QuizTopic | 'all')
        : 'all';
    const breakdown: Partial<Record<QuizTopic, TopicStat>> = {};
    if (
      a.topicBreakdown &&
      typeof a.topicBreakdown === 'object' &&
      !Array.isArray(a.topicBreakdown)
    ) {
      for (const [k, v] of Object.entries(a.topicBreakdown as Record<string, unknown>)) {
        if (!VALID_TOPICS.has(k) || !v || typeof v !== 'object') continue;
        const stat = v as Record<string, unknown>;
        if (
          typeof stat.correct === 'number' &&
          typeof stat.total === 'number' &&
          stat.total >= stat.correct
        ) {
          breakdown[k as QuizTopic] = {
            correct: Math.max(0, Math.round(stat.correct)),
            total: Math.max(0, Math.round(stat.total)),
          };
        }
      }
    }
    cleanAttempts.push({
      id: a.id.slice(0, 64),
      timestamp: a.timestamp.slice(0, 48),
      mode,
      topicFilter,
      correct,
      total,
      durationSec:
        typeof a.durationSec === 'number' && Number.isFinite(a.durationSec)
          ? Math.max(0, Math.round(a.durationSec))
          : 0,
      topicBreakdown: breakdown,
    });
  }

  const earnedBadges = Array.isArray(obj.earnedBadges)
    ? obj.earnedBadges.filter((b): b is string => typeof b === 'string').slice(0, 20)
    : [];

  return {
    ok: true,
    state: {
      version: 1,
      attempts: cleanAttempts,
      bestMockPct:
        typeof obj.bestMockPct === 'number' && Number.isFinite(obj.bestMockPct)
          ? Math.max(0, Math.min(100, Math.round(obj.bestMockPct)))
          : 0,
      totalAnswered:
        typeof obj.totalAnswered === 'number' && Number.isFinite(obj.totalAnswered)
          ? Math.max(0, Math.round(obj.totalAnswered))
          : 0,
      earnedBadges,
    },
  };
}
