// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import {
  ERROR_CODE_COMPARISON,
  ERROR_CODE_PROPERTY,
} from '../../eslint.shared.mjs';

/** A variable declared in an `it` (or `it.each`) callback. Helper functions, destructured names and `for (let i…` counters are free. */
const TEST_VARIABLE_NAME = {
  selector: [
    "CallExpression[callee.name='it']",
    "CallExpression[callee.object.name='it']",
    "CallExpression[callee.callee.object.name='it']",
  ]
    .map(
      (call) =>
        `${call} :not(ForStatement) > VariableDeclaration > VariableDeclarator[init.type!=/Function/] > Identifier.id[name!=/^(input|mock|actual|expected)([A-Z]|$)/]`,
    )
    .join(', '),
  message: 'Name a test variable inputX, mockX, actualX or expectedX.',
};

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      // `const { passwordHash: _, ...rest } = row` drops a field on purpose.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true },
      ],
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
  {
    // Tests compare against known-good literals on purpose (CODING_STANDARDS.md).
    ignores: ['**/*.spec.ts', 'test/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ERROR_CODE_COMPARISON,
        ERROR_CODE_PROPERTY,
        {
          selector:
            "ClassDeclaration > Decorator > CallExpression[callee.name='Roles']",
          message:
            'Put @Roles on each route, not on the controller: a new route must never inherit access by accident.',
        },
      ],
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    rules: {
      'no-restricted-syntax': ['error', TEST_VARIABLE_NAME],
    },
  },
);
