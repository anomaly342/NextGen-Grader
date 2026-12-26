'use client';

import { getErrorMessage } from '@repo/lib/auth/error-messages';
import { JOIN_CODE_LENGTH } from '@repo/lib/classroom/join-code';
import { Alert, AlertDescription } from '@repo/ui/alert';
import { Button } from '@repo/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { Spinner } from '@repo/ui/spinner';
import { CircleAlertIcon, XIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useJoinClassroom } from '@/hooks/use-join-classroom';
import { isJoinFieldErrorCode } from '@/lib/classrooms';
import { setSubmitError } from '@/lib/form';
import { useJoinClassroomForm } from './join-classroom-form';

/**
 * Modal dialog for joining a Classroom with a five-character Join code. Opens
 * as a bottom sheet on narrow viewports (above the phone keyboard) and as a
 * centered top-offset dialog on wider screens.
 */
export function JoinClassroomDialog({
  open,
  onOpenChange,
}: {
  /** Whether the dialog is open. */
  open: boolean;
  /** Called when the dialog opens or closes (Escape, Cancel, Close, backdrop). */
  onOpenChange: (open: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { joinClassroom, isBusy, isSuccess, isError, error, reset } =
    useJoinClassroom();

  const form = useJoinClassroomForm({
    formId: 'join-classroom',
    defaultValues: { joinCode: '' },
    onSubmit: ({ value }) =>
      joinClassroom(value.joinCode, {
        onError: (mutationError) => {
          if (!isJoinFieldErrorCode(mutationError.code)) return;
          setSubmitError(form, 'joinCode', getErrorMessage(mutationError.code));
        },
      }),
  });

  // Return focus to the Join code input after any failure (field or general) so
  // the Student can edit or press Enter to retry once the input re-enables.
  useEffect(() => {
    if (isError && !isBusy) inputRef.current?.focus();
  }, [isError, isBusy]);

  // Next.js keeps the page mounted in <Activity mode="hidden"> when navigating
  // to the Section page. Closing and resetting in this cleanup ensures pressing
  // Back returns to My Classrooms without a stuck Joining dialog.
  useEffect(() => {
    if (!isSuccess) return;
    return () => {
      form.reset();
      reset();
      onOpenChange(false);
    };
  }, [isSuccess, form, reset, onOpenChange]);

  const hasFormError = isError && !isJoinFieldErrorCode(error);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          form.reset();
          reset();
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={inputRef}
        overlayClassName="bg-foreground/50 supports-backdrop-filter:backdrop-blur-none"
        className="bg-card text-foreground fixed inset-x-0 top-auto bottom-0 left-auto flex max-h-dvh w-full max-w-full translate-x-0 translate-y-0 flex-col gap-5 overflow-y-auto rounded-t-2xl rounded-b-none px-4 pt-5 pb-4 shadow-[0_24px_64px_rgb(22_29_43/0.22)] ring-0 sm:inset-x-auto sm:top-30 sm:bottom-auto sm:left-1/2 sm:max-w-110 sm:-translate-x-1/2 sm:translate-y-0 sm:rounded-xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <DialogHeader className="gap-1.5 text-left">
            <DialogTitle className="text-xl leading-7 font-semibold">
              Join a Classroom
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-[15px] leading-5.5">
              Enter the five-character Join code your teacher gave you.
            </DialogDescription>
          </DialogHeader>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground -mt-2.5 -mr-2.5 size-11 shrink-0 rounded-lg"
              />
            }
          >
            <XIcon aria-hidden className="size-5" />
            <span className="sr-only">Close</span>
          </DialogClose>
        </div>

        <form
          className="flex flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              isBusy ||
              form.state.values.joinCode.length !== JOIN_CODE_LENGTH
            ) {
              return;
            }
            if (form.getFieldMeta('joinCode')?.errorMap.onSubmit) {
              setSubmitError(form, 'joinCode', '');
            }
            void form.handleSubmit();
          }}
        >
          {/* A polite live region always in the dialog, so a new general error is announced. */}
          <div aria-live="polite" className="not-empty:mb-5 empty:mt-3">
            {hasFormError && (
              <Alert
                role={undefined}
                variant="destructive"
                className="bg-destructive/10 items-center border-0 px-3.5 py-3 font-medium"
              >
                <CircleAlertIcon className="size-4.5" />
                <AlertDescription className="text-destructive text-sm leading-5 font-medium">
                  {getErrorMessage(error)}
                </AlertDescription>
              </Alert>
            )}
          </div>

          <form.AppField name="joinCode">
            {(field) => (
              <field.JoinCodeField inputRef={inputRef} disabled={isBusy} />
            )}
          </form.AppField>

          <div className="mt-1 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="border-input bg-card text-foreground h-11 px-4.5 text-[15px] font-medium"
                />
              }
            >
              Cancel
            </DialogClose>
            <form.Subscribe
              selector={(state) =>
                state.values.joinCode.length === JOIN_CODE_LENGTH
              }
            >
              {(canSubmit) => (
                <Button
                  type="submit"
                  disabled={!canSubmit || isBusy}
                  aria-busy={isBusy}
                  className="disabled:not-aria-busy:bg-muted disabled:not-aria-busy:text-muted-foreground h-11 min-w-24 gap-2 px-5 text-[15px] font-medium disabled:opacity-100"
                >
                  {isBusy && <Spinner aria-hidden />}
                  {isBusy ? 'Joining…' : 'Join'}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
