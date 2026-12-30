import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import {
  DOUBLE_ARROW,
  ERROR_CODE_COMPARISON,
  NAMED_PROPS_TYPE,
  NESTED_AWAIT,
  OWN_CSS_IMPORT,
  PRISMA_ENUM_LITERAL,
  REPO_PLUGIN,
  UI_COMPONENTS_IMPORT,
} from '../../eslint.shared.mjs';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The editor's ESLint runs every workspace in one process; without this, typescript-eslint
    // tries to infer the root, sees packages/lib and apps/api, and refuses to pick one.
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // Typed linting for app code only: root .mjs files are not in tsconfig.
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { projectService: true },
    },
    rules: { '@typescript-eslint/no-deprecated': 'error' },
  },
  {
    plugins: { repo: REPO_PLUGIN },
    rules: {
      'repo/no-repeated-filter': 'error',
      'no-restricted-imports': ['error', { patterns: [UI_COMPONENTS_IMPORT] }],
      'no-restricted-syntax': [
        'error',
        ERROR_CODE_COMPARISON,
        PRISMA_ENUM_LITERAL,
        DOUBLE_ARROW,
        NESTED_AWAIT,
      ],
      // eslint-config-next only warns.
      '@typescript-eslint/no-unused-vars': 'error',
    },
  },
  {
    // One place copes with storage that is unavailable or holds broken JSON.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/hooks/use-local-storage.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message:
            "Read and write browser storage through useLocalStorage ('src/hooks/use-local-storage.ts').",
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'window',
          property: 'localStorage',
          message:
            "Read and write browser storage through useLocalStorage ('src/hooks/use-local-storage.ts').",
        },
      ],
    },
  },
  {
    // A later no-restricted-imports replaces the earlier one, so repeat UI_COMPONENTS_IMPORT.
    files: ['src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@repo/lib/api/browser-client',
              message:
                "Call the browser API client from a hook in 'src/hooks/', not from a component.",
            },
            {
              name: '@tanstack/react-query',
              message:
                "Use TanStack Query from a hook in 'src/hooks/' (or 'src/providers/'), not from a component.",
            },
          ],
          patterns: [UI_COMPONENTS_IMPORT, OWN_CSS_IMPORT],
        },
      ],
    },
  },
  {
    // A later no-restricted-syntax replaces the earlier one, so repeat the shared entries.
    files: ['**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ERROR_CODE_COMPARISON,
        PRISMA_ENUM_LITERAL,
        DOUBLE_ARROW,
        NAMED_PROPS_TYPE,
        NESTED_AWAIT,
      ],
    },
  },
  {
    // Last, so it wins: a test file outside src/tests/ is reported once, on the whole file.
    files: ['**/*.test.{ts,tsx}'],
    ignores: ['src/tests/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Program',
          message: "Unit tests belong in 'src/tests/'.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Local gitignored headless screenshot harness:
    'scripts/visual/**',
  ]),
]);

export default eslintConfig;
