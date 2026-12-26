'use client';

import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { getErrorMessage } from '@repo/lib/auth/error-messages';
import { getLanguageLabel } from '@repo/lib/classroom/labels';
import {
  formatFileSize,
  isSourceFileName,
  MAX_SOURCE_FILE_BYTES,
  SOURCE_FILE_EXTENSION,
} from '@repo/lib/classroom/source-file';
import { SUBMIT_STATUS } from '@repo/lib/classroom/submit-status';
import { Language } from '@repo/prisma/enums';
import { Button } from '@repo/ui/button';
import { Spinner } from '@repo/ui/spinner';
import {
  CircleAlertIcon,
  FileCodeIcon,
  InfoIcon,
  LockIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { usePostSubmission } from '@/hooks/use-post-submission';
import type { Problem } from '@/lib/problems';

/**
 * Choose or drop one source file, then Submit; success opens the new
 * Submission. A file the API would refuse for its type or size is refused
 * here first. While uploads are closed the card says why and takes no file.
 */
export function SubmitCard({
  problem: { id, submitStatus, classroom },
}: {
  problem: Pick<Problem, 'id' | 'submitStatus' | 'classroom'>;
}) {
  const { language } = classroom;
  const extension = SOURCE_FILE_EXTENSION[language];
  const isClosed = submitStatus !== SUBMIT_STATUS.OPEN;
  const [file, setFile] = useState<File | null>(null);
  /** Why the last file chosen was not taken. */
  const [fileRefusal, setFileRefusal] = useState<string | null>(null);
  const [isDraggedOver, setIsDraggedOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { postSubmission, isBusy, isError, error, isFileUnreadable, reset } =
    usePostSubmission(id);
  const sendRefusal = isFileUnreadable
    ? 'This file has changed. Choose it again.'
    : getErrorMessage(error);
  const refusal = fileRefusal ?? (isError ? sendRefusal : null);

  // Next keeps a left page mounted but hidden: coming back starts over.
  useEffect(() => {
    return () => {
      setFile(null);
      setFileRefusal(null);
      reset();
    };
  }, [reset]);

  const chooseFile = (chosen: File | undefined): void => {
    if (!chosen || isClosed || isBusy) return;
    const chosenRefusal = getFileRefusal(chosen, language);
    setFile(chosenRefusal === null ? chosen : null);
    setFileRefusal(chosenRefusal);
    reset();
  };

  const removeFile = (): void => {
    setFile(null);
    reset();
    // The button pressed is gone; the file input takes its place.
    inputRef.current?.focus();
  };

  const dropFile = (event: DragEvent): void => {
    event.preventDefault();
    setIsDraggedOver(false);
    chooseFile(event.dataTransfer.files[0]);
  };

  return (
    <section
      id="submit"
      aria-labelledby="h-submit"
      className={`bg-card shadow-upload flex scroll-mt-21 flex-col gap-3.5 rounded-xl border px-4 py-5 md:p-6 ${isClosed ? '' : 'border-upload-border'}`}
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="h-submit" className="text-lg leading-6.5 font-medium">
          Submit your solution
        </h2>
        <p className="text-muted-foreground text-[13px] leading-4.5">
          {getLanguageLabel(language)},{' '}
          <span className="font-mono">{extension}</span> only, up to{' '}
          {formatFileSize(MAX_SOURCE_FILE_BYTES)}
        </p>
      </div>

      {language === Language.JAVA && (
        <p className="flex items-start gap-2 text-sm">
          <InfoIcon
            aria-hidden
            className="text-primary mt-0.5 size-4 shrink-0"
          />
          <span>
            Your class must be{' '}
            <code className="bg-toggle-track rounded-[5px] px-1.25 py-px font-mono text-[0.88em]">
              public class Main
            </code>
            .
          </span>
        </p>
      )}

      {isClosed && (
        <p
          role="status"
          className="bg-background flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm"
        >
          <LockIcon
            aria-hidden
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          {getErrorMessage(submitStatus)}
        </p>
      )}

      {/* One box for both looks, so the file input stays the same element and keeps the keyboard focus. */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDraggedOver(!isClosed && !isBusy);
        }}
        onDragLeave={() => setIsDraggedOver(false)}
        onDrop={dropFile}
        className={`flex rounded-[10px] ${getDropZoneClass({ hasFile: file !== null, isClosed, isDraggedOver })}`}
      >
        {file ? (
          <>
            <FileCodeIcon
              aria-hidden
              className="text-muted-foreground size-4.5 shrink-0"
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-mono text-[13px] leading-4.5 wrap-anywhere">
                {file.name}
              </span>
              <span className="text-muted-foreground text-xs">
                {formatFileSize(file.size)}
              </span>
            </span>
          </>
        ) : (
          <>
            <span className="bg-sidebar-accent text-primary flex size-11 items-center justify-center rounded-full">
              <UploadIcon aria-hidden className="size-5.5" />
            </span>
            <span className="text-muted-foreground text-sm">
              Drop your{' '}
              <span className="text-foreground font-mono">{extension}</span>{' '}
              file here, or
            </span>
          </>
        )}
        <label
          key="file"
          className={`has-focus-visible:ring-ring/50 relative inline-flex min-h-11 items-center rounded-lg font-medium has-focus-visible:ring-3 ${getFileLabelClass(file !== null, isClosed)}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={extension}
            disabled={isClosed || isBusy}
            aria-describedby="upload-message"
            onChange={(event) => {
              chooseFile(event.target.files?.[0]);
              // Choosing the same file again, after editing it, must count as a change.
              event.target.value = '';
            }}
            className="absolute inset-0 size-full cursor-[inherit] opacity-0"
          />
          {file ? 'Replace' : 'Choose'}
          <span className={file ? 'sr-only' : ''}>&nbsp;file</span>
        </label>
        {file && (
          <button
            type="button"
            onClick={removeFile}
            disabled={isBusy}
            aria-label={`Remove ${file.name}`}
            className="text-muted-foreground focus-visible:ring-ring/50 flex size-11 shrink-0 items-center justify-center rounded-lg focus-visible:ring-3 focus-visible:outline-none"
          >
            <XIcon aria-hidden className="size-4.5" />
          </button>
        )}
      </div>

      <div id="upload-message" role="alert" className="-mt-1 empty:hidden">
        {refusal !== null && (
          <p className="text-destructive flex items-start gap-2 text-sm font-medium">
            <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {refusal}
          </p>
        )}
      </div>

      <Button
        onClick={() => file && postSubmission(file)}
        disabled={file === null || isClosed || isBusy}
        // Sending must not drop the keyboard focus: a refusal comes back to this button.
        focusableWhenDisabled={isBusy}
        aria-busy={isBusy}
        className={`h-11 w-full gap-2 text-[15px] disabled:opacity-100 ${isBusy ? '' : 'disabled:bg-secondary disabled:text-muted-foreground'}`}
      >
        {isBusy && <Spinner aria-hidden />}
        {isBusy ? 'Submitting…' : 'Submit'}
      </Button>
    </section>
  );
}

/** Why the page does not take `file`, as the API would answer; null when it does. */
function getFileRefusal(file: File, language: Language): string | null {
  if (!isSourceFileName(file.name, language)) {
    return `Only ${SOURCE_FILE_EXTENSION[language]} files are accepted.`;
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    return getErrorMessage(API_ERROR_CODE.FILE_TOO_LARGE);
  }
  return null;
}

/** The box around the file input: a row once there is a file, else a dashed zone, faded while uploads are closed. */
function getDropZoneClass({
  hasFile,
  isClosed,
  isDraggedOver,
}: {
  hasFile: boolean;
  isClosed: boolean;
  isDraggedOver: boolean;
}): string {
  if (hasFile) {
    return `min-h-14 items-center gap-2.5 py-1.5 pr-1.5 pl-3 ${isDraggedOver ? 'bg-sidebar-accent' : 'bg-background'}`;
  }
  const zone =
    'flex-col items-center gap-2 border border-dashed px-4 py-7 text-center';
  if (isClosed) return `${zone} border-input bg-background opacity-60`;
  if (isDraggedOver) return `${zone} border-primary bg-sidebar-accent`;
  return `${zone} border-upload-dash bg-upload-zone`;
}

/** The file input's label: "Choose file" as an outlined button, "Replace" as a plain one. */
function getFileLabelClass(hasFile: boolean, isClosed: boolean): string {
  if (hasFile) return 'text-primary cursor-pointer px-2.5 text-sm';
  const button = 'bg-card border-input justify-center border px-4 text-[15px]';
  return isClosed
    ? `${button} text-muted-foreground cursor-not-allowed`
    : `${button} text-primary cursor-pointer`;
}
