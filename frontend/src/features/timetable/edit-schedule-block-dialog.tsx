import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, Pencil, Save, Trash2, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { ScheduleBlock } from "./api";
import { captureFocusBeforeDialog, restoreFocusAfterDialog } from "./dialog-focus";
import { useUpdateScheduleBlock } from "./hooks";
import { ScheduleBlockFormFields } from "./schedule-block-form-fields";
import {
  buildScheduleBlockUpdatePayload,
  scheduleBlockSubmitErrorMessage,
  scheduleBlockToFormValues,
  validateScheduleBlockForm,
  type ScheduleBlockFormErrors,
  type ScheduleBlockFormValues,
} from "./schedule-block-form";

interface EditScheduleBlockDialogProps {
  block: ScheduleBlock | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (block: ScheduleBlock) => void;
  onDeleteRequest?: (block: ScheduleBlock) => void;
}

const ID_PREFIX = "edit-schedule-block";

/**
 * Controlled edit dialog. The inner form is keyed by block id and mounted only
 * while open, so values never leak between different selected blocks.
 */
export function EditScheduleBlockDialog({
  block,
  open,
  onOpenChange,
  onUpdated,
  onDeleteRequest,
}: EditScheduleBlockDialogProps) {
  if (!open || !block) {
    return null;
  }

  return (
    <EditScheduleBlockDialogContent
      key={block.id}
      block={block}
      onOpenChange={onOpenChange}
      onUpdated={onUpdated}
      onDeleteRequest={onDeleteRequest}
    />
  );
}

function EditScheduleBlockDialogContent({
  block,
  onOpenChange,
  onUpdated,
  onDeleteRequest,
}: {
  block: ScheduleBlock;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (block: ScheduleBlock) => void;
  onDeleteRequest?: (block: ScheduleBlock) => void;
}) {
  const [form, setForm] = useState<ScheduleBlockFormValues>(() =>
    scheduleBlockToFormValues(block),
  );
  const [errors, setErrors] = useState<ScheduleBlockFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const submittingRef = useRef(false);
  const updateScheduleBlock = useUpdateScheduleBlock();

  const isPending = updateScheduleBlock.isPending;

  function resetForm() {
    setForm(scheduleBlockToFormValues(block));
    setErrors({});
    setSubmitError(null);
    submittingRef.current = false;
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (submittingRef.current || isPending) {
        return;
      }
      resetForm();
    }
    onOpenChange(nextOpen);
  }

  function updateField<K extends keyof ScheduleBlockFormValues>(
    field: K,
    value: ScheduleBlockFormValues[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError(null);
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current || isPending) {
      return;
    }

    const validationErrors = validateScheduleBlockForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setSubmitError(null);
      if (validationErrors.title) {
        titleInputRef.current?.focus();
      }
      return;
    }

    submittingRef.current = true;
    setErrors({});
    setSubmitError(null);

    try {
      const updated = await updateScheduleBlock.mutateAsync({
        blockId: block.id,
        payload: buildScheduleBlockUpdatePayload(block, form),
      });
      onUpdated?.(updated);
      resetForm();
      onOpenChange(false);
    } catch (error) {
      setSubmitError(scheduleBlockSubmitErrorMessage(error));
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog.Root open onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
        <Dialog.Content
          role="dialog"
          aria-modal="true"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            restoreFocusRef.current = captureFocusBeforeDialog();
            titleInputRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            restoreFocusAfterDialog(event, restoreFocusRef.current);
          }}
          onEscapeKeyDown={(event) => {
            if (submittingRef.current || isPending) {
              event.preventDefault();
            }
          }}
          onPointerDownOutside={(event) => {
            if (submittingRef.current || isPending) {
              event.preventDefault();
            }
          }}
          className={cn(
            "glass fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2",
            "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-foreground/10 border-t-foreground/15 shadow-elevated duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95",
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/15 text-accent-purple-text shadow-[0_0_16px_-6px_var(--primary)]"
                aria-hidden="true"
              >
                <Pencil className="size-4" />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                  Edit schedule block
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
                  Update details for &ldquo;{block.title}&rdquo;.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                className="-mr-1 -mt-1 size-8"
                aria-label="Close dialog"
                disabled={isPending}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </header>

          <form aria-label="Edit schedule block form" noValidate onSubmit={handleSubmit}>
            <div className="flex flex-col gap-4 px-5 py-4">
              {submitError ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2 text-xs leading-relaxed text-accent-rose"
                >
                  {submitError}
                </div>
              ) : null}

              <ScheduleBlockFormFields
                idPrefix={ID_PREFIX}
                values={form}
                errors={errors}
                onChange={updateField}
                titleRef={titleInputRef}
                disabled={isPending}
              />
            </div>

            <div className="flex flex-col gap-2 border-t border-border bg-foreground/[0.02] px-5 py-3.5 sm:flex-row sm:items-center">
              {onDeleteRequest ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-accent-rose hover:bg-destructive-subtle sm:order-first sm:mr-auto sm:w-auto"
                  disabled={isPending}
                  onClick={() => {
                    if (submittingRef.current || isPending) return;
                    onDeleteRequest(block);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete block
                </Button>
              ) : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                <Dialog.Close asChild>
                  <Button variant="outline" className="w-full sm:w-auto" disabled={isPending}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
                  {isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-4" aria-hidden="true" />
                  )}
                  {isPending ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
