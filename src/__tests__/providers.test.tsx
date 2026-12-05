import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AuthModal } from '../components/AuthModal';
import {
  LocalStorageAuthProvider,
  LocalStorageProjectStore,
  makeProfileInitials,
} from '../services/providers';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  inspectStorageSchema,
  STORAGE_KEYS,
} from '../utils/storage';
import type { SavedQuestionRecord } from '../types';

const SAMPLE_QUESTIONS: SavedQuestionRecord[] = [
  {
    id: 'q-test-1',
    title: 'Sample Hex Prism',
    question: 'Hexagonal prism resting on HP',
    module: 'orthographic',
    solidType: 'hex-prism',
    dimensions: { length: 40, width: 40, height: 70 },
    rotation: { x: 0, y: 0, z: 0 },
    createdAt: 'Module 1',
  },
];

describe('LocalStorageAuthProvider & LocalStorageProjectStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('computes profile initials robustly', () => {
    expect(makeProfileInitials('Alex Morgan')).toBe('AM');
    expect(makeProfileInitials('Priya')).toBe('PR');
    expect(makeProfileInitials('   ')).toBe('VD');
  });

  it('saves, reads, recovers from corrupt JSON, and clears local profiles', () => {
    const provider = new LocalStorageAuthProvider();
    expect(provider.getProfile()).toBeNull();

    localStorage.setItem(STORAGE_KEYS.USER, '{corrupt json');
    expect(provider.getProfile()).toBeNull();

    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify({ name: '   ', branch: 'X' }));
    expect(provider.getProfile()).toBeNull();

    const saved = provider.saveProfile({
      name: '  Rohan Verma  ',
      email: 'rohan@example.edu',
      branch: 'Civil CAD',
      initials: '',
    });
    expect(saved.name).toBe('Rohan Verma');
    expect(saved.initials).toBe('RV');
    expect(provider.getProfile()).toEqual(saved);

    provider.clearProfile();
    expect(provider.getProfile()).toBeNull();
  });

  it('creates explicitly marked Guest and Demo profiles', () => {
    const provider = new LocalStorageAuthProvider();

    const guest = provider.createGuestProfile();
    expect(guest.isGuest).toBe(true);
    expect(guest.name).toBe('Guest Workspace');
    expect(provider.getProfile()?.isGuest).toBe(true);

    const demo = provider.createDemoProfile();
    expect(demo.isDemo).toBe(true);
    expect(demo.name).toBe('Alex Morgan');
    expect(provider.getProfile()?.isDemo).toBe(true);
  });

  it('persists Pro projects and Academic question records via ProjectStore', () => {
    const store = new LocalStorageProjectStore();

    expect(store.loadProProject().name).toBe(DEFAULT_PRO_PROJECT.name);

    const updated = { ...DEFAULT_PRO_PROJECT, name: 'Tower B Commercial' };
    expect(store.saveProProject(updated)).toBe(true);
    expect(store.loadProProject().name).toBe('Tower B Commercial');

    store.clearProProject();
    expect(store.loadProProject().name).toBe(DEFAULT_PRO_PROJECT.name);

    expect(store.loadSavedQuestions(SAMPLE_QUESTIONS)).toEqual(SAMPLE_QUESTIONS);
    const nextQuestions = [
      ...SAMPLE_QUESTIONS,
      { ...SAMPLE_QUESTIONS[0], id: 'q-test-2', title: 'Cone on HP' },
    ];
    expect(store.saveSavedQuestions(nextQuestions)).toBe(true);
    expect(store.loadSavedQuestions(SAMPLE_QUESTIONS)).toHaveLength(2);
  });

  it('renders honest Create Profile / Continue as Guest dialog with no password field', () => {
    const onSelectProfile = vi.fn();
    const onClose = vi.fn();
    const provider = new LocalStorageAuthProvider();

    const { container } = render(
      <AuthModal
        isOpen
        onClose={onClose}
        theme="blueprint"
        onSelectProfile={onSelectProfile}
        authProvider={provider}
      />
    );

    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByText(/Sign In/i)).toBeNull();
    expect(screen.queryByText(/Create Account/i)).toBeNull();

    // Submit local profile without needing any password
    fireEvent.change(screen.getByLabelText(/Display Name/i), {
      target: { value: 'Neha Kulkarni' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Create Profile$/i }));
    expect(onSelectProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Neha Kulkarni',
        initials: 'NK',
      })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports Continue as Guest and clearly labelled Demo profile actions', () => {
    const onSelectProfile = vi.fn();
    const onClose = vi.fn();
    const provider = new LocalStorageAuthProvider();

    render(
      <AuthModal
        isOpen
        onClose={onClose}
        theme="paper"
        onSelectProfile={onSelectProfile}
        authProvider={provider}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Continue as Guest/i }));
    expect(onSelectProfile).toHaveBeenCalledWith(
      expect.objectContaining({ isGuest: true, name: 'Guest Workspace' })
    );

    fireEvent.click(screen.getByRole('button', { name: /Demo Profile \(Sample Data Only\)/i }));
    expect(onSelectProfile).toHaveBeenCalledWith(
      expect.objectContaining({ isDemo: true, name: 'Alex Morgan' })
    );
  });

  it('upgrades unwrapped legacy Pro projects to current __vdSchema and preserves future-schema data', () => {
    localStorage.setItem(
      STORAGE_KEYS.PRO_PROJECT,
      JSON.stringify({ name: 'Legacy Unwrapped Villa', buildingLevels: { plinthHeightMm: 0 } })
    );
    const store = new LocalStorageProjectStore();
    const loaded = store.loadProProject();
    expect(loaded.name).toBe('Legacy Unwrapped Villa');
    expect(loaded.buildingLevels.plinthHeightMm).toBe(0);
    expect(inspectStorageSchema(STORAGE_KEYS.PRO_PROJECT)).toEqual({
      status: 'current',
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    });
    const wrapped = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT) || '{}') as {
      __vdSchema?: number;
      data?: { buildingLevels?: { plinthHeightMm?: number } };
    };
    expect(wrapped.__vdSchema).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
    expect(wrapped.data?.buildingLevels?.plinthHeightMm).toBe(0);

    const futurePayload = JSON.stringify({
      __vdSchema: 99,
      data: { name: 'Future v99 Project' },
    });
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, futurePayload);
    const onFutureSchema = vi.fn();
    const guardedStore = new LocalStorageProjectStore({ onFutureSchema });
    const fallbackProject = guardedStore.loadProProject();
    expect(fallbackProject.name).toBe(DEFAULT_PRO_PROJECT.name);
    expect(onFutureSchema).toHaveBeenCalledWith(STORAGE_KEYS.PRO_PROJECT, 99);
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBe(futurePayload);
  });
});
