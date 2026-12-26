import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  Trophy,
  RotateCcw,
  ArrowRight,
  Clock,
  Pause,
  Play,
  Download,
  Upload,
  BookOpen,
  Timer,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { StudioModule, ThemeMode } from '../types';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  AchievementBadgeMeta,
  computeWeakestTopic,
  EXTENDED_QUIZ_QUESTIONS,
  loadPracticeProgress,
  PRACTICE_BADGES,
  PracticeProgressState,
  QUIZ_TOPIC_LABELS,
  QuizAttemptSummary,
  QuizTopic,
  recordPracticeAttempt,
  safeParsePracticeProgressJson,
  savePracticeProgress,
  serializePracticeProgressJson,
  TopicStat,
} from '../utils/practiceProgress';

interface QuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onStudyModule?: (module: StudioModule) => void;
}

const MOCK_DURATION_SEC = 180;

const BadgeSvgEmblem: React.FC<{ badge: AchievementBadgeMeta; unlocked: boolean }> = ({
  badge,
  unlocked,
}) => {
  const stroke = unlocked ? badge.accent : '#64748b';
  const fill = unlocked ? `${badge.accent}22` : 'transparent';

  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      role="img"
      aria-label={`${badge.title} emblem`}
      className={unlocked ? 'opacity-100' : 'opacity-40'}
    >
      <polygon
        points="18,2 32,10 32,26 18,34 4,26 4,10"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {badge.glyph === 'compass' && (
        <g stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round">
          <path d="M18 9 L12 25 M18 9 L24 25" />
          <path d="M13.5 19.5 A7 7 0 0 0 22.5 19.5" />
          <circle cx="18" cy="9" r="1.8" fill={stroke} />
        </g>
      )}
      {badge.glyph === 'traces' && (
        <g stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round">
          <line x1="9" y1="18" x2="27" y2="18" />
          <line x1="12" y1="11" x2="24" y2="25" />
          <circle cx="15" cy="18" r="2" fill={stroke} />
          <circle cx="22" cy="23" r="1.6" fill={stroke} />
        </g>
      )}
      {badge.glyph === 'cube' && (
        <g stroke={stroke} strokeWidth="1.5" fill="none" strokeLinejoin="round">
          <polygon points="18,9 26,13.5 26,22.5 18,27 10,22.5 10,13.5" />
          <polyline points="10,13.5 18,18 26,13.5" />
          <line x1="18" y1="18" x2="18" y2="27" />
        </g>
      )}
      {badge.glyph === 'stopwatch' && (
        <g stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round">
          <circle cx="18" cy="19.5" r="7.5" />
          <line x1="15.5" y1="9.5" x2="20.5" y2="9.5" />
          <line x1="18" y1="19.5" x2="18" y2="14.5" />
          <line x1="18" y1="19.5" x2="22" y2="21.5" />
        </g>
      )}
      {badge.glyph === 'shield' && (
        <g
          stroke={stroke}
          strokeWidth="1.6"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M18 9 L25 12 V18.5 C25 22.8 21.8 25.6 18 27 C14.2 25.6 11 22.8 11 18.5 V12 Z" />
          <polyline points="14.5,18 17,20.5 22,15" />
        </g>
      )}
    </svg>
  );
};

function formatTime(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const QuizModal: React.FC<QuizModalProps> = ({ isOpen, onClose, theme, onStudyModule }) => {
  const [mode, setMode] = useState<'practice' | 'mock'>('practice');
  const [topicFilter, setTopicFilter] = useState<QuizTopic | 'all'>('all');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [qId: number]: number }>({});
  const [showResults, setShowResults] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MOCK_DURATION_SEC);
  const [timerPaused, setTimerPaused] = useState(false);
  const [progress, setProgress] = useState<PracticeProgressState>(() => loadPracticeProgress());
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const recordedCurrentSessionRef = useRef(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useFocusTrap(isOpen, onClose);

  const activeQuestions = useMemo(() => {
    if (mode === 'mock' || topicFilter === 'all') {
      return EXTENDED_QUIZ_QUESTIONS;
    }
    return EXTENDED_QUIZ_QUESTIONS.filter((q) => q.topic === topicFilter);
  }, [mode, topicFilter]);

  const safeIdx = Math.min(currentIdx, Math.max(0, activeQuestions.length - 1));

  // Countdown effect only in Timed Mock mode while active and not paused
  useEffect(() => {
    if (!isOpen || mode !== 'mock' || showResults || timerPaused) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setShowResults(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, mode, showResults, timerPaused]);

  const finishAndRecordSession = () => {
    setShowResults(true);
    if (recordedCurrentSessionRef.current || activeQuestions.length === 0) return;
    recordedCurrentSessionRef.current = true;

    const breakdown: Partial<Record<QuizTopic, TopicStat>> = {};
    let correct = 0;
    for (const item of activeQuestions) {
      const stat = breakdown[item.topic] ?? { correct: 0, total: 0 };
      stat.total += 1;
      if (selectedAnswers[item.id] === item.correctIndex) {
        stat.correct += 1;
        correct += 1;
      }
      breakdown[item.topic] = stat;
    }

    const attempt: QuizAttemptSummary = {
      id: `att-${Date.now()}`,
      timestamp: new Date().toISOString(),
      mode,
      topicFilter: mode === 'mock' ? 'all' : topicFilter,
      correct,
      total: activeQuestions.length,
      durationSec: mode === 'mock' ? MOCK_DURATION_SEC - secondsLeft : 0,
      topicBreakdown: breakdown,
    };

    const nextProgress = recordPracticeAttempt(progress, attempt);
    setProgress(nextProgress);
    savePracticeProgress(nextProgress);

    const ratio = correct / activeQuestions.length;
    if (ratio >= 0.67) {
      try {
        confetti({ particleCount: 75, spread: 70, origin: { y: 0.6 } });
      } catch {
        // Ignore headless canvas failures cleanly
      }
    }
  };

  if (!isOpen) return null;

  const isDark = theme === 'blueprint';
  const q = activeQuestions[safeIdx];
  const userAns = q ? selectedAnswers[q.id] : undefined;
  const isAnswered = userAns !== undefined;

  const handleSelectOption = (optIdx: number) => {
    if (!q || isAnswered) return;
    setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
  };

  const calculateScore = () =>
    activeQuestions.filter((item) => selectedAnswers[item.id] === item.correctIndex).length;

  const resetSession = (
    nextMode: 'practice' | 'mock' = mode,
    nextTopic: QuizTopic | 'all' = topicFilter
  ) => {
    setMode(nextMode);
    setTopicFilter(nextTopic);
    setCurrentIdx(0);
    setSelectedAnswers({});
    setShowResults(false);
    setSecondsLeft(MOCK_DURATION_SEC);
    setTimerPaused(false);
    setImportStatus(null);
    recordedCurrentSessionRef.current = false;
  };

  const handleExportProgress = () => {
    const json = serializePracticeProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vectordesk-practice-progress.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = safeParsePracticeProgressJson(text);
      if (!parsed.ok) {
        setImportStatus({ ok: false, msg: parsed.error });
        return;
      }
      setProgress(parsed.state);
      savePracticeProgress(parsed.state);
      setImportStatus({
        ok: true,
        msg: `Imported ${parsed.state.attempts.length} recorded sessions (${parsed.state.earnedBadges.length} badges).`,
      });
    } catch {
      setImportStatus({ ok: false, msg: 'Unable to read selected JSON file.' });
    }
  };

  const weakestTopic = computeWeakestTopic(progress);
  const score = calculateScore();
  const scorePct =
    activeQuestions.length > 0 ? Math.round((score / activeQuestions.length) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close quiz dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm border-0 p-0 cursor-default"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="B.Tech Engineering Graphics Practice & Timed Mock Exam"
        tabIndex={-1}
        className={`relative z-10 w-full max-w-2xl rounded-2xl border shadow-2xl flex flex-col overflow-hidden font-sans focus:outline-none ${
          isDark
            ? 'bg-[#0f172a] border-slate-700 text-slate-200'
            : 'bg-white border-slate-300 text-slate-800'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 ${
            isDark ? 'border-slate-800 bg-[#131c31]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
            <div>
              <h2
                className={`text-sm sm:text-base font-bold font-mono tracking-tight ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                ENGINEERING GRAPHICS PRACTICE &amp; MOCK EXAM
              </h2>
              <p
                className={`text-[11px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-600'}`}
              >
                Topic-Tagged Bank ({EXTENDED_QUIZ_QUESTIONS.length} Qs) • Timed Exam Mode • Progress
                Sync
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close quiz dialog"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isDark
                ? 'hover:bg-slate-800 text-slate-400 hover:text-white'
                : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher + Topic Filters */}
        {!showResults && (
          <div
            className={`px-5 py-2.5 border-b space-y-2 ${
              isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-1 rounded-full border border-current/15 text-xs font-medium">
                <button
                  type="button"
                  data-testid="quiz-mode-practice"
                  onClick={() => resetSession('practice', topicFilter)}
                  className={`px-3 py-1 rounded-full flex items-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'practice'
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Practice</span>
                </button>
                <button
                  type="button"
                  data-testid="quiz-mode-mock"
                  onClick={() => resetSession('mock', 'all')}
                  className={`px-3 py-1 rounded-full flex items-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'mock'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Timed Mock ({formatTime(MOCK_DURATION_SEC)})</span>
                </button>
              </div>

              {mode === 'mock' && (
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    data-testid="quiz-mock-timer"
                    className={`px-2.5 py-1 rounded-lg border font-bold tabular-nums flex items-center gap-1.5 ${
                      secondsLeft <= 30
                        ? isDark
                          ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                          : 'border-rose-300 bg-rose-50 text-rose-800'
                        : isDark
                          ? 'border-slate-700 bg-slate-800 text-amber-300'
                          : 'border-slate-300 bg-amber-50 text-amber-900'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {formatTime(secondsLeft)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTimerPaused((p) => !p)}
                    aria-label={timerPaused ? 'Resume timer' : 'Pause timer'}
                    className="px-2 py-1 rounded-lg border border-current/20 hover:bg-current/10 cursor-pointer flex items-center gap-1"
                  >
                    {timerPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    <span>{timerPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                </div>
              )}
            </div>

            {mode === 'practice' && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => resetSession('practice', 'all')}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                    topicFilter === 'all'
                      ? 'border-sky-500 bg-sky-500/15 font-semibold'
                      : 'border-current/15 opacity-70 hover:opacity-100'
                  }`}
                >
                  All Topics ({EXTENDED_QUIZ_QUESTIONS.length})
                </button>
                {(Object.keys(QUIZ_TOPIC_LABELS) as QuizTopic[]).map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    data-testid={`quiz-topic-${topic}`}
                    onClick={() => resetSession('practice', topic)}
                    className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                      topicFilter === topic
                        ? 'border-sky-500 bg-sky-500/15 font-semibold'
                        : 'border-current/15 opacity-70 hover:opacity-100'
                    }`}
                  >
                    {QUIZ_TOPIC_LABELS[topic]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quiz Body */}
        <div className="p-5 overflow-y-auto max-h-[72vh] space-y-4 custom-scrollbar">
          {!showResults && q ? (
            <>
              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div
                  className={`flex justify-between text-xs font-mono ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  <span>
                    Question {safeIdx + 1} of {activeQuestions.length}
                  </span>
                  <span>
                    Answered:{' '}
                    {
                      activeQuestions.filter((item) => selectedAnswers[item.id] !== undefined)
                        .length
                    }{' '}
                    / {activeQuestions.length}
                  </span>
                </div>
                <div
                  className={`w-full h-2 rounded-full overflow-hidden ${
                    isDark ? 'bg-slate-800' : 'bg-slate-200'
                  }`}
                >
                  <div
                    className="h-full bg-sky-500 transition-all duration-300"
                    style={{
                      width: `${((safeIdx + 1) / Math.max(1, activeQuestions.length)) * 100}%`,
                    }}
                  />
                </div>
              </div>

              {/* Question Card */}
              <div
                className={`p-4 rounded-xl border ${
                  isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`text-xs font-mono font-bold uppercase tracking-wider ${
                      isDark ? 'text-sky-300' : 'text-sky-700'
                    }`}
                  >
                    Question #{q.id}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-current/10">
                    {QUIZ_TOPIC_LABELS[q.topic]}
                  </span>
                </div>
                <h3
                  className={`text-sm font-semibold leading-relaxed ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  {q.question}
                </h3>
              </div>

              {/* Options */}
              <div className="space-y-2">
                {q.options.map((option, idx) => {
                  const reveal = mode === 'practice' && isAnswered;
                  let optStyle = isDark
                    ? 'bg-slate-900/40 border-slate-800 hover:border-slate-700 text-slate-300'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700';

                  if (reveal) {
                    if (idx === q.correctIndex) {
                      optStyle = isDark
                        ? 'bg-emerald-950/40 border-emerald-500 text-emerald-300 font-semibold'
                        : 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold';
                    } else if (idx === userAns) {
                      optStyle = isDark
                        ? 'bg-red-950/40 border-red-500 text-red-300'
                        : 'bg-red-50 border-red-500 text-red-800';
                    }
                  } else if (idx === userAns) {
                    optStyle = isDark
                      ? 'bg-sky-950/40 border-sky-400 text-sky-200 font-semibold'
                      : 'bg-sky-50 border-sky-500 text-sky-900 font-semibold';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectOption(idx)}
                      disabled={mode === 'practice' && isAnswered}
                      className={`w-full p-3 rounded-xl border text-left text-xs transition-all flex items-center justify-between cursor-pointer ${optStyle}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-5 h-5 rounded-full border border-slate-500 flex items-center justify-center font-mono text-[10px] shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{option}</span>
                      </div>

                      {reveal && idx === q.correctIndex && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      {reveal && idx === userAns && idx !== q.correctIndex && (
                        <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Practice Mode Explanation */}
              {mode === 'practice' && isAnswered && (
                <div
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                    userAns === q.correctIndex
                      ? isDark
                        ? 'bg-emerald-950/20 border-emerald-800/50 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : isDark
                        ? 'bg-amber-950/20 border-amber-800/50 text-amber-300'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <div className="font-bold font-mono uppercase mb-1 flex items-center gap-1.5">
                    {userAns === q.correctIndex ? '✓ Correct Answer!' : '✗ Explanation:'}
                  </div>
                  <div>{q.explanation}</div>
                </div>
              )}

              {/* Navigation controls */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-mono disabled:opacity-30 cursor-pointer ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:text-white'
                      : 'border-slate-300 text-slate-700 hover:text-black'
                  }`}
                >
                  Previous
                </button>

                <div className="flex items-center gap-2">
                  {safeIdx < activeQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIdx((prev) => Math.min(activeQuestions.length - 1, prev + 1))
                      }
                      className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs font-mono flex items-center gap-1 cursor-pointer"
                    >
                      <span>Next Question</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    data-testid="quiz-submit-btn"
                    onClick={finishAndRecordSession}
                    className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Score Card</span>
                    <Trophy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Results + Weak-Topic Guidance + SVG Badges + Progress I/O */
            <div className="py-3 space-y-4">
              <div className="text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-500 flex items-center justify-center mx-auto">
                  <Trophy className="w-7 h-7" />
                </div>

                <div>
                  <h3
                    className={`text-xl font-bold font-mono ${
                      isDark ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    QUIZ COMPLETE!
                  </h3>
                  <p
                    className={`text-xs font-mono mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}
                  >
                    You scored {score} out of {activeQuestions.length} points ({scorePct}%)
                  </p>
                </div>
              </div>

              {/* Weakest Topic Study Link */}
              {weakestTopic && (
                <div
                  data-testid="quiz-weak-topic"
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    isDark
                      ? 'bg-sky-950/30 border-sky-500/40 text-sky-200'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                  }`}
                >
                  <div>
                    <div className="font-semibold">
                      Focus Area: {weakestTopic.label} ({weakestTopic.accuracyPct}% lifetime
                      accuracy)
                    </div>
                    <div className="opacity-80 mt-0.5">{weakestTopic.tip}</div>
                  </div>
                  {onStudyModule && (
                    <button
                      type="button"
                      onClick={() => {
                        onStudyModule(weakestTopic.studyModule);
                        onClose();
                      }}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      {weakestTopic.studyLabel}
                    </button>
                  )}
                </div>
              )}

              {/* Original SVG Achievement Badges */}
              <div data-testid="quiz-badges" className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                  Original Achievement Badges ({progress.earnedBadges.length}/
                  {PRACTICE_BADGES.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {PRACTICE_BADGES.map((badge) => {
                    const unlocked = progress.earnedBadges.includes(badge.id);
                    return (
                      <div
                        key={badge.id}
                        className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 text-[10px] ${
                          unlocked
                            ? isDark
                              ? 'border-emerald-500/40 bg-emerald-950/25'
                              : 'border-emerald-300 bg-emerald-50/70'
                            : isDark
                              ? 'border-slate-800 bg-slate-900/40 opacity-60'
                              : 'border-slate-200 bg-slate-50 opacity-60'
                        }`}
                      >
                        <BadgeSvgEmblem badge={badge} unlocked={unlocked} />
                        <div className="font-semibold leading-tight">{badge.title}</div>
                        <div className="opacity-65 leading-tight">{badge.subtitle}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Export / Import Practice JSON */}
              <div
                data-testid="quiz-progress-io"
                className={`p-3 rounded-xl border space-y-2 text-xs ${
                  isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px]">
                    <span className="font-semibold">Progress History:</span>{' '}
                    {progress.attempts.length} session{progress.attempts.length === 1 ? '' : 's'} •
                    Best Mock: {progress.bestMockPct}%
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="quiz-export-json"
                      onClick={handleExportProgress}
                      className="px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      Import JSON
                    </button>
                    <input
                      ref={importInputRef}
                      data-testid="quiz-import-input"
                      type="file"
                      accept="application/json,.json"
                      aria-label="Import practice progress JSON file"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                  </div>
                </div>
                {importStatus && (
                  <div
                    role="status"
                    className={`text-[11px] px-2.5 py-1 rounded-lg ${
                      importStatus.ok
                        ? isDark
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-emerald-50 text-emerald-800'
                        : isDark
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-rose-50 text-rose-800'
                    }`}
                  >
                    {importStatus.msg}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => resetSession(mode, topicFilter)}
                  className={`px-4 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs font-mono cursor-pointer"
                >
                  Close & Return
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
