// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import {
  DOUBLE_ARROW,
  ERROR_CODE_COMPARISON,
  ERROR_CODE_PROPERTY,
  NESTED_AWAIT,
  PRISMA_ENUM_LITERAL,
  REPO_PLUGIN,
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

const ROLES_ON_CONTROLLER = {
  selector:
    "ClassDeclaration > Decorator > CallExpression[callee.name='Roles']",
  message:
    'Put @Roles on each route, not on the controller: a new route must never inherit access by accident.',
};

/**
 * A route under `classrooms/:id` without `@ClassroomAccess`: its service no longer checks membership. Matched by the
 * `@Controller('classrooms')` class or by a route path that starts with `classrooms/:id`, not by folder, so it follows
 * the route into any module.
 */
const CLASSROOM_ROUTE_WITHOUT_ACCESS = {
  selector: [
    "ClassDeclaration:has(Decorator > CallExpression[callee.name='Controller'][arguments.0.value='classrooms']) MethodDefinition:has(Decorator > CallExpression[callee.name='Param'][arguments.0.value='id']):not(:has(CallExpression[callee.name='ClassroomAccess']))",
    'MethodDefinition:has(Decorator > CallExpression[arguments.0.value=/^classrooms\\u002F:id/]):not(:has(CallExpression[callee.name="ClassroomAccess"]))',
  ].join(', '),
  message:
    'Put @ClassroomAccess() (or { ownerOnly: true }) on every route under classrooms/:id: services do not check the caller.',
};

/** Raw SQL outside `src/prisma/`: everything else persists through PrismaService and runs transactions with `db.transaction`. */
const RAW_SQL_OUTSIDE_PRISMA = {
  selector: [
    "MemberExpression[object.name='db'][property.name!='transaction']",
    "MemberExpression[property.name='raw']",
  ].join(', '),
  message:
    'Persist through PrismaService (and db.transaction). Raw SQL lives only in src/prisma/ (e.g. FsObjectsService).',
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
    plugins: { repo: REPO_PLUGIN },
    rules: {
      'repo/no-repeated-filter': 'error',
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      // A private helper goes after the last public method, not beside its caller.
      '@typescript-eslint/member-ordering': [
        'error',
        {
          default: 'never',
          classes: ['public-method', 'protected-method', 'private-method'],
        },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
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
        PRISMA_ENUM_LITERAL,
        DOUBLE_ARROW,
        NESTED_AWAIT,
        ROLES_ON_CONTROLLER,
        RAW_SQL_OUTSIDE_PRISMA,
      ],
    },
  },
  {
    // Repeats the selectors above: a later block replaces a rule's options instead of adding to them.
    files: ['src/**/*.controller.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ERROR_CODE_COMPARISON,
        ERROR_CODE_PROPERTY,
        PRISMA_ENUM_LITERAL,
        DOUBLE_ARROW,
        NESTED_AWAIT,
        ROLES_ON_CONTROLLER,
        CLASSROOM_ROUTE_WITHOUT_ACCESS,
        RAW_SQL_OUTSIDE_PRISMA,
      ],
    },
  },
  {
    // The one place raw SQL may live; the rest of the list repeats the block above. This list changes only with the
    // user's OK: express a query with the ORM and service code first.
    files: ['src/prisma/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ERROR_CODE_COMPARISON,
        ERROR_CODE_PROPERTY,
        PRISMA_ENUM_LITERAL,
        DOUBLE_ARROW,
        NESTED_AWAIT,
        ROLES_ON_CONTROLLER,
      ],
    },
  },
  {
    files: ['test/**/*.ts', '**/*.spec.ts'],
    rules: {
      'no-restricted-syntax': ['error', NESTED_AWAIT],
      // A test that `void`s a promise can end before the work does, and then fails now and then.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { ignoreVoid: false },
      ],
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    rules: {
      'no-restricted-syntax': ['error', NESTED_AWAIT, TEST_VARIABLE_NAME],
    },
  },
);
