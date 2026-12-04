import { builtinEnvironments } from 'vitest/environments';

/**
 * Direct local wrapper around Vitest's built-in jsdom environment so Vitest
 * resolves `./src/test/vitest-jsdom-env.ts` directly without probing parent
 * directories above the workspace for a third-party `vitest-environment-jsdom`.
 */
export default builtinEnvironments.jsdom;
