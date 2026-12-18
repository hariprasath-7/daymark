import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, Loader2, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { Project } from "./api";
import { useDeleteProject } from "./hooks";

export function DeleteProjectDialog({
  project,
  triggerVariant = "icon",
  onDeleted,
}: {
  project: Project;
  triggerVariant?: "icon" | "button";
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const deleteProject = useDeleteProject();

  const isPending = deleteProject.isPending;

  function resetState() {
    setSubmitError(null);
    submittingRef.current = false;
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (submittingRef.current || isPending) {
        return;
      }
      resetState();
    } else {
      resetState();
    }
    setOpen(nextOpen);
  }

  async function handleDelete() {
    if (submittingRef.current || isPending) {
      return;
    }

    submittingRef.current = true;
    setSubmitError(null);

    try {
      await deleteProject.mutateAsync(project.id);
      onDeleted?.();
      resetState();
      setOpen(false);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to delete the project. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        {triggerVariant === "icon" ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:bg-destructive-subtle hover:text-accent-rose"
            aria-label={`Delete ${project.title}`}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="text-accent-rose hover:border-destructive/40 hover:bg-destructive-subtle"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete project
          </Button>
        )}
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
        <Dialog.Content
          role="dialog"
          aria-modal="true"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelButtonRef.current?.focus();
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
            "glass fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2",
            "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-foreground/10 border-t-foreground/15 shadow-elevated duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95",
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-destructive/30 bg-destructive-subtle text-accent-rose shadow-[0_0_16px_-6px_var(--destructive)]"
                aria-hidden="true"
              >
                <Trash2 className="size-4" />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                  Delete project
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
                  Permanently delete &ldquo;{project.title}&rdquo;? This action cannot be undone.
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

          <div className="flex flex-col gap-3 px-5 py-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              This removes the project and its milestones. Linked tasks are kept in Tasks
              and become unassigned.
            </p>
            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2 text-xs leading-relaxed text-accent-rose"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{submitError}</span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border bg-foreground/[0.02] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end">
            <Dialog.Close asChild>
              <Button
                ref={cancelButtonRef}
                variant="outline"
                className="w-full sm:w-auto"
                disabled={isPending}
              >
                Cancel
              </Button>
            </Dialog.Close>
            <Button
              variant="destructive"
              className="w-full sm:w-auto"
              disabled={isPending}
              onClick={() => {
                void handleDelete();
              }}
            >
              {isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              {isPending ? "Deleting…" : "Delete project"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
