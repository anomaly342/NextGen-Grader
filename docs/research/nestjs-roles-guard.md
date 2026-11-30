# NestJS v11: `@Roles` decorator + app-wide `RolesGuard`

Research note, 2026-11-25. Installed version: `@nestjs/core@11.2.8` (`bun.lock`), so source links pin tag
[`v11.2.8`](https://github.com/nestjs/nest/tree/v11.2.8). Docs are cited from docs.nestjs.com and, where a line number
helps, from the docs source repo at commit
[`5963b5e`](https://github.com/nestjs/docs.nestjs.com/tree/5963b5ed411cd5c9a3f29e4136761b1220be336d).

## Summary / recommendation

- Define `Roles` with `Reflector.createDecorator<…[]>()`. It's the form the v11 docs lead with, it needs no key
  constant, and `reflector.get(Roles, …)` comes back typed.
- Read it with `reflector.getAllAndOverride(Roles, [context.getHandler(), context.getClass()])`: a handler's `@Roles`
  replaces the class's, and you get `undefined` when neither has one. That is the pattern `CredentialSetupGuard` already
  uses.
- No `@Roles` means allow. You don't need a `@Public`/skip marker: the auth controller stays outside role checks simply
  because nothing on it carries `@Roles`.
- Register `RolesGuard` as a second `APP_GUARD` in `AppModule`, **after** `CredentialSetupGuard`. Global guards run in
  registration order, before any `@UseGuards`.
- On a `@Roles` route with no `req.session`, throw **401 `NOT_SIGNED_IN`** (the same body `SessionGuard` sends). Do not
  return `true` and leave it to `SessionGuard`. With a session but the wrong role, throw
  `ForbiddenException({ code: 'FORBIDDEN', message })`. Never return `false`, because Nest's default 403 body has no
  `code`.
- Keep `SessionGuard` per route. `@Roles` then implies "signed in", so a `@Roles` route needs no
  `@UseGuards(SessionGuard)`.
- Gap: `@repo/prisma` exports no runtime `Role` value (types only), so `Role.STUDENT` does not compile today. See
  [Fit to this repo](#fit-to-this-repo).

## 1. `Reflector.createDecorator` vs `SetMetadata` + a custom decorator

**`createDecorator`**
([reflector.service.ts L51-72](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/services/reflector.service.ts#L51-L72)):

```ts
static createDecorator<TParam>(options?: CreateDecoratorOptions<TParam>): ReflectableDecorator<TParam>;
static createDecorator<TParam, TTransformed>(options: { key?: string; transform: (v: TParam) => TTransformed }): ReflectableDecorator<TParam, TTransformed>;
type ReflectableDecorator<TParam, TTransformed = TParam> = ((opts?: TParam) => CustomDecorator) & { KEY: string };
```

- The key defaults to `uid(21)`; you can pass `options.key` instead (L10-13, L60). The decorator exposes it as `.KEY`
  (L70).
- Internally it calls `SetMetadata(metadataKey, value ?? {})` (L67). So `@Roles()` with no argument stores `{}`, not
  `undefined`. `opts` is optional in the type (L31-33), which means `@Roles()` type-checks too.
- You read it back by passing the decorator itself, which gives a typed result:
  `get<T extends ReflectableDecorator<any>>(decorator: T, target): T extends ReflectableDecorator<any, infer R> ? R : unknown`
  ([L84-87](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/services/reflector.service.ts#L84-L87)). `get`
  resolves `decorator.KEY ?? key` and calls `Reflect.getMetadata` (L116-120).
- It was added in **v10.2.0** by PR [#12237](https://github.com/nestjs/nest/pull/12237), "feat(core): add strongly-typed
  decorators factory (reflector)". I confirmed this from the
  [v10.2.0 release notes](https://github.com/nestjs/nest/releases/tag/v10.2.0): `createDecorator` is absent from
  `reflector.service.ts` at `v10.1.3` and present at `v10.2.0`.

**`SetMetadata`**
([set-metadata.decorator.ts L1-36](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/decorators/core/set-metadata.decorator.ts)):
`SetMetadata<K = string, V = any>(metadataKey: K, metadataValue: V): CustomDecorator<K>`, where
`CustomDecorator = MethodDecorator & ClassDecorator & { KEY }`. On a method it stores the metadata on `descriptor.value`
(the handler function), and on a class it stores it on the class (L28, L31). You read it back by key, untyped unless you
add a generic: `reflector.get<string[]>('roles', handler)`.

**What the docs recommend.** [Guards](https://docs.nestjs.com/guards#setting-roles-per-handler) shows
`Reflector.createDecorator<string[]>()` first. It then says "Alternatively, … you can use the built-in `@SetMetadata()`
decorator"
([guards.md L148, L181](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/guards.md?plain=1#L148)).
[Execution context, low-level approach](https://docs.nestjs.com/fundamentals/execution-context#low-level-approach) says
"it's not good practice to use `@SetMetadata()` directly in your routes" and suggests wrapping it, e.g.
`(...roles) => SetMetadata('roles', roles)`. It says the wrapper gives "more control over the metadata key and value"
and allows decorators with more than one argument. Verdict: for a single typed array argument, use `createDecorator`.

## 2. Reading metadata: `get`, `getAllAndOverride`, `getAllAndMerge`

All three are in
[reflector.service.ts](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/services/reflector.service.ts):

| Method                            | Behaviour (source)                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `get(dec, target)`                | `Reflect.getMetadata` on one target. Returns `undefined` when there is no metadata (L112-121).                                                                                                                                                                                                                                                                     |
| `getAllAndOverride(dec, targets)` | Returns the **first value that is not `undefined`**, in the order the targets are listed. Returns `undefined` when none has one (L256-267). With `[getHandler(), getClass()]`, the handler wins.                                                                                                                                                                   |
| `getAllAndMerge(dec, targets)`    | Maps `get` over the targets and drops `undefined` (L198-201). If nothing is left, it returns **`[]`, not `undefined`** (L203-205). With exactly one value, an object (arrays included) comes back as it is and a scalar is wrapped (`[v]`, L206-211). With several, arrays are `concat`ed, objects are spread-merged, and mixed values become `[a, b]` (L213-224). |

The docs say the same thing. `@Roles(['user'])` on a class and `@Roles(['admin'])` on a handler give `['admin']` with
`getAllAndOverride` and `['admin', 'user']` with `getAllAndMerge`
([execution context: reflection and metadata](https://docs.nestjs.com/fundamentals/execution-context#reflection-and-metadata)).

**Recommendation: use `getAllAndOverride(Roles, [context.getHandler(), context.getClass()])`.** With it, a class-level
`@Roles` covers every handler, a handler can narrow or widen that list, and `undefined` cleanly means "not
role-enforced". `getAllAndMerge` makes a handler's list a union with the class's, so a handler can only add roles, never
restrict them. Its `[]`-when-absent result also blurs "no decorator" with "empty list".

## 3. Global guard ordering

- **Lifecycle:** middleware (global, then module-bound) runs before guards. Guards run global, then controller, then
  route, and "guards run in the order in which they are bound"
  ([request lifecycle](https://docs.nestjs.com/faq/request-lifecycle)). [Guards](https://docs.nestjs.com/guards) also
  says "Guards are executed **after** all middleware, but **before** any interceptor or pipe." `SessionMiddleware`
  (bound with `forRoutes('{*path}')`) has therefore always filled in `req.session` before any guard runs.
- **Source:** `ContextCreator.createContext` builds `[...global, ...class @UseGuards, ...method @UseGuards]`
  ([context-creator.ts L17-42](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/helpers/context-creator.ts#L17-L42)).
  `GuardsConsumer.tryActivate` runs them one after another and stops at the first falsy result
  ([guards-consumer.ts L21-34](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/guards/guards-consumer.ts#L21-L34)).
  So every global guard runs before a route's `@UseGuards(SessionGuard)`.
- **Several `APP_GUARD`s: the order is documented.** "You can register the `APP_GUARD` token multiple times (in the same
  or different modules); every registered guard runs for each request, in registration order"
  ([guards.md L142](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/guards.md?plain=1#L142)).
  The authorization chapter adds "Nest runs global guards in the order it scans modules", and says `useGlobalGuards()`
  guards and request-scoped `APP_GUARD`s run after singleton `APP_GUARD`s
  ([authorization.md L343-345, L1362](https://github.com/nestjs/docs.nestjs.com/blob/5963b5ed411cd5c9a3f29e4136761b1220be336d/content/security/authorization.md?plain=1#L343-L345)).
- **What the source does:**
  - The scanner inserts a module _before_ it recurses into that module's imports
    ([scanner.ts L116-117, L154-186](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/scanner.ts#L109-L187)).
    The resulting order is root first, then imports depth-first in `imports` order.
  - `scanModulesForDependencies` walks the modules in that order (L224-232). Each `APP_GUARD` provider is pushed in
    `providers` array order (L475-506).
  - Each one is appended with `addGlobalGuard` (`push`)
    ([application-config.ts L96-98](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/application-config.ts#L96-L98)).
  - Request-scoped global guards are concatenated after the static ones
    ([guards-context-creator.ts L105-122](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/guards/guards-context-creator.ts#L98-L123)).

  Docs and source agree. Practical rule: put both `APP_GUARD`s in `AppModule.providers` and their array order is their
  run order.

## 4. Skipping a whole controller vs "no `@Roles` = allow"

- The skip-marker pattern sets a boolean with `SetMetadata(IS_PUBLIC_KEY, true)`, and the guard returns early when
  `getAllAndOverride(IS_PUBLIC_KEY, [handler, class])` is truthy. That works on a handler or a whole class. It is the
  older docs' "Enable authentication globally" recipe
  ([authentication.md @ 51e8343, L466-520](https://github.com/nestjs/docs.nestjs.com/blob/51e8343d6192883f32e3013d0d597a268cf173e3/content/security/authentication.md?plain=1#L466-L520)).
  The current docs replaced that chapter with first-party `@nestjs/authentication`/`@nestjs/authorization` packages
  whose global guard **denies by default** ([authorization](https://docs.nestjs.com/security/authorization)).
- A skip marker only earns its place when the guard is deny-by-default. This design is opt-in, and the docs'
  `RolesGuard` does the same: `if (!roles) return true;`
  ([guards](https://docs.nestjs.com/guards#putting-it-all-together)). "No `@Roles` metadata = allow" is the simplest
  choice and keeps `AuthController` out of role checks without touching it. The trade-off: forgetting `@Roles` on a new
  route leaves it open to any signed-in user (or anyone, if it also lacks `SessionGuard`). Review catches that, not the
  framework.

## 5. `return false` vs `throw`

- When a guard returns `false`, `RouterExecutionContext.createGuardsFn` throws
  `new ForbiddenException(FORBIDDEN_MESSAGE)`, where `FORBIDDEN_MESSAGE = 'Forbidden resource'`
  ([router-execution-context.ts L424-443](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/router/router-execution-context.ts#L424-L443),
  [guards/constants.ts](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/guards/constants.ts)). The result is
  **403** with `{"statusCode":403,"message":"Forbidden resource","error":"Forbidden"}`
  ([guards](https://docs.nestjs.com/guards#putting-it-all-together)).
- "To return a different error response, throw your own exception instead". Anything a guard throws goes through the
  exception filters ([guards](https://docs.nestjs.com/guards#putting-it-all-together)).
- If you pass an object to an `HttpException`, `createBody` returns that object unchanged
  ([http.exception.ts L128-150](https://github.com/nestjs/nest/blob/v11.2.8/packages/common/exceptions/http.exception.ts#L128-L150)).
  `BaseExceptionFilter` then sends an object response as-is, without adding `statusCode`
  ([base-exception-filter.ts L35-45](https://github.com/nestjs/nest/blob/v11.2.8/packages/core/exceptions/base-exception-filter.ts#L35-L45)).
  So `new ForbiddenException({ code: 'FORBIDDEN', message })` produces exactly `{ code, message }` with status 403. The
  API has no custom filter (`configure-app.util.ts` adds only a `ValidationPipe`).

## Fit to this repo

**What exists today**

- `AppModule` registers `CredentialSetupGuard` as an `APP_GUARD` and binds `SessionMiddleware` to `{*path}`
  (`apps/api/src/app.module.ts`).
- The middleware sets `req.session` (`SessionPayload`, which carries `role`) only for a _current User_ session
  (`findCurrentUserSession`). Examinee sessions never appear there.
- Session `role` is the copy made when the session opened (GLOSSARY: Session). A role change takes effect only on the
  next sign-in.
- `SessionGuard` throws `UnauthorizedException({ code: NOT_SIGNED_IN, message: 'Sign in first' })`.
- `CredentialSetupGuard` reads `SKIP_CREDENTIAL_SETUP_KEY` with `getAllAndOverride` and lets no-session requests pass.
- Error bodies are `{ code, message }`. The codes live in `AUTH_ERROR_CODE` (`packages/lib/src/auth/error-codes.ts`),
  and Swagger documents them with `errorSchema(code)`.
- `Role` is `enum Role { STUDENT TEACHER }` in `contract.prisma`. But `@repo/prisma` exports only types
  (`ModelRow<'User'>['role']` = `'STUDENT' | 'TEACHER'`), so there is **no runtime `Role.STUDENT`**. Code today uses
  string literals (`packages/lib/src/auth/auth-redirect.ts`).

**Where the guard gets the user, and what to do with no session**

On every request the order is: `SessionMiddleware`, then `CredentialSetupGuard`, then `RolesGuard`, then any route
`@UseGuards(SessionGuard)`. `RolesGuard` reads `req.session` filled in by the middleware, exactly as
`CredentialSetupGuard` does. It cannot leave the no-session case to `SessionGuard`:

- Returning `true` would let anonymous requests reach a `@Roles` route that forgot `SessionGuard`.
- Returning `false` or `FORBIDDEN` would tell an anonymous caller "forbidden" instead of "sign in", and the web app keys
  on `NOT_SIGNED_IN`.

So when `@Roles` is present and there is no session, `RolesGuard` throws the same 401 `NOT_SIGNED_IN`. That makes
`@UseGuards(SessionGuard)` redundant on `@Roles` routes. Keep it only on routes that need a session but no role (the
auth controller).

**Should `SessionGuard` go global?** Not for this design. A global `SessionGuard` is deny-by-default and needs a
`@Public` marker on `GET /auth/google`, `GET /auth/google/callback` and `POST /auth/login`. That is a separate, larger
decision; if it is ever made, register it first, before `CredentialSetupGuard`.

**Registration order:** `CredentialSetupGuard` first, then `RolesGuard`. A student who hasn't finished Credential setup
then gets the actionable 403 `CREDENTIAL_SETUP_REQUIRED` rather than `FORBIDDEN`. `@SkipCredentialSetup()` plus `@Roles`
keeps working, because each guard reads only its own metadata.

**Decisions to make before implementing**

1. **Runtime role values.** To write `Role.STUDENT`, add a value export to `@repo/prisma` next to `ModelRow`, e.g.
   `export const Role = { STUDENT: 'STUDENT', TEACHER: 'TEACHER' } as const satisfies Record<ModelRow<'User'>['role'], ModelRow<'User'>['role']>;`.
   That matches the memory rule that model-derived shared types live in `@repo/prisma`. The alternative is string
   literals typed as `ModelRow<'User'>['role'][]` (`@Roles(['TEACHER'])`).
2. **Where `FORBIDDEN` lives.** Either add it to `AUTH_ERROR_CODE` (cheapest; `isAuthErrorCode` on the web then
   recognises it) or start a general error-code table.
3. **Empty or missing argument.** `@Roles()` stores `{}` and `@Roles([])` stores `[]`. The sketch treats any list with
   no match as forbidden, so both deny everyone.

**Sketch (not committed code)**

```ts
// apps/api/src/common/decorators/roles.decorator.ts
import { Reflector } from '@nestjs/core';
import type { ModelRow } from '@repo/prisma';

/** Roles allowed on this controller or handler; a handler's list replaces its controller's. */
export const Roles = Reflector.createDecorator<readonly ModelRow<'User'>['role'][]>();
```

```ts
// apps/api/src/common/guards/roles.guard.ts
/**
 * On routes marked `@Roles([...])`, lets through only a User session whose Role is listed.
 * No `@Roles`: not role-enforced. No session: 401 NOT_SIGNED_IN. Wrong Role: 403 FORBIDDEN.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  /** Throws 401 NOT_SIGNED_IN or 403 FORBIDDEN on a `@Roles` route; otherwise allows. */
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const roles = this.reflector.getAllAndOverride(Roles, [context.getHandler(), context.getClass()]);
    if (roles === undefined) return true;
    const { session } = context.switchToHttp().getRequest<SessionRequest>();
    if (!session) {
      throw new UnauthorizedException({ code: AUTH_ERROR_CODE.NOT_SIGNED_IN, message: 'Sign in first' });
    }
    if (Array.isArray(roles) && roles.includes(session.role)) return true;
    throw new ForbiddenException({ code: AUTH_ERROR_CODE.FORBIDDEN, message: 'Your Role cannot use this' });
  }
}
```

```ts
// apps/api/src/app.module.ts: array order is run order (section 3)
providers: [
  AppService,
  { provide: APP_GUARD, useClass: CredentialSetupGuard },
  { provide: APP_GUARD, useClass: RolesGuard },
],
```

Usage: `@Roles([Role.TEACHER])` on a controller class, `@Roles([Role.STUDENT, Role.TEACHER])` on a handler to widen it.
Document the result with `@ApiResponse({ status: 401, schema: errorSchema(NOT_SIGNED_IN) })` and
`@ApiResponse({ status: 403, schema: errorSchema(FORBIDDEN) })`, as `AuthController` does.
