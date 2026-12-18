import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, Plus, RefreshCw, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { Tag } from "../tags/api";
import { useAssignTaskTags } from "../tags/hooks";
import { TagSelector } from "../tags/tag-selector";
import type { Task } from "./api";
import { useCreateTask } from "./hooks";
import { TaskFormFields } from "./task-form-fields";
import {
  EMPTY_TASK_FORM,
  buildTaskCreatePayload,
  validateTaskForm,
  type TaskFormErrors,
  type TaskFormValues,
} from "./task-form";

function tagSyncErrorMessage(error: unknown): string {
  const detail =
    error instanceof Error ? error.message : "Unable to assign the selected tags.";
  return `Task was created, but its tags could not be assigned. ${detail} Retry to assign the selected tags, or close to keep the task without tags.`;
}

export function CreateTaskDialog({ onCreated }: { onCreated: (task: Task) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<TaskFormValues>(EMPTY_TASK_FORM);
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedTags, setSelectedTags] = useState<Tag[]>([]);
  const [createdTask, setCreatedTask] = useState<Task | null>(null);
  const [syncingTags, setSyncingTags] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const createTask = useCreateTask();
  const assignTags = useAssignTaskTags();

  const isPending = createTask.isPending || assignTags.isPending || syncingTags;

  function resetForm() {
    setForm(EMPTY_TASK_FORM);
    setErrors({});
    setSubmitError(null);
    setSelectedTags([]);
    setCreatedTask(null);
    setSyncingTags(false);
    submittingRef.current = false;
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (submittingRef.current || isPending) {
        return;
      }
      if (createdTask) {
        onCreated(createdTask);
      }
      resetForm();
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

  async function assignSelectedTags(taskId: string) {
    if (selectedTags.length === 0) return;
    setSyncingTags(true);
    try {
      await assignTags.mutateAsync({
        taskId,
        payload: { tag_ids: selectedTags.map((tag) => tag.id) },
      });
    } finally {
      setSyncingTags(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current || isPending) {
      return;
    }

    if (createdTask) {
      submittingRef.current = true;
      setSubmitError(null);
      try {
        await assignSelectedTags(createdTask.id);
        onCreated(createdTask);
        resetForm();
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
      const task = await createTask.mutateAsync(buildTaskCreatePayload(form));
      if (selectedTags.length > 0) {
        try {
          await assignSelectedTags(task.id);
        } catch (error) {
          setCreatedTask(task);
          setSubmitError(tagSyncErrorMessage(error));
          return;
        }
      }
      onCreated(task);
      resetForm();
      setOpen(false);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to create the task. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  const formDisabled = isPending || createdTask !== null;

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        <Button className="w-full sm:w-auto">
          <Plus className="size-4" aria-hidden="true" />
          Create task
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
                <Plus className="size-4" />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                  Create task
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Add a task to your workspace. New tasks start as To do.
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

          <form aria-label="Create task form" noValidate onSubmit={handleSubmit}>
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
                idPrefix="create-task"
                values={form}
                errors={errors}
                onChange={updateField}
                titleRef={titleInputRef}
                disabled={formDisabled}
              />

              <TagSelector
                idPrefix="create-task"
                selectedTags={selectedTags}
                onChange={setSelectedTags}
                disabled={formDisabled}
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
                ) : createdTask ? (
                  <RefreshCw className="size-4" aria-hidden="true" />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {isPending
                  ? createdTask
                    ? "Syncing tags…"
                    : "Creating…"
                  : createdTask
                    ? "Retry tag assignment"
                    : "Create task"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
