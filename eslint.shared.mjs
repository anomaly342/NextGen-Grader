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
    "Use the Prisma enum's value (ProblemKind.OPTIONAL), not a string: from '@repo/prisma/enums' in apps/web and packages/lib, from '@repo/prisma' in apps/api. For a value that is not in Prisma, compare against its `as const` object in packages/lib (GRADE_STATUS.SOLVED_LATE).",
};

/** The field that `({ kind }) => kind === X` or `(item) => item.kind === X` compares, or null for any other callback. */
function getComparedField(callback) {
  if (callback?.type !== 'ArrowFunctionExpression') return null;
  const { params, body } = callback;
  if (body.type !== 'BinaryExpression' || body.operator !== '===') return null;
  const [param] = params;
  if (param?.type === 'Identifier') {
    const isItsField =
      body.left.type === 'MemberExpression' &&
      !body.left.computed &&
      body.left.object.name === param.name;
    return isItsField ? body.left.property.name : null;
  }
  if (param?.type !== 'ObjectPattern') return null;
  const property = param.properties.find(
    ({ value }) =>
      value?.type === 'Identifier' && value.name === body.left.name,
  );
  return property?.key.name ?? null;
}

/** Two `list.filter(({ kind }) => kind === …)` on one list and one field, in the same function. */
const NO_REPEATED_FILTER = {
  meta: {
    type: 'suggestion',
    schema: [],
    messages: {
      repeated:
        "'{{list}}' is already filtered by '{{field}}' here. Split it in one pass: Object.groupBy(list, ({ kind }) => kind), or sort by the field in the query.",
    },
  },
  create(context) {
    /** One set of `list|field` per function being visited. */
    const seenByFunction = [new Set()];
    const enterFunction = () => seenByFunction.push(new Set());
    const exitFunction = () => seenByFunction.pop();
    return {
      ':function': enterFunction,
      ':function:exit': exitFunction,
      "CallExpression[callee.property.name='filter']"(node) {
        const field = getComparedField(node.arguments[0]);
        if (field === null) return;
        const list = context.sourceCode.getText(node.callee.object);
        const seen = seenByFunction.at(-1);
        const key = `${list}|${field}`;
        if (seen.has(key)) {
          context.report({
            node,
            messageId: 'repeated',
            data: { list, field },
          });
        }
        seen.add(key);
      },
    };
  },
};

/** This repo's own rules, for what a selector cannot say. Use as `plugins: { repo: REPO_PLUGIN }`. */
export const REPO_PLUGIN = {
  rules: { 'no-repeated-filter': NO_REPEATED_FILTER },
};

/** `() => () => { … }`. */
export const DOUBLE_ARROW = {
  selector: 'ArrowFunctionExpression > ArrowFunctionExpression.body',
  message:
    'Give the outer function a body with an explicit return: () => { return () => { … }; }.',
};

/** A call that takes arguments, `new` included. `expect(await g())` is fine. */
const ARGUMENT_TAKER =
  ":matches(CallExpression:not([callee.name='expect']), NewExpression)";

/** `f(await g())`, `f({ id: await g() })`, `` f(`/${await g()}`) `` or `f((await g()).get('id'))`. */
export const NESTED_AWAIT = {
  selector: [
    `${ARGUMENT_TAKER} > AwaitExpression.arguments`,
    `${ARGUMENT_TAKER} > ObjectExpression.arguments > Property > AwaitExpression.value`,
    `${ARGUMENT_TAKER} > TemplateLiteral.arguments > AwaitExpression`,
    `${ARGUMENT_TAKER} > CallExpression.arguments > MemberExpression.callee > AwaitExpression.object`,
  ].join(', '),
  message:
    'Give the awaited value its own const first: const id = await g(); f(id).',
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
