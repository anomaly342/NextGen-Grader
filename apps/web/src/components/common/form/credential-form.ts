import { createFormHook } from '@tanstack/react-form';
import { fieldContext, formContext } from '@/contexts/form-context';
import { CredentialField } from './credential-field';

/**
 * The form hook for Credential forms (Credential setup, change username,
 * change password, Password reset): `useCredentialForm` takes `useForm`'s
 * options (pass a `formId`, the prefix of every input id) and its
 * `form.AppField` children render `field.CredentialField`. Other forms get their own hook.
 */
export const {
  useAppForm: useCredentialForm,
  withFieldGroup: withCredentialFieldGroup,
} = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { CredentialField },
  formComponents: {},
});
