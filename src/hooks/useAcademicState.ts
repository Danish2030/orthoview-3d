import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LINE_COLORS,
  DEFAULT_TITLE_BLOCK_FIELDS,
  DEFAULT_TITLE_BLOCK_OPTIONS,
  DisplayOptions,
  LineProblemParams,
  PlanometricParams,
  SavedQuestionRecord,
  SolidDimensions,
  SolidRotation,
  SolidType,
  StudioModule,
  TitleBlockMeta,
  TitleBlockOptions,
  UserProfile,
} from '../types';
import { Q1_DEFAULT_LINE, Q2_DEFAULT_PLANOMETRIC } from '../utils/examBank';
import { SOLID_PRESETS } from '../data/solidPresets';
import { readStorageJson, STORAGE_KEYS, writeStorageJson } from '../utils/storage';
import { LocalStorageProjectStore } from '../services/providers';
import { useHistory } from './useHistory';

export interface AcademicDocumentState {
  currentSolid: SolidType;
  dimensions: SolidDimensions;
  rotation: SolidRotation;
  titleBlockMeta: TitleBlockMeta;
}

export function useAcademicState(
  user: UserProfile | null,
  defaultSavedQuestions: SavedQuestionRecord[],
  onQuotaExceeded?: (key: string) => void
) {
  const projectStore = useMemo(
    () => new LocalStorageProjectStore({ onQuotaExceeded }),
    [onQuotaExceeded]
  );
  const [activeModule, setActiveModule] = useState<StudioModule>('orthographic');
  const [savedQuestions, setSavedQuestions] = useState<SavedQuestionRecord[]>(() =>
    projectStore.loadSavedQuestions(defaultSavedQuestions)
  );

  const [lineParams, setLineParams] = useState<LineProblemParams>(Q1_DEFAULT_LINE);
  const [planometricParams, setPlanometricParams] =
    useState<PlanometricParams>(Q2_DEFAULT_PLANOMETRIC);

  const academicHistory = useHistory<AcademicDocumentState>(
    () => {
      const defaultMeta: TitleBlockMeta = {
        name: user?.name || 'Student Name',
        className: user?.branch || 'Section A',
        rollNo: '01',
        dwgNo: 'EXP-01',
        date: new Date().toLocaleDateString('en-GB'),
        scale: '1:1',
        grade: '',
        valuedBy: '',
      };
      const savedMeta = readStorageJson<TitleBlockMeta>(STORAGE_KEYS.TITLE_BLOCK_META, defaultMeta);
      return {
        currentSolid: 'l-block',
        dimensions: { length: 60, width: 40, height: 50 },
        rotation: { x: 0, y: 0, z: 0 },
        titleBlockMeta: savedMeta,
      };
    },
    { limit: 40 }
  );

  const { currentSolid, dimensions, rotation, titleBlockMeta } = academicHistory.present;

  const setDimensions = useCallback(
    (nextDims: SolidDimensions) => {
      academicHistory.set((prev) => ({ ...prev, dimensions: nextDims }), {
        coalesceKey: 'academic-dimensions',
      });
    },
    [academicHistory]
  );

  const setRotation = useCallback(
    (nextRot: SolidRotation) => {
      academicHistory.set((prev) => ({ ...prev, rotation: nextRot }), {
        coalesceKey: 'academic-rotation',
      });
    },
    [academicHistory]
  );

  const setTitleBlockMeta = useCallback(
    (nextMeta: TitleBlockMeta) => {
      academicHistory.set((prev) => ({ ...prev, titleBlockMeta: nextMeta }), {
        coalesceKey: 'academic-titleblock',
      });
    },
    [academicHistory]
  );

  const [titleBlockOptions, setTitleBlockOptions] = useState<TitleBlockOptions>(() =>
    readStorageJson<TitleBlockOptions>(
      STORAGE_KEYS.TITLE_BLOCK_OPTIONS,
      DEFAULT_TITLE_BLOCK_OPTIONS,
      {
        validate: (raw) => {
          const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<TitleBlockOptions>;
          return {
            ...DEFAULT_TITLE_BLOCK_OPTIONS,
            ...parsed,
            dividerStyle: parsed.dividerStyle || 'dotted',
            lineColors: {
              ...DEFAULT_LINE_COLORS,
              ...(parsed.lineColors || {}),
            },
            fields: {
              ...DEFAULT_TITLE_BLOCK_FIELDS,
              ...(parsed.fields || {}),
            },
          };
        },
      }
    )
  );

  const [displayOptions, setDisplayOptions] = useState<DisplayOptions>({
    showHiddenLines: true,
    showProjectors: true,
    showDimensions: true,
    showMiterLine: true,
    show3DPlanes: false,
    show3DGrid: true,
    show3DAxes: true,
    showSightArrows: true,
    showCenterLines: true,
    renderStyle: 'aluminum',
    transferMethod: 'miter',
    sideViewMode: 'left',
    unfoldProgress: 0,
    showHatching: false,
    showContactShadow: true,
  });

  useEffect(() => {
    writeStorageJson(STORAGE_KEYS.TITLE_BLOCK_META, titleBlockMeta, { onQuotaExceeded });
  }, [titleBlockMeta, onQuotaExceeded]);

  useEffect(() => {
    writeStorageJson(STORAGE_KEYS.TITLE_BLOCK_OPTIONS, titleBlockOptions, { onQuotaExceeded });
  }, [titleBlockOptions, onQuotaExceeded]);

  useEffect(() => {
    projectStore.saveSavedQuestions(savedQuestions);
  }, [projectStore, savedQuestions]);

  const selectSolidPreset = useCallback(
    (type: SolidType) => {
      const preset = SOLID_PRESETS.find((p) => p.id === type);
      academicHistory.set((prev) => ({
        ...prev,
        currentSolid: type,
        dimensions: preset ? preset.defaultDimensions : prev.dimensions,
        rotation: preset ? { x: 0, y: 0, z: 0 } : prev.rotation,
      }));
    },
    [academicHistory]
  );

  return {
    activeModule,
    setActiveModule,
    savedQuestions,
    setSavedQuestions,
    lineParams,
    setLineParams,
    planometricParams,
    setPlanometricParams,
    academicHistory,
    currentSolid,
    dimensions,
    rotation,
    titleBlockMeta,
    setDimensions,
    setRotation,
    setTitleBlockMeta,
    titleBlockOptions,
    setTitleBlockOptions,
    displayOptions,
    setDisplayOptions,
    selectSolidPreset,
  };
}
