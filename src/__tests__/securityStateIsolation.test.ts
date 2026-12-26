import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import {
  buildDiagnosticsReport,
  clearRecentErrors,
  recordCapturedError,
  redactSensitiveUrlTokens,
} from '../utils/errorReporter';
import { loadProGallery, saveProGallery } from '../utils/proGallery';
import { STORAGE_KEYS } from '../utils/storage';

describe('Security State Isolation & Token Redaction (Browser)', () => {
  beforeEach(() => {
    localStorage.clear();
    clearRecentErrors();
    window.location.hash = '#/';
  });

  it('SEC-14: opening shared preview gallery mode preserves existing saved localStorage gallery without clobbering', () => {
    const savedProject = {
      ...DEFAULT_PRO_PROJECT,
      id: 'proj-user-saved',
      name: 'User Saved Original Residence',
    };
    const initialGallery = {
      activeProjectId: savedProject.id,
      projects: [
        {
          id: savedProject.id,
          name: savedProject.name,
          updatedAt: '2026-12-20',
          project: savedProject,
        },
      ],
    };
    saveProGallery(initialGallery);

    const sharedUntrusted = {
      ...DEFAULT_PRO_PROJECT,
      id: 'proj-user-saved', // Same colliding ID crafted by attacker link
      name: 'Injected Attacker Project',
    };

    const loaded = loadProGallery(sharedUntrusted, { skipSync: true });
    expect(loaded.activeProjectId).toBe('proj-user-saved');
    expect(loaded.projects).toHaveLength(1);
    expect(loaded.projects[0]?.name).toBe('User Saved Original Residence');

    const rawStored = localStorage.getItem(STORAGE_KEYS.PRO_GALLERY) ?? '';
    expect(rawStored).toContain('User Saved Original Residence');
    expect(rawStored).not.toContain('Injected Attacker Project');
  });

  it('SEC-16: redacts #project= hashes and bearer/api keys from diagnostics and error logs', () => {
    expect(
      redactSensitiveUrlTokens(
        'Failed loading https://app.example/#project=v1z.SecretEncodedToken12345'
      )
    ).toBe('Failed loading https://app.example/#project=[REDACTED]');
    expect(redactSensitiveUrlTokens('Header Bearer superSecretJwt.Token.Value')).toBe(
      'Header Bearer [REDACTED]'
    );

    window.location.hash = '#project=v1z.VerySecretProjectPayloadToken123456';
    recordCapturedError({
      source: 'error',
      message: 'Crash while parsing #project=v1z.VerySecretProjectPayloadToken123456',
      stack: 'Error at decode #project=v1z.VerySecretProjectPayloadToken123456',
    });

    const report = buildDiagnosticsReport();
    expect(report).not.toContain('VerySecretProjectPayloadToken123456');
    expect(report).toContain('#project=[REDACTED]');
  });
});
