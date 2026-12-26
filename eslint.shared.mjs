// no-restricted-syntax and no-restricted-imports entries shared by the workspaces' ESLint configs.

const CODE_NAME = '/(^code$|ErrorCode$)/';
const CODE_LITERAL = '/^[A-Z][A-Z0-9_]+$/';

/** `x.code === 'SOME_CODE'` or `errorCode !== 'SOME_CODE'`, either way round. */
export const ERROR_CODE_COMPARISON = {
  selector: [
    `BinaryExpression[operator=/^[!=]==?$/][left.name=${CODE_NAME}][right.value=${CODE_LITERAL}]`,
    `BinaryExpression[operator=/^[!=]==?$/][left.property.name=${CODE_NAME}][right.value=${CODE_LITERAL}]`,
    `BinaryExpression[operator=/^[!=]==?$/][right.name=${CODE_NAME}][left.value=${CODE_LITERAL}]`,
    `BinaryExpression[operator=/^[!=]==?$/][right.property.name=${CODE_NAME}][left.value=${CODE_LITERAL}]`,
  ].join(', '),
  message:
    "Compare error codes against AUTH_ERROR_CODE ('@repo/lib/auth/error-codes') or API_ERROR_CODE ('@repo/lib/api/error-codes'), not a string.",
};

/** Columns that hold a Prisma enum, as a variable or a property. */
const ENUM_NAME =
  '/^(role|gradingMode|semester|language|problemKind|visibility|status|verdict)$/';

/** `problemKind === 'OPTIONAL'` either way round, or `switch (role) { case 'TEACHER': … }`. */
export const PRISMA_ENUM_LITERAL = {
  selector: [
    `BinaryExpression[operator=/^[!=]==?$/]:matches([left.name=${ENUM_NAME}], [left.property.name=${ENUM_NAME}])[right.value=${CODE_LITERAL}]`,
    `BinaryExpression[operator=/^[!=]==?$/]:matches([right.name=${ENUM_NAME}], [right.property.name=${ENUM_NAME}])[left.value=${CODE_LITERAL}]`,
    `SwitchStatement:matches([discriminant.name=${ENUM_NAME}], [discriminant.property.name=${ENUM_NAME}]) > SwitchCase[test.value=${CODE_LITERAL}]`,
  ].join(', '),
  message:
    "Use the Prisma enum's value (ProblemKind.OPTIONAL), not a string: from '@repo/prisma/enums' in apps/web and packages/lib, from '@repo/prisma' in apps/api.",
};

/** `() => () => { … }`. */
export const DOUBLE_ARROW = {
  selector: 'ArrowFunctionExpression > ArrowFunctionExpression.body',
  message:
    'Give the outer function a body with an explicit return: () => { return () => { … }; }.',
};

/** `{ code: 'SOME_CODE' }` in an error body the API throws. */
export const ERROR_CODE_PROPERTY = {
  selector: `Property[key.name='code'][value.value=${CODE_LITERAL}]`,
  message:
    "Throw with a code from AUTH_ERROR_CODE ('@repo/lib/auth/error-codes') or API_ERROR_CODE ('@repo/lib/api/error-codes'), not a string.",
};

/** `interface FooProps` / `type FooProps` for a React component. */
export const NAMED_PROPS_TYPE = {
  selector:
    'TSInterfaceDeclaration[id.name=/Props$/], TSTypeAliasDeclaration[id.name=/Props$/]',
  message:
    'Write component props inline in the signature: ({ a }: { a: string }).',
};

/** A stylesheet of our own (`./x.css`, `@/x.css`); a package's (`katex/dist/katex.min.css`) is fine. */
export const OWN_CSS_IMPORT = {
  regex: '^(\\.|@/).*\\.css$',
  message:
    "Write CSS that Tailwind classes cannot say in 'src/app/globals.css'.",
};

/** `@repo/ui/components/button` instead of `@repo/ui/button`. */
export const UI_COMPONENTS_IMPORT = {
  group: ['@repo/ui/components/*'],
  message: "Import shadcn components as '@repo/ui/<name>'.",
};
