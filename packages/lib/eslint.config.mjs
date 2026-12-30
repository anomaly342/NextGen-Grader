// @ts-check
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import {
  DOUBLE_ARROW,
  ERROR_CODE_COMPARISON,
  NESTED_AWAIT,
  PRISMA_ENUM_LITERAL,
  REPO_PLUGIN,
} from '../../eslint.shared.mjs';

export default tseslint.config(
  { ignores: ['eslint.config.mjs'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { repo: REPO_PLUGIN },
    rules: {
      'repo/no-repeated-filter': 'error',
      '@typescript-eslint/no-deprecated': 'error',
    },
  },
  {
    // Tests compare against known-good literals on purpose (CODING_STANDARDS.md).
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ERROR_CODE_COMPARISON,
        PRISMA_ENUM_LITERAL,
        DOUBLE_ARROW,
        NESTED_AWAIT,
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/hooks/use-socket.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'socket.io-client',
              message:
                "Open the socket through useSocket ('src/hooks/use-socket.ts'). Its types may be imported anywhere.",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    // Last, so it wins: a misplaced hook file is reported once, on the whole file.
    files: ['src/**/use-*.{ts,tsx}'],
    ignores: ['src/hooks/*'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Program',
          message: "Shared hooks belong in 'src/hooks/', whatever their area.",
        },
      ],
    },
  },
);
