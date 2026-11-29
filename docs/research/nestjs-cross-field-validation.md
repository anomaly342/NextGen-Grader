# NestJS v11: cross-field validation with `ValidationPipe` and class-validator

Research note, 2026-11-26. Installed versions (`bun.lock`): `@nestjs/common@11.2.8`, `class-validator@0.15.1`,
`class-transformer@0.5.1`. Source links pin tags [`nest v11.2.8`](https://github.com/nestjs/nest/tree/v11.2.8),
[`class-validator v0.15.1`](https://github.com/typestack/class-validator/tree/v0.15.1) and
[`class-transformer v0.5.1`](https://github.com/typestack/class-transformer/tree/v0.5.1). Docs are cited from
[docs.nestjs.com/application/validation](https://docs.nestjs.com/application/validation) and, for line numbers, from the
docs source repo at commit
[`5963b5e`](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1).

## Summary / recommendation

- Yes, cross-field rules are supported, but not by Nest. `ValidationPipe` only builds a class instance and calls
  class-validator's `validate()`. Every rule, conditional or not, is class-validator's.
- class-validator has three tools for it. `@ValidateIf(cond)` turns **all** validators on a property on or off. The
  per-validator `validateIf` option (new in 0.15.x) turns **one** validator on or off. A custom validator
  (`registerDecorator` or `@ValidatorConstraint` + `@Validate`) gets the whole object as `args.object`.
- There are no class-level validators. Every rule is attached to a property. A whole-object rule is a custom validator
  on one property that reads its siblings.
- `@ValidateIf` alone cannot say "absent in mode A, whole number >= 1 in mode B". The same validators run in both
  branches. The per-validator `validateIf` option can say it, at the cost of repeating the condition on every validator.
- Keep the custom `@FitsGradingMode()` decorator. It states the rule once, gives one message, and is the pattern the
  class-validator README shows (`@IsLongerThan`).
- Validators see class field initializers: the pipe validates `plainToInstance(Dto, body)`. With this repo's options the
  handler does **not** get the original body either. It gets `classToPlain(instance)`, so initializers reach it too.
- The PATCH "merge with stored values" check cannot live in the DTO. A validator only sees the body, not the route `:id`
  or the database row. Do it in the service.

## 1. What `ValidationPipe` does vs. what class-validator does

The docs say it plainly: "`ValidationPipe` validates classes decorated with class-validator rules"
([validation.md L5](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1#L5)).
The pipe's options are its own few plus "all `class-validator` options (inherited from the `ValidatorOptions`
interface)"
([L30-L42](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1#L30-L42)).
For custom validators the page sends you to class-validator: "Read more about custom validators … in the class-validator
repository"
([L722](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1#L722)).
The page never mentions `@ValidateIf` except in one warning about `@IsOptional()` and `null`
([L221](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1#L221)).

The source agrees. In
[`validation.pipe.ts`](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts), the pipe:

- splits its own options off and passes the rest on as `validatorOptions`, with `forbidUnknownValues: false` added
  ([L93](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L93));
- skips primitives and built-in types (`toValidate`,
  [L137-L141](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L137-L141),
  [L277-L284](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L277-L284));
- turns the body into a DTO instance with `classTransformer.plainToInstance(metatype, value, transformOptions)`
  ([L148-L152](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L148-L152));
- calls `classValidator.validate(entity, validatorOptions)` and throws a 400 if there are errors
  ([L166-L178](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L166-L178),
  [L384-L389](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L384-L389)).

Nest adds no rule types of its own. So "can Nest do cross-field validation?" really asks "can class-validator?".

Side note: the docs at `5963b5e` also describe a `StandardSchemaValidationPipe` (Zod, Valibot, ArkType)
([L5-L18](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1#L5-L18)).
It is not in the installed version: `packages/common/pipes` at `v11.2.8` has only `validation.pipe.ts` and the
`Parse*Pipe`s ([dir](https://github.com/nestjs/nest/tree/v11.2.8/packages/common/pipes)). This note does not cover it.

## 2. `@ValidateIf(condition)`

**Signature**
([ValidateIf.ts L7-L24](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/common/ValidateIf.ts#L7-L24)):

```ts
export function ValidateIf(
  condition: (object: any, value: any) => boolean,
  validationOptions?: ValidationOptions,
): PropertyDecorator;
```

The condition gets the object being validated and the property's value. It is stored as a `CONDITIONAL_VALIDATION`
metadata on that property (L15-L21).

**It applies to every validator on the property.** The JSDoc says "Ignores the other validators on a property when the
provided condition function returns false" (L8). The README says the same: it "can be used to ignore the validators on a
property when the provided condition function returns false"
([README L411-L429](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#conditional-validation)). In the
executor, `performValidations` runs all conditions first and returns before any other validator (custom or nested) when
one is false
([ValidationExecutor.ts L187-L190](https://github.com/typestack/class-validator/blob/v0.15.1/src/validation/ValidationExecutor.ts#L187-L190)).
Several `@ValidateIf`s on one property are AND-ed
([L245-L249](https://github.com/typestack/class-validator/blob/v0.15.1/src/validation/ValidationExecutor.ts#L245-L249)).
`@IsOptional()` is the same mechanism with a fixed condition, `value !== null && value !== undefined`
([IsOptional.ts L12-L28](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/common/IsOptional.ts#L12-L28)).

**Can it say "absent when mode A, integer >= 1 when mode B" on one property?** Not by itself. `@ValidateIf` only chooses
between "run all of this property's validators" and "run none of them". Mode B needs `@IsInt` + `@Min(1)` to run. Mode A
needs a different check ("is absent") to run, and `@IsInt`/`@Min` not to. With one switch you get either "mode A:
anything goes" or "mode A: must be an integer too". Neither refuses a value in mode A.

**The per-validator `validateIf` option can.** class-validator 0.15.1 added "`validateIf` option to all validators"
([CHANGELOG L18](https://github.com/typestack/class-validator/blob/v0.15.1/CHANGELOG.md#L18), PR
[#1579](https://github.com/typestack/class-validator/pull/1579)). It is on `ValidationOptions` as
`validateIf?: (object: any, value: any) => boolean`
([ValidationOptions.ts L33-L36](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/ValidationOptions.ts#L33-L36)),
and the executor checks it before each single validator
([ValidationExecutor.ts L263-L266](https://github.com/typestack/class-validator/blob/v0.15.1/src/validation/ValidationExecutor.ts#L263-L266)).
The README calls it "more granular control than the `@ValidateIf` decorator which toggles all validators on the
property", and warns: "Take care not to create unnecessarily complex validation logic"
([README, "Validation option validateIf"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#validation-option-validateif)).
A sketch for this repo's rule:

```ts
const allMandatory = (o: { gradingMode?: GradingMode }) =>
  (o.gradingMode ?? DEFAULT_GRADING_MODE) === GradingMode.ALL_MANDATORY;
const notAllMandatory = (o: { gradingMode?: GradingMode }) => !allMandatory(o);

@IsIn([undefined, null], { validateIf: allMandatory, message: 'optionalPoints must be left out in ALL_MANDATORY' })
@IsInt({ validateIf: notAllMandatory })
@Min(GRADING_POINTS_MIN, { validateIf: notAllMandatory })
@Max(PG_INT4_MAX, { validateIf: notAllMandatory })
readonly optionalPoints?: number | null;
```

`@IsIn` compares with `===`
([IsIn.ts L9-L11](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/common/IsIn.ts#L9-L11)), so
`[undefined, null]` means "absent" exactly. Its default message would print the empty list, hence the custom `message`.
This works, but the condition repeats on four validators per property, eight in all, and a missing value in mode B
reports three messages instead of one.

## 3. Custom validators and `ValidationArguments.object`

There are two documented forms.

- **Constraint class.** `@ValidatorConstraint({ name?, async? })` on a class that implements `validate(value, args)` and
  an optional `defaultMessage(args)`, used through `@Validate(Constraint, constraints?, options?)`
  ([README, "Custom validation classes"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#custom-validation-classes);
  [Validate.ts L11, L30-L54](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/common/Validate.ts#L11-L54)).
- **Decorator function.**
  `registerDecorator({ target, propertyName, name?, async?, options?, constraints?, validator })`, where `validator` is
  a constraint class or a plain `{ validate, defaultMessage }` object
  ([register-decorator.ts L11-L87](https://github.com/typestack/class-validator/blob/v0.15.1/src/register-decorator.ts#L11-L87);
  [README, "Custom validation decorators"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#custom-validation-decorators)).
  Built-in decorators use this too, through `ValidateBy`
  ([ValidateBy.ts L23-L34](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/common/ValidateBy.ts#L23-L34)).

Both get `ValidationArguments`: `value`, `constraints`, `targetName`, `object` ("Object that is being validated") and
`property`
([ValidationArguments.ts L5-L30](https://github.com/typestack/class-validator/blob/v0.15.1/src/validation/ValidationArguments.ts#L5-L30)).
The executor sets `object` to the whole instance
([ValidationExecutor.ts L251-L261](https://github.com/typestack/class-validator/blob/v0.15.1/src/validation/ValidationExecutor.ts#L251-L261)),
so a validator can read any sibling property.

**Documented cross-field example.** The README's `@IsLongerThan(property)` passes the other property's name as a
constraint and reads it with `(args.object as any)[relatedPropertyName]`, then compares lengths
([README, "Custom validation decorators"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#custom-validation-decorators)).
The same decorator is in the test suite
([custom-decorators.spec.ts](https://github.com/typestack/class-validator/blob/v0.15.1/test/functional/custom-decorators.spec.ts)).
That is the "match / compare with another property" pattern. There is no built-in `@Match` or `@IsEqualTo(otherField)`.

## 4. Class-level validators

There are none. Every decorator class-validator exports for rules is a `PropertyDecorator`, and its `src` has no
`ClassDecorator` at all (checked in the `v0.15.1` source tree). `@ValidatorConstraint` is a class decorator, but it only
marks a constraint class; it does not validate the class it sits on
([Validate.ts L11-L24](https://github.com/typestack/class-validator/blob/v0.15.1/src/decorator/common/Validate.ts#L11-L24)).
The executor walks the object property by property
([ValidationExecutor.ts L95-L116](https://github.com/typestack/class-validator/blob/v0.15.1/src/validation/ValidationExecutor.ts#L95-L116)).
A whole-object rule therefore has to be a custom validator attached to some property. Its error is reported under that
property's name.

## 5. Do validators see default values? What does the handler get?

**Validation runs on an instance.** The pipe always calls `plainToInstance`, even with `transform: false`
([validation.pipe.ts L148-L152](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L148-L152)).
class-transformer then calls `new (targetType as any)()` and copies over only the keys present in the body
([TransformOperationExecutor.ts L150-L163](https://github.com/typestack/class-transformer/blob/v0.5.1/src/TransformOperationExecutor.ts#L150-L163),
keys from `Object.keys(object)` at
[L429-L441](https://github.com/typestack/class-transformer/blob/v0.5.1/src/TransformOperationExecutor.ts#L429-L441)). So
a field initializer such as `gradingMode = GradingMode.ALL_MANDATORY` runs in the constructor, and the validator sees it
whenever the body leaves the key out. (`exposeDefaultValues`, default `false`, only matters for keys that are present
but `undefined`, which JSON cannot send:
[L329-L331](https://github.com/typestack/class-transformer/blob/v0.5.1/src/TransformOperationExecutor.ts#L329-L331).)

**The handler does not get the original body here.** After validation, with `transform: false`
([L207-L221](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L207-L221)):

```ts
const shouldTransformToPlain = Object.keys(this.validatorOptions).length > 1;
return shouldTransformToPlain ? classTransformer.classToPlain(entity, this.transformOptions) : value;
```

`validatorOptions` always holds `forbidUnknownValues` (L93). This repo adds `whitelist` and `forbidNonWhitelisted`, so
there are three keys and the handler gets `classToPlain(entity)`: a plain object (not a DTO instance) rebuilt from the
validated instance. Initializer defaults reach the handler too. Only a pipe built with no class-validator options
returns the original `value`.

One more detail. `apps/api` compiles with `"target": "ES2023"`, where TypeScript's `useDefineForClassFields` defaults to
`true` ([TS docs](https://www.typescriptlang.org/tsconfig/#useDefineForClassFields)). Declared fields without an
initializer then exist on the instance as `undefined`. `classToPlain` keeps them, because `exposeUnsetFields` defaults
to `true`
([default-options.constant.ts](https://github.com/typestack/class-transformer/blob/v0.5.1/src/constants/default-options.constant.ts);
[TransformOperationExecutor.ts L344-L350](https://github.com/typestack/class-transformer/blob/v0.5.1/src/TransformOperationExecutor.ts#L344-L350)).
So a left-out `optionalPoints` arrives in the handler as a key with value `undefined`, not as a missing key.

## 6. Async validators and groups

- **Async.** A custom validator may return `Promise<boolean>`. Mark it `async: true` on `@ValidatorConstraint` or in
  `registerDecorator`
  ([README, IsUserAlreadyExist example](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#custom-validation-decorators)).
  The pipe uses async `validate()` and awaits it
  ([validation.pipe.ts L166](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L166)),
  so async rules do run. (`validateSync` would skip them:
  [README, "Synchronous validation"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#synchronous-validation).)
  An async rule still only gets `ValidationArguments`, so it knows the body and nothing else.
- **Groups.** Groups pick which decorators run for one `validate()` call, from `validatorOptions.groups`
  ([README, "Validation groups"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#validation-groups);
  Nest docs table
  [L101-L114](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/application/validation.md?plain=1#L101-L114)).
  In Nest those options are fixed when the pipe is built (L93). Groups cannot switch on a value inside the body, so they
  are not a cross-field tool. They suit "create vs. update" rule sets, which this repo already handles with separate
  DTOs.

## 7. Limits

- The Nest validation page says nothing about checking a request against stored data. It covers shape checks, stripping
  and transformation only.
- class-validator does show a database lookup in a validator (`IsUserAlreadyExist`, which calls a repository), and a
  service container for injecting dependencies into constraint classes (`useContainer`,
  [README, "Using service container"](https://github.com/typestack/class-validator/blob/v0.15.1/README.md#using-service-container)).
  The Nest page does not document wiring that up.
- What a validator can know is fixed by `ValidationArguments`: the value, the constraints, the class name, the object
  and the property name. Route params, the session and the request are not in it. The pipe passes nothing else to
  `validate()`
  ([L384-L389](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/pipes/validation.pipe.ts#L384-L389)).
- An error from a cross-field rule is reported under one property, because there are no class-level validators (§4).

## Fit to this repo

- **Best mechanism: a custom `registerDecorator` validator, as `@FitsGradingMode()` already is.** It reads `gradingMode`
  from `args.object`, applies the column default when it is missing, and states the whole rule in one place with one
  message. This is the README's `@IsLongerThan` pattern.
- **`@ValidateIf` alone cannot replace it.** It can only turn `@IsInt`/`@Min`/`@Max` off in ALL_MANDATORY, which would
  let a value through there. Refusing a value needs a different validator to run in that mode.
- **The per-validator `validateIf` option (0.15.1) could replace it** (sketch in §2). It costs the condition on four
  validators per field, a custom message for the "absent" check, and up to three messages for one missing field. Not
  worth it for this rule.
- **Defaults:** if `CreateClassroomDto` ever gives `gradingMode` an initializer, the validator will see it (§5), and the
  `?? DEFAULT_GRADING_MODE` inside the decorator becomes redundant. The handler will also see it, because this pipe
  returns `classToPlain(instance)`.
- **The PATCH check cannot live in a DTO.** The rule must hold for the classroom _after_ the body is merged with the
  stored row. A validator sees only the body: not the route `:id`, not the session, not the row (§7). Faking it would
  mean an async, container-injected constraint that also needs the id from somewhere, and the service would read the row
  a second time anyway, with a window for a concurrent change between the two reads. Instead, let the PATCH DTO check
  each field's own shape (type, range, `null` allowed only where the column allows it). Then, in the service, load the
  row, merge, run the same grading-mode rule as a plain function, and write in the same transaction.
