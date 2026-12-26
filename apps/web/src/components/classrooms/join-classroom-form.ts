import { createFormHook } from '@tanstack/react-form';
import { fieldContext, formContext } from '@/contexts/form-context';
import { JoinCodeField } from './join-code-field';

/**
 * The form hook for joining a Classroom: `useJoinClassroomForm` takes
 * `useForm`'s options (pass a `formId`, the prefix of every input id) and its
 * `form.AppField` children render `field.JoinCodeField`.
 */
export const { useAppForm: useJoinClassroomForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { JoinCodeField },
  formComponents: {},
});
