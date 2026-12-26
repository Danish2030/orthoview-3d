import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'node_modules',
      'coverage',
      'playwright-report',
      'test-results',
      'cloudflare-worker',
      'patch-rollup.cjs',
    ],
  },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      jsxA11y.flatConfigs.recommended,
    ],
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'jsx-a11y/label-has-associated-control': 'error',
      'jsx-a11y/click-events-have-key-events': 'error',
      'jsx-a11y/no-static-element-interactions': 'error',
      'jsx-a11y/no-autofocus': 'error',
      'jsx-a11y/no-noninteractive-tabindex': [
        'error',
        { tags: [], roles: ['tabpanel', 'region'], allowExpressionValues: true },
      ],
    },
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: [
      'vite.config.ts',
      'vitest.config.ts',
      'playwright.config.ts',
      'tests/**/*.{ts,tsx}',
      'src/api/**/*.ts',
      'api/**/*.ts',
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: [
      'src/engine/**/*.ts',
      'src/core/csv.ts',
      'src/core/dxfWriter.ts',
      'src/core/jsonSafety.ts',
      'src/core/stlPositions.ts',
      'src/core/stlWriter.ts',
      'src/core/svgPrimitives.ts',
      'src/utils/floorPlanGeometry.ts',
      'src/utils/proMetrics.ts',
      'src/utils/proPresets.ts',
      'src/utils/proUnits.ts',
      'src/utils/projectionMath.ts',
      'src/utils/questionParser.ts',
      'src/utils/geometryGenerators.ts',
      'src/utils/proExport.ts',
      'src/utils/exportDrawingSheet.ts',
      'src/utils/examBank.ts',
      'src/types/pro.ts',
      'src/types/index.ts',
      'src/data/solidPresets.ts',
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.es2022,
        CompressionStream: 'readonly',
        DecompressionStream: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
        structuredClone: 'readonly',
        console: 'readonly',
      },
    },
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'window',
          message: 'Headless CAD engine must never reference window.',
        },
        {
          name: 'document',
          message: 'Headless CAD engine must never reference document.',
        },
        {
          name: 'localStorage',
          message: 'Headless CAD engine must never reference localStorage.',
        },
        {
          name: 'sessionStorage',
          message: 'Headless CAD engine must never reference sessionStorage.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Headless CAD engine must remain React-free.' },
            { name: 'react-dom', message: 'Headless CAD engine must remain React-free.' },
          ],
          patterns: [
            '**/components/**',
            '**/hooks/**',
            '**/contexts/**',
            '**/download*',
            '**/browserExport*',
            '**/exportWorkerClient*',
          ],
        },
      ],
    },
  }
);
