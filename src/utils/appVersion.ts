/**
 * Single source of truth for the application semantic version,
 * injected at build/test time from `package.json` via Vite `define`.
 */
export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '4.1.5';

export const APP_VERSION_TAG = `v${APP_VERSION}`;
