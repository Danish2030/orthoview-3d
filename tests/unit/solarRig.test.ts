import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeSolarLightingMood,
  computeSolarPosition,
  formatMinutesToHHMM,
  resolveSolarInput,
  SOLAR_PRESET_MINUTES,
} from '../../src/render/lighting/solar';

describe('Stage 5 S5-01: Pure NOAA Solar Position Engine', () => {
  // Official NOAA Solar Calculations reference benchmarks (tolerance: <= 1.0 deg per S5-01)
  const NOAA_BENCHMARKS = [
    {
      label: 'Boulder CO — Exact Meridian Solstice Noon (2010-06-21 12:00 UTC-7)',
      input: {
        dateISO: '2010-06-21',
        minutes: 720,
        latitude: 40.0,
        longitude: -105.0,
        timezoneOffsetMinutes: -420,
      },
      expectedElevationDeg: 73.44,
      expectedAzimuthDeg: 179.0,
    },
    {
      label: 'New York — Summer Solstice Noon (2026-06-21 12:00 EDT / UTC-4)',
      input: {
        dateISO: '2026-06-21',
        minutes: 720,
        latitude: 40.7128,
        longitude: -74.006,
        timezoneOffsetMinutes: -240,
      },
      expectedElevationDeg: 68.89,
      expectedAzimuthDeg: 140.48,
    },
    {
      label: 'London — Vernal Equinox Afternoon (2026-03-21 15:00 UTC)',
      input: {
        dateISO: '2026-03-21',
        minutes: 900,
        latitude: 51.5074,
        longitude: -0.1278,
        timezoneOffsetMinutes: 0,
      },
      expectedElevationDeg: 27.41,
      expectedAzimuthDeg: 230.3,
    },
    {
      label: 'Tokyo — Autumn Morning (2026-09-22 09:00 JST / UTC+9)',
      input: {
        dateISO: '2026-09-22',
        minutes: 540,
        latitude: 35.6762,
        longitude: 139.6503,
        timezoneOffsetMinutes: 540,
      },
      expectedElevationDeg: 39.74,
      expectedAzimuthDeg: 125.84,
    },
    {
      label: 'Sydney — Southern Summer Noon (2026-12-21 12:00 AEDT / UTC+11)',
      input: {
        dateISO: '2026-12-21',
        minutes: 720,
        latitude: -33.8688,
        longitude: 151.2093,
        timezoneOffsetMinutes: 660,
      },
      expectedElevationDeg: 74.41,
      expectedAzimuthDeg: 51.47,
    },
  ];

  for (const bm of NOAA_BENCHMARKS) {
    it(`matches NOAA solar elevation & azimuth within 1° for ${bm.label}`, () => {
      const pos = computeSolarPosition(bm.input);
      expect(Number.isFinite(pos.elevationDeg)).toBe(true);
      expect(Number.isFinite(pos.azimuthDeg)).toBe(true);
      expect(Math.abs(pos.elevationDeg - bm.expectedElevationDeg)).toBeLessThanOrEqual(1.0);
      expect(Math.abs(pos.azimuthDeg - bm.expectedAzimuthDeg)).toBeLessThanOrEqual(1.0);

      // Unit direction vector length === 1 and Y === sin(elevation)
      const mag = Math.hypot(pos.direction.x, pos.direction.y, pos.direction.z);
      expect(mag).toBeCloseTo(1.0, 5);
      expect(pos.direction.y).toBeCloseTo(Math.sin((pos.elevationDeg * Math.PI) / 180), 5);
    });
  }

  it('handles polar latitudes (±89.99°, ±90°) and out-of-range inputs without NaN', () => {
    const edgeCases = [
      { dateISO: '2026-06-21', minutes: 0, latitude: 90, longitude: 0 },
      { dateISO: '2026-12-21', minutes: 720, latitude: 89.99, longitude: 15 },
      { dateISO: '2026-06-21', minutes: 720, latitude: -90, longitude: -45 },
      { dateISO: '2026-12-21', minutes: 1439, latitude: -89.95, longitude: 180 },
      { dateISO: 'invalid-date', minutes: Number.NaN, latitude: 120, longitude: -250 },
    ];

    for (const ec of edgeCases) {
      const pos = computeSolarPosition(ec);
      expect(Number.isNaN(pos.elevationDeg)).toBe(false);
      expect(Number.isNaN(pos.azimuthDeg)).toBe(false);
      expect(Number.isNaN(pos.zenithDeg)).toBe(false);
      expect(Number.isNaN(pos.direction.x)).toBe(false);
      expect(Number.isNaN(pos.direction.y)).toBe(false);
      expect(Number.isNaN(pos.direction.z)).toBe(false);
      expect(pos.elevationDeg).toBeGreaterThanOrEqual(-90);
      expect(pos.elevationDeg).toBeLessThanOrEqual(90);
      expect(pos.azimuthDeg).toBeGreaterThanOrEqual(0);
      expect(pos.azimuthDeg).toBeLessThan(360);
    }
  });

  it('ramps lighting mood cleanly across Day, Golden Hour, Dusk, and Night (A9 no daylight bloom)', () => {
    const dayMood = computeSolarLightingMood(55);
    const goldenMood = computeSolarLightingMood(8);
    const duskMood = computeSolarLightingMood(-1);
    const nightMood = computeSolarLightingMood(-25);

    expect(dayMood.sunIntensity).toBeGreaterThan(goldenMood.sunIntensity);
    expect(dayMood.nightEmissiveFactor).toBe(0);
    expect(goldenMood.sunIntensity).toBeGreaterThan(0.5);
    expect(duskMood.nightEmissiveFactor).toBeGreaterThan(0.3);
    expect(nightMood.sunIntensity).toBe(0);
    expect(nightMood.moonIntensity).toBeGreaterThan(0);
    expect(nightMood.nightEmissiveFactor).toBe(1);
  });

  it('formats minutes and resolves solar presets cleanly without geolocation calls', () => {
    expect(formatMinutesToHHMM(0)).toBe('00:00');
    expect(formatMinutesToHHMM(SOLAR_PRESET_MINUTES.golden)).toBe('17:15');
    expect(formatMinutesToHHMM(1439)).toBe('23:59');

    const resolved = resolveSolarInput({ preset: 'night' });
    expect(resolved.minutes).toBe(SOLAR_PRESET_MINUTES.night);

    const solarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/render/lighting/solar.ts'),
      'utf8'
    );
    expect(solarSrc).not.toContain('navigator.geolocation');
  });
});
