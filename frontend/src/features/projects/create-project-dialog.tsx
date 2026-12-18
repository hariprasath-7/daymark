import * as Dialog from "@radix-ui/react-dialog";
import { FolderKanban, Loader2, Plus, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { Project } from "./api";
import { useCreateProject } from "./hooks";
import { ProjectFormFields } from "./project-form-fields";
import {
  EMPTY_PROJECT_FORM,
  buildProjectCreatePayload,
  validateProjectForm,
  type ProjectFormErrors,
  type ProjectFormValues,
} from "./project-form";

export function CreateProjectDialog({
  onCreated,
  triggerLabel = "New project",
  triggerVariant = "default",
}: {
  onCreated?: (project: Project) => void;
  triggerLabel?: string;
  triggerVariant?: "default" | "tile";
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ProjectFormValues>(EMPTY_PROJECT_FORM);
  const [errors, setErrors] = useState<ProjectFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const createProject = useCreateProject();

  const isPending = createProject.isPending;

  function resetForm() {
    setForm(EMPTY_PROJECT_FORM);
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
    setOpen(nextOpen);
  }

  function updateField<K extends keyof ProjectFormValues>(
    field: K,
    value: ProjectFormValues[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError(null);

    if (
      field === "title" ||
      field === "description" ||
      field === "status" ||
      field === "repo_url" ||
      field === "tech_stack" ||
      field === "deadline"
    ) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current || isPending) {
      return;
    }

    const validationErrors = validateProjectForm(form);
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
      const project = await createProject.mutateAsync(buildProjectCreatePayload(form));
      onCreated?.(project);
      resetForm();
      setOpen(false);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to create the project. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        {triggerVariant === "tile" ? (
          <button
            type="button"
            className="flex h-full min-h-48 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground transition-colors duration-200 hover:border-primary/60 hover:bg-primary/5 hover:text-foreground"
          >
            <Plus className="size-5" aria-hidden="true" />
            {triggerLabel}
          </button>
        ) : (
          <Button className="w-full sm:w-auto">
            <Plus className="size-4" aria-hidden="true" />
            {triggerLabel}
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
                <FolderKanban className="size-4" />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                  Create project
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Add a project to track milestones, deadlines and linked tasks.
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

          <form aria-label="Create project form" noValidate onSubmit={handleSubmit}>
            <div className="flex flex-col gap-4 px-5 py-4">
              {submitError ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2 text-xs leading-relaxed text-accent-rose"
                >
                  {submitError}
                </div>
              ) : null}

              <ProjectFormFields
                idPrefix="create-project"
                values={form}
                errors={errors}
                onChange={updateField}
                titleRef={titleInputRef}
                disabled={isPending}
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
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {isPending ? "Creating…" : "Create project"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
