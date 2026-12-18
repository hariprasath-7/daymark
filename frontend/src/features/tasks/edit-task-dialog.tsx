import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, Pencil, RefreshCw, Save, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { Tag } from "../tags/api";
import { useAssignTaskTags, useRemoveTaskTag, useTaskTags } from "../tags/hooks";
import { TagSelector } from "../tags/tag-selector";
import type { Task } from "./api";
import { useUpdateTask } from "./hooks";
import { TaskFormFields } from "./task-form-fields";
import {
  buildTaskUpdatePayload,
  taskToFormValues,
  validateTaskForm,
  type TaskFormErrors,
  type TaskFormValues,
} from "./task-form";

function tagSyncErrorMessage(error: unknown): string {
  const detail =
    error instanceof Error ? error.message : "Unable to update the selected tags.";
  return `Task details were saved, but its tags could not be updated. ${detail} Retry to try updating the tags again, or cancel to keep the current tags.`;
}

export function EditTaskDialog({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<TaskFormValues>(() => taskToFormValues(task));
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedTags, setSelectedTags] = useState<Tag[] | null>(null);
  const [updatedTask, setUpdatedTask] = useState<Task | null>(null);
  const [syncingTags, setSyncingTags] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const appliedTagIdsRef = useRef<Set<string> | null>(null);
  const updateTask = useUpdateTask();
  const assignTags = useAssignTaskTags();
  const removeTag = useRemoveTaskTag();
  const tagQuery = useTaskTags(task.id, { enabled: open });

  const isPending =
    updateTask.isPending || assignTags.isPending || removeTag.isPending || syncingTags;
  const effectiveSelectedTags = selectedTags ?? tagQuery.data?.items ?? [];

  function resetForm(values: TaskFormValues = taskToFormValues(task)) {
    setForm(values);
    setErrors({});
    setSubmitError(null);
    setSelectedTags(null);
    setUpdatedTask(null);
    setSyncingTags(false);
    appliedTagIdsRef.current = null;
    submittingRef.current = false;
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (submittingRef.current || isPending) {
        return;
      }
      resetForm();
    } else {
      resetForm(taskToFormValues(task));
    }
    setOpen(nextOpen);
  }

  function updateField<K extends keyof TaskFormValues>(field: K, value: TaskFormValues[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError(null);

    if (field === "title" || field === "description" || field === "priority") {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  function currentAppliedTagIds(): Set<string> {
    if (appliedTagIdsRef.current === null) {
      appliedTagIdsRef.current = new Set(
        (tagQuery.data?.items ?? []).map((tag) => tag.id),
      );
    }
    return appliedTagIdsRef.current;
  }

  async function syncTaskTags(taskId: string, desiredTags: Tag[]) {
    const currentIds = currentAppliedTagIds();
    const desiredIds = new Set(desiredTags.map((tag) => tag.id));
    const additions = desiredTags.filter((tag) => !currentIds.has(tag.id));
    const removals = Array.from(currentIds).filter((tagId) => !desiredIds.has(tagId));

    if (additions.length === 0 && removals.length === 0) return;

    setSyncingTags(true);
    try {
      if (additions.length > 0) {
        const result = await assignTags.mutateAsync({
          taskId,
          payload: { tag_ids: additions.map((tag) => tag.id) },
        });
        appliedTagIdsRef.current = new Set(result.items.map((tag) => tag.id));
      }
      for (const tagId of removals) {
        await removeTag.mutateAsync({ taskId, tagId });
        appliedTagIdsRef.current?.delete(tagId);
      }
    } finally {
      setSyncingTags(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current || isPending) {
      return;
    }

    if (updatedTask) {
      submittingRef.current = true;
      setErrors({});
      setSubmitError(null);
      try {
        await syncTaskTags(updatedTask.id, effectiveSelectedTags);
        resetForm(taskToFormValues(updatedTask));
        setOpen(false);
      } catch (error) {
        setSubmitError(tagSyncErrorMessage(error));
      } finally {
        submittingRef.current = false;
      }
      return;
    }

    const validationErrors = validateTaskForm(form);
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
      const updated = await updateTask.mutateAsync({
        taskId: task.id,
        payload: buildTaskUpdatePayload(form, task.project_id ?? ""),
      });
      setUpdatedTask(updated);
      if (tagQuery.isSuccess) {
        try {
          await syncTaskTags(updated.id, effectiveSelectedTags);
        } catch (error) {
          setSubmitError(tagSyncErrorMessage(error));
          return;
        }
      }
      resetForm(taskToFormValues(updated));
      setOpen(false);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to save changes. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  const formDisabled = isPending || updatedTask !== null;
  const tagLoadError = tagQuery.isError
    ? tagQuery.error instanceof Error
      ? tagQuery.error.message
      : "Unable to load task tags."
    : null;

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 px-2 text-2xs text-muted-foreground hover:text-foreground"
          aria-label={`Edit ${task.title}`}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          Edit
        </Button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
        <Dialog.Content
          role="dialog"
          aria-modal="true"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            titleInputRef.current?.focus();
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
            "glass fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2",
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
                  Edit task
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
                  Update details for &ldquo;{task.title}&rdquo;. Status is preserved.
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

          <form aria-label="Edit task form" noValidate onSubmit={handleSubmit}>
            <div className="flex flex-col gap-4 px-5 py-4">
              {submitError ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2 text-xs leading-relaxed text-accent-rose"
                >
                  {submitError}
                </div>
              ) : null}

              <TaskFormFields
                idPrefix="edit-task"
                values={form}
                errors={errors}
                onChange={updateField}
                titleRef={titleInputRef}
                disabled={formDisabled}
              />

              <TagSelector
                idPrefix="edit-task"
                selectedTags={effectiveSelectedTags}
                onChange={setSelectedTags}
                disabled={formDisabled || !tagQuery.isSuccess}
                loading={open && tagQuery.isPending}
                loadError={tagLoadError}
                onRetryLoad={() => {
                  void tagQuery.refetch();
                }}
                retryingLoad={tagQuery.isFetching}
              />
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border bg-foreground/[0.02] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end">
              <Dialog.Close asChild>
                <Button variant="outline" className="w-full sm:w-auto" disabled={isPending}>
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : updatedTask ? (
                  <RefreshCw className="size-4" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                {isPending
                  ? "Saving…"
                  : updatedTask
                    ? "Retry tag sync"
                    : "Save Changes"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
