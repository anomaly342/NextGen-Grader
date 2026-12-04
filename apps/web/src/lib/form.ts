import type { AnyFormApi, DeepKeys } from '@tanstack/react-form';

/**
 * Shows a server's submit error under the named field (pass `''` to clear it).
 * Field components clear the error when the User types again.
 */
export function setSubmitError<TForm extends AnyFormApi>(
  form: TForm,
  name: DeepKeys<TForm['state']['values']>,
  message: string,
): void {
  form.setFieldMeta(name, (meta) => ({
    ...meta,
    errorMap: { ...meta.errorMap, onSubmit: message },
  }));
}
