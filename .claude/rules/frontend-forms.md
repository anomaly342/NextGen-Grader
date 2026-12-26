---
paths:
  - 'apps/*/src/components/common/form/**'
  - 'apps/*/src/**/*-form.{ts,tsx}'
  - 'apps/web/src/components/{setup,reset-password}/**'
  - 'apps/web/src/contexts/form-context.ts'
  - 'apps/web/src/lib/form.ts'
---

# Forms

Reference implementation: `apps/web/src/components/common/form/` and `apps/web/src/components/setup/setup-card.tsx`.
Read those files for field props and markup; use TanStack Form's own state for everything below rather than hand-rolled
validity or touched flags.

- Every form uses TanStack Form (`@tanstack/react-form`) through a form hook made with TanStack's `createFormHook` and
  the shared contexts in `src/contexts/form-context.ts`. Credential forms use `useCredentialForm` and
  `withCredentialFieldGroup` from `components/common/form/credential-form.ts`; another kind of form (create classroom)
  gets its own hook with its own field components, not more fields on the Credential one. Pass a `formId` (`'setup'`,
  `'change-password'`); every input id is `<formId>-<field name>`, so two forms on one page never share an id.
- Every Credential input goes through `CredentialField` (`components/common/form/credential-field.tsx`), which owns
  field-error visibility, `aria-invalid`/`aria-describedby`, submit-error clearing/focus, and optional
  `reserveMessageSpace` (prevents layout shift when live status/error messages toggle). Never copy error-display logic
  into individual forms. Reuse the field groups in `components/common/form/`:
  - `UsernameField` (`username-field.tsx`) for username input + live availability check (`useCheckUsername`);
  - `NewPasswordFields` (`new-password-fields.tsx`) for a new password and its confirmation.
- Validation is one form-level `validators.onChange` returning `{ fields: { <name>: text | undefined } }`, so every
  change checks every field (a field-level validator only runs when its own field changes, leaving untouched fields
  "valid"). For Credentials it calls `@repo/lib/auth/credential-rules` (`getUsernameError`, `getPasswordError`,
  `getConfirmPasswordError`), which return the finished message or `undefined`. Field-level async validation is used
  only for the live username check.
- Submit button: `<form.Subscribe selector={(s) => s.isValid && !s.isPristine}>` → `disabled={!canSubmit || isBusy}`.
  When a form includes `UsernameField`, also include `&& !s.isFieldsValidating` in the selector **and** disable while
  `isFetching` from `useCheckUsername()` is true (`@tanstack/form-core@1.33.5` `isFieldsValidating` can flip `false`
  early during debounced re-edits, so `isFetching` keeps submit disabled while a check is in flight). Note that
  `setSubmitError` sets `errorMap.onSubmit`, which turns `s.isValid` to `false`; a form that stays submittable for
  immediate retry after a server error must check its own ready condition in the selector (and clear stale `onSubmit`
  before `form.handleSubmit()`) instead of gating on `s.isValid`.
- Read form state with `useSelector`, not the deprecated `useStore`.
- Submit through a TanStack Query mutation. On `ApiError`, a code tied to one field (`USERNAME_TAKEN`) is one call:
  `setSubmitError(form, 'username', getErrorMessage(error.code))` (from `src/lib/form.ts`). Anything else shows above
  the form via `getErrorMessage(code)`.
