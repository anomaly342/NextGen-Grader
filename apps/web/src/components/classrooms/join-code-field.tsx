'use client';

import { JOIN_CODE_LENGTH } from '@repo/lib/classroom/join-code';
import { Field, FieldError, FieldLabel } from '@repo/ui/field';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@repo/ui/input-otp';
import { cn } from '@repo/ui/lib/utils';
import { CircleAlertIcon } from 'lucide-react';
import type { RefObject } from 'react';
import { useFieldContext } from '@/contexts/form-context';
import { toJoinCodeFieldValue } from '@/lib/classrooms';

const JOIN_CODE_SLOT_INDEXES: readonly number[] = Array.from(
  { length: JOIN_CODE_LENGTH },
  (_, index) => index,
);

/**
 * Five-character Join code input for the Join a Classroom form. Keeps the
 * value uppercase with whitespace removed (typed or pasted), shows API field
 * errors under the boxes, and clears them as soon as the Student edits the
 * code.
 */
export function JoinCodeField({
  inputRef,
  disabled,
}: {
  /** Ref to the underlying text input, for initial dialog focus and error focus. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** Disables the input while the join is in flight or navigating away. */
  disabled: boolean;
}) {
  const field = useFieldContext<string>();
  const submitError = field.state.meta.errorMap.onSubmit;
  const isShowingError = typeof submitError === 'string' && submitError !== '';
  const inputId = `${field.form.formId}-${field.name}`;

  return (
    <Field className="gap-2" data-invalid={isShowingError}>
      <FieldLabel htmlFor={inputId} className="sr-only">
        Join code
      </FieldLabel>
      <InputOTP
        id={inputId}
        name={field.name}
        ref={inputRef}
        maxLength={JOIN_CODE_LENGTH}
        value={field.state.value}
        disabled={disabled}
        inputMode="text"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        pushPasswordManagerStrategy="none"
        pasteTransformer={toJoinCodeFieldValue}
        aria-invalid={isShowingError}
        aria-describedby={isShowingError ? `${inputId}-error` : undefined}
        containerClassName="mx-auto w-full max-w-80 has-disabled:opacity-100"
        onBlur={field.handleBlur}
        onKeyDown={(event) => {
          // Stop Space before the input mutates so repeated spaces never desync the DOM value.
          if (event.key === ' ') event.preventDefault();
        }}
        onChange={(raw) => {
          field.handleChange(toJoinCodeFieldValue(raw));
          if (field.state.meta.errorMap.onSubmit) {
            field.setErrorMap({ onSubmit: undefined });
          }
        }}
      >
        <InputOTPGroup className="flex w-full gap-2">
          {JOIN_CODE_SLOT_INDEXES.map((index) => (
            <InputOTPSlot
              key={index}
              index={index}
              className={cn(
                'text-foreground [&_.animate-caret-blink]:bg-primary h-15 min-w-0 flex-1 rounded-[10px] border font-mono text-[26px] font-medium transition-colors first:rounded-[10px] last:rounded-[10px] data-[active=true]:ring-0 [&_.animate-caret-blink]:h-6 [&_.animate-caret-blink]:w-0.5',
                getSlotStateClass(
                  index < field.state.value.length,
                  isShowingError,
                  disabled,
                ),
              )}
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <div className="mx-auto min-h-5 w-full max-w-80">
        {isShowingError && (
          <FieldError
            id={`${inputId}-error`}
            role={undefined}
            className="flex items-start gap-2 text-sm leading-5 font-medium"
          >
            <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>{submitError}</span>
          </FieldError>
        )}
      </div>
    </Field>
  );
}

/** Border and background classes for one Join code slot based on error, busy and filled state. */
function getSlotStateClass(
  isFilled: boolean,
  isShowingError: boolean,
  isDisabled: boolean,
): string {
  if (isShowingError) {
    return 'bg-card border-2 first:border-l-2 border-destructive data-[active=true]:border-destructive';
  }
  if (isDisabled) {
    return 'bg-background border-[#9aa3b2]';
  }
  return cn(
    'bg-card data-[active=true]:border-2 data-[active=true]:first:border-l-2 data-[active=true]:border-primary',
    isFilled ? 'border-[#9aa3b2]' : 'border-input',
  );
}
