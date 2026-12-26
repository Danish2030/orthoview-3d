import { describe, expect, it } from 'vitest';
import { buildHashRoute, parseHashRoute } from '../utils/hashRouter';

describe('hashRouter', () => {
  it('parses root, empty and unknown hashes safely to landing', () => {
    expect(parseHashRoute('')).toEqual({ view: 'landing' });
    expect(parseHashRoute('#')).toEqual({ view: 'landing' });
    expect(parseHashRoute('#/')).toEqual({ view: 'landing' });
    expect(parseHashRoute('#/nonexistent/route')).toEqual({ view: 'landing' });
  });

  it('parses dashboard, academic studio and sub-modules', () => {
    expect(parseHashRoute('#/dashboard')).toEqual({ view: 'dashboard' });
    expect(parseHashRoute('#/studio')).toEqual({ view: 'studio', studioModule: 'orthographic' });
    expect(parseHashRoute('#/studio/orthographic')).toEqual({
      view: 'studio',
      studioModule: 'orthographic',
    });
    expect(parseHashRoute('#/studio/lines')).toEqual({ view: 'studio', studioModule: 'lines' });
    expect(parseHashRoute('#/studio/planometric')).toEqual({
      view: 'studio',
      studioModule: 'planometric',
    });
    expect(parseHashRoute('#/studio/unknown')).toEqual({
      view: 'studio',
      studioModule: 'orthographic',
    });
  });

  it('parses pro hub and all 7 pro modules', () => {
    expect(parseHashRoute('#/pro')).toEqual({ view: 'pro-dashboard' });
    const proModules = [
      'floor-plan',
      'column-grid',
      'staircase',
      'elevation-section',
      'mep-overlay',
      'site-far',
      'boq-schedule',
    ] as const;

    for (const mod of proModules) {
      expect(parseHashRoute(`#/pro/${mod}`)).toEqual({
        view: 'pro-studio',
        proModule: mod,
      });
    }
    expect(parseHashRoute('#/pro/invalid-mod')).toEqual({ view: 'pro-dashboard' });
  });

  it('round-trips buildHashRoute <-> parseHashRoute deterministically', () => {
    expect(buildHashRoute('landing')).toBe('#/');
    expect(buildHashRoute('dashboard')).toBe('#/dashboard');
    expect(buildHashRoute('studio', 'orthographic')).toBe('#/studio');
    expect(buildHashRoute('studio', 'lines')).toBe('#/studio/lines');
    expect(buildHashRoute('pro-dashboard')).toBe('#/pro');
    expect(buildHashRoute('pro-studio', 'orthographic', 'staircase')).toBe('#/pro/staircase');
  });

  it('preserves case sensitivity when parsing shared #project= hash links', () => {
    const token = '#project=v1z.AbCdEf_123-XYZ';
    expect(parseHashRoute(token)).toEqual({
      view: 'pro-studio',
      proModule: 'floor-plan',
      sharedProjectToken: token,
    });
  });
});
