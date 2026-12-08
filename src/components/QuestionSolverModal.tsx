import React, { useId, useMemo, useState } from 'react';
import {
  X,
  Wand2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Download,
  ExternalLink,
  Sparkles,
  Send,
  BookMarked,
  ArrowUpRight,
} from 'lucide-react';
import {
  LineProblemParams,
  PlanometricParams,
  SideViewMode,
  SolidDimensions,
  SolidRotation,
  SolidType,
  StudioModule,
  ThemeMode,
} from '../types';
import { parseEngineeringQuestion, SAMPLE_QUESTIONS } from '../utils/questionParser';
import { EXAM_BANK_24EST1004C, ExamBankQuestion } from '../utils/examBank';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface QuestionSolverModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onApplySolution: (params: {
    targetModule: StudioModule;
    solidType: SolidType;
    dimensions: SolidDimensions;
    rotation: SolidRotation;
    sideViewMode?: SideViewMode;
    lineParams?: LineProblemParams;
    planometricParams?: PlanometricParams;
    questionText?: string;
    phase2Note?: string;
    exportAfter?: boolean;
  }) => void;
}

const REPO_ISSUES = 'https://github.com/Danish2030/orthoview-3d/issues/new';

export const QuestionSolverModal: React.FC<QuestionSolverModalProps> = ({
  isOpen,
  onClose,
  theme,
  onApplySolution,
}) => {
  const [activeTab, setActiveTab] = useState<'exam' | 'custom'>('exam');
  const [question, setQuestion] = useState<string>(SAMPLE_QUESTIONS[0].text);
  const [manualEdit, setManualEdit] = useState<{
    forQuestion: string;
    dimensions: SolidDimensions;
    rotation: SolidRotation;
    sideViewMode: SideViewMode;
    lineParams?: LineProblemParams;
    planometricParams?: PlanometricParams;
  } | null>(null);
  const questionInputId = useId();
  const dialogRef = useFocusTrap(isOpen, onClose);
  const isDark = theme === 'blueprint';

  const parsed = useMemo(() => {
    if (!question.trim()) return null;
    return parseEngineeringQuestion(question);
  }, [question]);

  const activeOverride = manualEdit && manualEdit.forQuestion === question ? manualEdit : null;
  const effectiveDimensions = activeOverride?.dimensions ??
    parsed?.dimensions ?? { length: 60, width: 40, height: 50 };
  const effectiveRotation = activeOverride?.rotation ?? parsed?.rotation ?? { x: 0, y: 0, z: 0 };
  const effectiveSideViewMode = activeOverride?.sideViewMode ?? parsed?.sideViewMode ?? 'left';
  const effectiveLineParams = activeOverride?.lineParams ?? parsed?.lineParams;
  const effectivePlanometricParams = activeOverride?.planometricParams ?? parsed?.planometricParams;

  const updateOverride = (
    updater: (prev: {
      dimensions: SolidDimensions;
      rotation: SolidRotation;
      sideViewMode: SideViewMode;
      lineParams?: LineProblemParams;
      planometricParams?: PlanometricParams;
    }) => {
      dimensions: SolidDimensions;
      rotation: SolidRotation;
      sideViewMode: SideViewMode;
      lineParams?: LineProblemParams;
      planometricParams?: PlanometricParams;
    }
  ) => {
    if (!parsed) return;
    const base = {
      dimensions: effectiveDimensions,
      rotation: effectiveRotation,
      sideViewMode: effectiveSideViewMode,
      lineParams: effectiveLineParams,
      planometricParams: effectivePlanometricParams,
    };
    setManualEdit({ forQuestion: question, ...updater(base) });
  };

  if (!isOpen) return null;

  const handleGenerateCustom = (exportAfter = false) => {
    if (!parsed) return;
    onApplySolution({
      targetModule: parsed.targetModule,
      solidType: parsed.solidType,
      dimensions: effectiveDimensions,
      rotation: effectiveRotation,
      sideViewMode: effectiveSideViewMode,
      lineParams: effectiveLineParams,
      planometricParams: effectivePlanometricParams,
      questionText: question.trim(),
      exportAfter,
    });
    onClose();
  };

  const handleLoadExamQuestion = (q: ExamBankQuestion) => {
    onApplySolution({
      targetModule: q.targetModule,
      solidType: q.solidType || 'l-block',
      dimensions: q.dimensions || { length: 60, width: 40, height: 50 },
      rotation: q.rotation || { x: 0, y: 0, z: 0 },
      sideViewMode: q.sideViewMode || 'left',
      lineParams: q.lineParams,
      planometricParams: q.planometricParams,
      questionText: `${q.qNo}: ${q.title}`,
      phase2Note: q.phase2Note,
    });
    onClose();
  };

  const issueParams = new URLSearchParams({
    title: 'Custom Drawing Request',
    body: `### Engineering Graphics Question\n${
      question.trim() || '(Describe your problem or paste dimensions here)'
    }`,
  });
  const githubIssueUrl = `${REPO_ISSUES}?${issueParams.toString()}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-text">
      <button
        type="button"
        aria-label="Close question solver"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-md border-0 p-0 cursor-default"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Question Solver and Exam Bank"
        tabIndex={-1}
        className={`relative z-10 w-full max-w-3xl rounded-[28px] glass-modal overflow-hidden flex flex-col max-h-[90vh] focus:outline-none ${
          isDark ? 'text-[#f4f4f6]' : 'text-[#0d0d10]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-white/10 bg-white/[0.02]' : 'border-black/10 bg-white/40'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-current/10 border border-current/15 flex items-center justify-center">
              <Wand2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em]">
                Question Solver &amp; 24EST1004-C Exam Bank
              </h2>
              <p className="text-[11px] opacity-60">
                Load any of the 10 B.Tech exam questions or paste your own problem statement
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close question solver"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-current/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 p-1 rounded-full glass-card text-xs font-medium">
            <button
              onClick={() => setActiveTab('exam')}
              className={`py-2 rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'exam'
                  ? 'glass-pill-active font-semibold'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>24EST1004-C Exam Bank (10)</span>
            </button>
            <button
              onClick={() => setActiveTab('custom')}
              className={`py-2 rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'custom'
                  ? 'glass-pill-active font-semibold'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask Custom Question</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
          {activeTab === 'exam' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {EXAM_BANK_24EST1004C.map((q) => (
                <button
                  key={q.id}
                  onClick={() => handleLoadExamQuestion(q)}
                  className="p-4 rounded-2xl glass-card text-left flex flex-col justify-between gap-2.5 group cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-current/10">
                        {q.moduleLabel} • {q.qNo}
                      </span>
                      <span className="text-[10px] opacity-60 flex items-center gap-1">
                        {q.targetModule === 'lines'
                          ? 'Line Solver'
                          : q.targetModule === 'planometric'
                            ? 'Planometric'
                            : q.sideViewMode === 'right'
                              ? 'Ortho + RHSV'
                              : 'Ortho 3D'}
                        <ArrowUpRight className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </span>
                    </div>
                    <div className="text-xs font-semibold tracking-[-0.01em]">{q.title}</div>
                    <p className="text-[11px] opacity-60 line-clamp-2 leading-relaxed">
                      {q.statement}
                    </p>
                  </div>
                  {q.phase2Note && (
                    <div className="text-[10px] opacity-55 pt-1.5 border-t border-current/10">
                      Base solid ready • Full Phase 2 tools in v3.2
                    </div>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold opacity-60 uppercase tracking-wider">
                  Quick Sample Prompts
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_QUESTIONS.map((sample) => (
                    <button
                      key={sample.label}
                      onClick={() => setQuestion(sample.text)}
                      className="px-3 py-1 text-[11px] rounded-full glass-pill cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={questionInputId}
                  className="text-[11px] font-semibold opacity-60 uppercase tracking-wider block"
                >
                  Paste Your Engineering Graphics Question
                </label>
                <textarea
                  id={questionInputId}
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. A line AB 60 mm long has one end in HP and 30 mm in front of VP, inclined 30° to HP and 45° to VP..."
                  className="w-full rounded-2xl p-3.5 text-xs glass-input resize-none"
                />
              </div>

              {parsed && (
                <div
                  data-testid="what-i-understood"
                  className="rounded-2xl glass-card p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {parsed.confidence === 'low' ? (
                        <AlertCircle className="w-4 h-4 opacity-75" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 opacity-85" />
                      )}
                      <span>What I Understood (Editable Parameters)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-current/10 font-semibold capitalize">
                        Confidence: {parsed.confidence}
                      </span>
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-current/10 uppercase font-semibold">
                        {parsed.targetModule}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {parsed.understood.map((field) => (
                      <div
                        key={field.key}
                        className="px-2.5 py-1 rounded-lg bg-current/5 text-[10px] flex items-center gap-1.5"
                      >
                        <span className="opacity-65">{field.label}:</span>
                        <span className="font-semibold tabular-nums">{field.value}</span>
                        <span className="px-1 py-0.5 rounded bg-current/10 text-[9px] uppercase tracking-wider opacity-75">
                          {field.source}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Direct Editable Parameters before Solve */}
                  {parsed.targetModule === 'lines' && effectiveLineParams && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                      <label className="space-y-1">
                        <span className="block opacity-65">True Length (mm)</span>
                        <input
                          type="number"
                          min={20}
                          max={120}
                          aria-label="Edit True Length mm"
                          value={effectiveLineParams.trueLength}
                          onChange={(e) => {
                            const val = Math.max(20, Math.min(120, Number(e.target.value) || 20));
                            updateOverride((prev) => ({
                              ...prev,
                              lineParams: { ...effectiveLineParams, trueLength: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">End A HP (mm)</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          aria-label="Edit End A distance from HP mm"
                          value={effectiveLineParams.distHP}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                            updateOverride((prev) => ({
                              ...prev,
                              lineParams: { ...effectiveLineParams, distHP: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">End A VP (mm)</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          aria-label="Edit End A distance from VP mm"
                          value={effectiveLineParams.distVP}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                            updateOverride((prev) => ({
                              ...prev,
                              lineParams: { ...effectiveLineParams, distVP: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">θ to HP (°)</span>
                        <input
                          type="number"
                          min={0}
                          max={80}
                          aria-label="Edit angle theta to HP degrees"
                          value={effectiveLineParams.thetaHP}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(80, Number(e.target.value) || 0));
                            updateOverride((prev) => ({
                              ...prev,
                              lineParams: { ...effectiveLineParams, thetaHP: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">φ to VP (°)</span>
                        <input
                          type="number"
                          min={0}
                          max={80}
                          aria-label="Edit angle phi to VP degrees"
                          value={effectiveLineParams.phiVP}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(80, Number(e.target.value) || 0));
                            updateOverride((prev) => ({
                              ...prev,
                              lineParams: { ...effectiveLineParams, phiVP: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                    </div>
                  )}

                  {parsed.targetModule === 'planometric' && effectivePlanometricParams && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <label className="space-y-1">
                        <span className="block opacity-65">Base X (mm)</span>
                        <input
                          type="number"
                          min={20}
                          max={180}
                          aria-label="Edit Planometric Base X mm"
                          value={effectivePlanometricParams.baseX}
                          onChange={(e) => {
                            const val = Math.max(20, Math.min(180, Number(e.target.value) || 20));
                            updateOverride((prev) => ({
                              ...prev,
                              planometricParams: { ...effectivePlanometricParams, baseX: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">Base Y (mm)</span>
                        <input
                          type="number"
                          min={20}
                          max={120}
                          aria-label="Edit Planometric Base Y mm"
                          value={effectivePlanometricParams.baseY}
                          onChange={(e) => {
                            const val = Math.max(20, Math.min(120, Number(e.target.value) || 20));
                            updateOverride((prev) => ({
                              ...prev,
                              planometricParams: { ...effectivePlanometricParams, baseY: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <div className="p-2 rounded-lg bg-current/5 flex flex-col justify-center">
                        <span className="opacity-65">Blocks Detected</span>
                        <span className="font-semibold tabular-nums">
                          {effectivePlanometricParams.blocks.length} blocks
                        </span>
                      </div>
                    </div>
                  )}

                  {parsed.targetModule === 'orthographic' && (
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px]">
                      <label className="space-y-1">
                        <span className="block opacity-65">Length (mm)</span>
                        <input
                          type="number"
                          min={15}
                          max={150}
                          aria-label="Edit solid length mm"
                          value={effectiveDimensions.length}
                          onChange={(e) => {
                            const val = Math.max(15, Math.min(150, Number(e.target.value) || 15));
                            updateOverride((prev) => ({
                              ...prev,
                              dimensions: { ...prev.dimensions, length: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">Width (mm)</span>
                        <input
                          type="number"
                          min={15}
                          max={150}
                          aria-label="Edit solid width mm"
                          value={effectiveDimensions.width}
                          onChange={(e) => {
                            const val = Math.max(15, Math.min(150, Number(e.target.value) || 15));
                            updateOverride((prev) => ({
                              ...prev,
                              dimensions: { ...prev.dimensions, width: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">Height (mm)</span>
                        <input
                          type="number"
                          min={15}
                          max={150}
                          aria-label="Edit solid height mm"
                          value={effectiveDimensions.height}
                          onChange={(e) => {
                            const val = Math.max(15, Math.min(150, Number(e.target.value) || 15));
                            updateOverride((prev) => ({
                              ...prev,
                              dimensions: { ...prev.dimensions, height: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">Tilt HP (°)</span>
                        <input
                          type="number"
                          min={0}
                          max={359}
                          aria-label="Edit tilt angle to HP degrees"
                          value={effectiveRotation.x}
                          onChange={(e) => {
                            const val = (((Number(e.target.value) || 0) % 360) + 360) % 360;
                            updateOverride((prev) => ({
                              ...prev,
                              rotation: { ...prev.rotation, x: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">Tilt VP (°)</span>
                        <input
                          type="number"
                          min={0}
                          max={359}
                          aria-label="Edit tilt angle to VP degrees"
                          value={effectiveRotation.y}
                          onChange={(e) => {
                            const val = (((Number(e.target.value) || 0) % 360) + 360) % 360;
                            updateOverride((prev) => ({
                              ...prev,
                              rotation: { ...prev.rotation, y: val },
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg glass-input tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block opacity-65">Side View</span>
                        <select
                          aria-label="Edit side view mode"
                          value={effectiveSideViewMode}
                          onChange={(e) =>
                            updateOverride((prev) => ({
                              ...prev,
                              sideViewMode: e.target.value === 'right' ? 'right' : 'left',
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg glass-input"
                        >
                          <option value="left">LHSV</option>
                          <option value="right">RHSV</option>
                        </select>
                      </label>
                    </div>
                  )}

                  {parsed.missingFields.length > 0 && (
                    <div
                      data-testid="parser-missing-warning"
                      className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                        isDark
                          ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <span className="font-semibold">
                          Missing or defaulted inputs (review/edit above):
                        </span>{' '}
                        {parsed.missingFields.join(' • ')}
                      </div>
                    </div>
                  )}

                  {parsed.unsupportedConditions.length > 0 && (
                    <div
                      data-testid="parser-unsupported-warning"
                      className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                        isDark
                          ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                          : 'bg-rose-50 border-rose-300 text-rose-900'
                      }`}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <ul className="space-y-0.5 list-disc list-inside">
                        {parsed.unsupportedConditions.map((warn, idx) => (
                          <li key={idx}>{warn}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <ul className="text-[11px] opacity-65 space-y-0.5 list-disc list-inside">
                    {parsed.notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-2xl glass-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-[11px]">
                  <div className="font-semibold">Need a custom textbook part added?</div>
                  <div className="opacity-60">
                    Submit your question directly to the GitHub repository issues queue.
                  </div>
                </div>
                <a
                  href={githubIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 px-3.5 py-1.5 text-[11px] font-semibold rounded-full glass-pill flex items-center gap-1.5"
                >
                  <Send className="w-3 h-3" />
                  Send Question
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {activeTab === 'custom' && (
          <div
            className={`px-6 py-3.5 border-t flex flex-wrap items-center justify-end gap-2 ${
              isDark ? 'border-white/10 bg-white/[0.02]' : 'border-black/10 bg-white/40'
            }`}
          >
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs rounded-full glass-pill cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={() => handleGenerateCustom(false)}
              disabled={!parsed}
              className="px-4 py-2 text-xs font-semibold rounded-full glass-pill-active flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Solve &amp; Open Studio
            </button>
            {parsed?.targetModule === 'orthographic' && (
              <button
                onClick={() => handleGenerateCustom(true)}
                disabled={!parsed}
                className="px-4 py-2 text-xs font-semibold rounded-full glass-pill flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Generate &amp; Save PNG
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
