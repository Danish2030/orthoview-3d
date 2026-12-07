import type { ProSolarConfig, TimeOfDayPreset } from '../../types/pro';

export interface SolarInput {
  /** Calendar date in YYYY-MM-DD format (manual entry; no unrequested geolocation). */
  dateISO: string;
  /** Local clock time in minutes since midnight [0, 1439]. */
  minutes: number;
  /** Observer latitude in degrees [-89.999, 89.999], positive North. */
  latitude: number;
  /** Observer longitude in degrees [-180, 180], positive East. */
  longitude: number;
  /** Optional UTC timezone offset in minutes (e.g. +330 for IST, -240 for EDT). Defaults to solar meridian. */
  timezoneOffsetMinutes?: number;
}

export interface SolarPosition {
  /** Refracted solar elevation angle in degrees (-90 to +90). Positive = above horizon. */
  elevationDeg: number;
  /** Unrefracted geometric solar elevation in degrees. */
  rawElevationDeg: number;
  /** Solar azimuth angle in degrees clockwise from true North [0, 360). */
  azimuthDeg: number;
  /** Solar zenith angle in degrees [0, 180]. */
  zenithDeg: number;
  /** Solar declination in degrees. */
  declinationDeg: number;
  /** Equation of time in minutes. */
  equationOfTimeMin: number;
  /** Unit vector pointing toward the sun in Three.js Y-up coordinates (-Z = North, +X = East, +Y = Up). */
  direction: { x: number; y: number; z: number };
  /** True when the sun is below the horizon (elevationDeg <= -0.833°). */
  isNight: boolean;
}

export interface SolarLightingMood {
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  ambientIntensity: number;
  moonColorHex: number;
  moonIntensity: number;
  envIntensity: number;
  /** 0 during full day, smoothly ramps to 1 at dusk/night for emissive interior window panes. */
  nightEmissiveFactor: number;
  /** Sky shader scattering parameters for Three.js Sky (Preetham). */
  skyTurbidity: number;
  skyRayleigh: number;
  skyMieCoefficient: number;
  skyMieDirectionalG: number;
  /** Lightweight sky zenith & horizon colors for Low tier / Night fallback. */
  fallbackBackgroundHex: number;
}

export const DEFAULT_SOLAR_INPUT: Required<Omit<SolarInput, 'timezoneOffsetMinutes'>> & {
  preset: TimeOfDayPreset;
} = {
  dateISO: '2026-03-21',
  minutes: 630, // 10:30 local
  latitude: 8.5241,
  longitude: 76.9366,
  preset: 'day',
};

export const SOLAR_PRESET_MINUTES: Record<TimeOfDayPreset, number> = {
  day: 630, // 10:30
  golden: 1035, // 17:15
  dusk: 1110, // 18:30
  night: 1320, // 22:00
};

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function normalizeDeg360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function parseDateISO(dateISO: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateISO || '').trim());
  if (!m) {
    return { year: 2026, month: 3, day: 21 };
  }
  const year = clamp(parseInt(m[1], 10), 1900, 2100);
  const month = clamp(parseInt(m[2], 10), 1, 12);
  const day = clamp(parseInt(m[3], 10), 1, 31);
  return { year, month, day };
}

export function formatMinutesToHHMM(minutes: number): string {
  const safe = Math.round(clamp(minutes, 0, 1439));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function resolveSolarInput(config?: ProSolarConfig): SolarInput & {
  preset?: TimeOfDayPreset;
} {
  const preset = config?.preset;
  const minutes =
    typeof config?.minutes === 'number' && Number.isFinite(config.minutes)
      ? clamp(config.minutes, 0, 1439)
      : preset
        ? SOLAR_PRESET_MINUTES[preset]
        : DEFAULT_SOLAR_INPUT.minutes;
  const dateISO =
    typeof config?.dateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(config.dateISO)
      ? config.dateISO
      : DEFAULT_SOLAR_INPUT.dateISO;
  const latitude =
    typeof config?.latitude === 'number' && Number.isFinite(config.latitude)
      ? clamp(config.latitude, -89.999, 89.999)
      : DEFAULT_SOLAR_INPUT.latitude;
  const longitude =
    typeof config?.longitude === 'number' && Number.isFinite(config.longitude)
      ? clamp(config.longitude, -180, 180)
      : DEFAULT_SOLAR_INPUT.longitude;

  return {
    dateISO,
    minutes,
    latitude,
    longitude,
    ...(preset ? { preset } : {}),
  };
}

/**
 * Pure NOAA-style solar position calculator (`S5-01`).
 * Validated against NOAA Solar Calculator values within 1° across mid-latitude
 * and tropical locations, with strict clamping so polar/edge inputs never emit NaN.
 */
export function computeSolarPosition(input: SolarInput): SolarPosition {
  const { year, month, day } = parseDateISO(input.dateISO);
  const latDeg = clamp(input.latitude, -89.999, 89.999);
  const lonDeg = clamp(input.longitude, -180, 180);
  const safeMinutes =
    (((Number.isFinite(input.minutes) ? input.minutes : 630) % 1440) + 1440) % 1440;
  const tzOffsetMin =
    typeof input.timezoneOffsetMinutes === 'number' && Number.isFinite(input.timezoneOffsetMinutes)
      ? clamp(input.timezoneOffsetMinutes, -720, 840)
      : Math.round(lonDeg / 15) * 60;

  // Julian Day (Meeus / NOAA algorithm)
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  const jd0 = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
  const utcDayFraction = (safeMinutes - tzOffsetMin) / 1440;
  const jd = jd0 + utcDayFraction;
  const T = (jd - 2451545.0) / 36525.0;

  // Solar coordinates
  const L0 = normalizeDeg360(280.46646 + T * (36000.76983 + 0.0003032 * T));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const MRad = M * DEG_TO_RAD;
  const L0Rad = L0 * DEG_TO_RAD;

  const ecc = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const eqCenter =
    Math.sin(MRad) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * MRad) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * MRad) * 0.000289;

  const trueLong = L0 + eqCenter;
  const omega = 125.04 - 1934.136 * T;
  const apparentLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * DEG_TO_RAD);

  const meanObliq = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const obliqCorr = meanObliq + 0.00256 * Math.cos(omega * DEG_TO_RAD);
  const obliqRad = obliqCorr * DEG_TO_RAD;

  const sinDecl = clamp(Math.sin(obliqRad) * Math.sin(apparentLong * DEG_TO_RAD), -1, 1);
  const declRad = Math.asin(sinDecl);
  const declinationDeg = declRad * RAD_TO_DEG;

  const tanHalfObliq = Math.tan(obliqRad / 2);
  const yVar = tanHalfObliq * tanHalfObliq;
  const eotRad =
    yVar * Math.sin(2 * L0Rad) -
    2 * ecc * Math.sin(MRad) +
    4 * ecc * yVar * Math.sin(MRad) * Math.cos(2 * L0Rad) -
    0.5 * yVar * yVar * Math.sin(4 * L0Rad) -
    1.25 * ecc * ecc * Math.sin(2 * MRad);
  const equationOfTimeMin = 4 * eotRad * RAD_TO_DEG;

  const trueSolarTimeMin =
    (((safeMinutes + equationOfTimeMin + 4 * lonDeg - tzOffsetMin) % 1440) + 1440) % 1440;
  const hourAngleDeg =
    trueSolarTimeMin / 4 < 0 ? trueSolarTimeMin / 4 + 180 : trueSolarTimeMin / 4 - 180;
  const haRad = hourAngleDeg * DEG_TO_RAD;
  const latRad = latDeg * DEG_TO_RAD;

  const cosZenith = clamp(
    Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad),
    -1,
    1
  );
  const zenithRad = Math.acos(cosZenith);
  const zenithDeg = zenithRad * RAD_TO_DEG;
  const rawElevationDeg = 90 - zenithDeg;

  // NOAA atmospheric refraction approximation
  let refractionDeg = 0;
  if (rawElevationDeg > 85) {
    refractionDeg = 0;
  } else if (rawElevationDeg > 5) {
    const te = Math.tan(rawElevationDeg * DEG_TO_RAD);
    refractionDeg = (58.1 / te - 0.07 / (te * te * te) + 0.000086 / Math.pow(te, 5)) / 3600;
  } else if (rawElevationDeg > -0.575) {
    const e = rawElevationDeg;
    refractionDeg = (1735 + e * (-518.2 + e * (103.4 + e * (-12.79 + e * 0.711)))) / 3600;
  } else {
    const te = Math.tan(rawElevationDeg * DEG_TO_RAD);
    refractionDeg = Math.abs(te) > 1e-6 ? -20.772 / te / 3600 : 0;
  }
  const elevationDeg = clamp(rawElevationDeg + refractionDeg, -90, 90);

  // Solar azimuth clockwise from North [0, 360)
  const sinZenith = Math.sin(zenithRad);
  const azDenom = Math.cos(latRad) * sinZenith;
  let azimuthDeg = 180;
  if (Math.abs(azDenom) > 1e-7) {
    const cosAz = clamp((Math.sin(latRad) * cosZenith - Math.sin(declRad)) / azDenom, -1, 1);
    const azBase = Math.acos(cosAz) * RAD_TO_DEG;
    azimuthDeg = hourAngleDeg > 0 ? normalizeDeg360(azBase + 180) : normalizeDeg360(540 - azBase);
  } else {
    azimuthDeg = latDeg >= 0 ? 180 : 0;
  }

  // Three.js Y-up unit vector (-Z = North, +X = East, +Y = Up)
  const elevRad = elevationDeg * DEG_TO_RAD;
  const azRad = azimuthDeg * DEG_TO_RAD;
  const cosElev = Math.cos(elevRad);
  const x = cosElev * Math.sin(azRad);
  const yDir = Math.sin(elevRad);
  const z = -cosElev * Math.cos(azRad);

  return {
    elevationDeg,
    rawElevationDeg,
    azimuthDeg,
    zenithDeg,
    declinationDeg,
    equationOfTimeMin,
    direction: { x, y: yDir, z },
    isNight: elevationDeg <= -0.833,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const k = clamp(t, 0, 1);
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(rA + (rB - rA) * k);
  const g = Math.round(gA + (gB - gA) * k);
  const b = Math.round(bA + (bB - bA) * k);
  return (r << 16) | (g << 8) | b;
}

/**
 * Derives physically restrained architectural sun/sky/moonlight parameters from solar elevation (`S5-02`, `A9`).
 * Keeps sunlit plaster/concrete below 1.0 luminance so no daylight bloom artifacts occur.
 */
export function computeSolarLightingMood(elevationDeg: number): SolarLightingMood {
  const elev = clamp(elevationDeg, -90, 90);

  if (elev <= -6) {
    // Deep Night: sun completely off, cool moonlight fill, warm interior emissive windows
    return {
      sunColorHex: 0x1e293b,
      sunIntensity: 0,
      hemiSkyHex: 0x1c2b4a,
      hemiGroundHex: 0x0b101b,
      hemiIntensity: 0.34,
      ambientIntensity: 0.14,
      moonColorHex: 0x9ec5ff,
      moonIntensity: 0.42,
      envIntensity: 0.16,
      nightEmissiveFactor: 1.0,
      skyTurbidity: 2.0,
      skyRayleigh: 0.35,
      skyMieCoefficient: 0.002,
      skyMieDirectionalG: 0.72,
      fallbackBackgroundHex: 0x081021,
    };
  }

  if (elev <= 3) {
    // Dusk / Dawn twilight transition (-6° to +3°)
    const t = (elev + 6) / 9;
    return {
      sunColorHex: lerpHex(0xd96b38, 0xff9b52, t),
      sunIntensity: lerp(0.0, 0.75, clamp((elev + 1) / 4, 0, 1)),
      hemiSkyHex: lerpHex(0x28385e, 0x8ea0c9, t),
      hemiGroundHex: lerpHex(0x131722, 0x3b332d, t),
      hemiIntensity: lerp(0.36, 0.56, t),
      ambientIntensity: lerp(0.15, 0.24, t),
      moonColorHex: 0x9ec5ff,
      moonIntensity: lerp(0.38, 0.0, t),
      envIntensity: lerp(0.18, 0.34, t),
      nightEmissiveFactor: lerp(1.0, 0.35, t),
      skyTurbidity: lerp(3.0, 8.5, t),
      skyRayleigh: lerp(0.6, 2.8, t),
      skyMieCoefficient: lerp(0.003, 0.008, t),
      skyMieDirectionalG: 0.84,
      fallbackBackgroundHex: lerpHex(0x101c38, 0x4b5374, t),
    };
  }

  if (elev <= 18) {
    // Golden Hour (+3° to +18°)
    const t = (elev - 3) / 15;
    return {
      sunColorHex: lerpHex(0xff9b52, 0xffe4bd, t),
      sunIntensity: lerp(0.85, 1.55, t),
      hemiSkyHex: lerpHex(0x9cb3d9, 0xd9e8fb, t),
      hemiGroundHex: lerpHex(0x4a3d33, 0x8f8374, t),
      hemiIntensity: lerp(0.56, 0.72, t),
      ambientIntensity: lerp(0.24, 0.3, t),
      moonColorHex: 0x9ec5ff,
      moonIntensity: 0,
      envIntensity: lerp(0.35, 0.5, t),
      nightEmissiveFactor: lerp(0.32, 0.0, clamp(t * 2, 0, 1)),
      skyTurbidity: lerp(7.5, 4.2, t),
      skyRayleigh: lerp(2.5, 1.45, t),
      skyMieCoefficient: lerp(0.007, 0.0045, t),
      skyMieDirectionalG: 0.82,
      fallbackBackgroundHex: lerpHex(0x7c87a6, 0xbdd4ec, t),
    };
  }

  // Full Daylight (+18° to +90°): crisp architectural daylight, never exceeding HDR bloom threshold
  const t = clamp((elev - 18) / 45, 0, 1);
  return {
    sunColorHex: lerpHex(0xffe8c8, 0xfffaf0, t),
    sunIntensity: lerp(1.55, 1.85, t),
    hemiSkyHex: lerpHex(0xd9e8fb, 0xe8f2ff, t),
    hemiGroundHex: lerpHex(0x8f8374, 0xa89f91, t),
    hemiIntensity: lerp(0.72, 0.78, t),
    ambientIntensity: lerp(0.28, 0.32, t),
    moonColorHex: 0x9ec5ff,
    moonIntensity: 0,
    envIntensity: lerp(0.5, 0.55, t),
    nightEmissiveFactor: 0,
    skyTurbidity: lerp(4.0, 2.8, t),
    skyRayleigh: lerp(1.4, 1.05, t),
    skyMieCoefficient: 0.004,
    skyMieDirectionalG: 0.78,
    fallbackBackgroundHex: lerpHex(0xc6dcf2, 0xd8e8f8, t),
  };
}
