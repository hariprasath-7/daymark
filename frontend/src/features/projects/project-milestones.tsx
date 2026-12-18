import { AlertCircle, Check, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/ui/button";
import { fieldInputClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import type { Project, ProjectMilestone } from "./api";
import {
  useCreateProjectMilestone,
  useDeleteProjectMilestone,
  useUpdateProjectMilestone,
} from "./hooks";
import { ProgressBar } from "./project-ui";

const MILESTONE_TITLE_MAX_LENGTH = 200;

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function MilestoneCheckbox({
  checked,
  label,
  onToggle,
  pending = false,
  disabled = false,
  className,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
  pending?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-200 ease-out focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:scale-90 disabled:cursor-wait disabled:opacity-70",
        checked
          ? "border-success bg-success text-background shadow-[0_0_10px_-2px_var(--success)]"
          : "border-foreground/25 bg-foreground/[0.03] hover:border-primary hover:bg-primary/15",
        className,
      )}
    >
      {pending ? (
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
      ) : checked ? (
        <Check className="size-3 animate-check" strokeWidth={3.5} aria-hidden="true" />
      ) : null}
    </button>
  );
}

export function ProjectCardMilestones({ project }: { project: Project }) {
  const [failed, setFailed] = useState<{
    milestone: ProjectMilestone;
    next: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const updateMilestone = useUpdateProjectMilestone();
  const pendingMilestoneId = updateMilestone.isPending
    ? updateMilestone.variables?.milestoneId
    : undefined;

  async function toggleMilestone(milestone: ProjectMilestone, next: boolean) {
    if (updateMilestone.isPending) return;
    setError(null);
    setFailed(null);
    try {
      await updateMilestone.mutateAsync({
        projectId: project.id,
        milestoneId: milestone.id,
        payload: { is_completed: next },
      });
    } catch (caught) {
      setFailed({ milestone, next });
      setError(
        mutationMessage(
          caught,
          "Unable to update the milestone. Please try again.",
        ),
      );
    }
  }

  return (
    <div className="border-t border-border px-4 py-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Milestones</span>
        <span className="font-mono text-foreground/90">
          {project.milestones_completed}/{project.milestones_total} ·{" "}
          {project.progress_percent}%
        </span>
      </div>
      <ProgressBar
        value={project.progress_percent}
        label={`${project.title} milestone progress`}
        className="mt-2"
      />

      {project.milestones.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground/80">No milestones yet.</p>
      ) : (
        <ul
          aria-label={`Milestones for ${project.title}`}
          className="mt-3 space-y-1.5"
        >
          {project.milestones.map((milestone) => (
            <li key={milestone.id} className="flex items-center gap-2 text-[13px]">
              <MilestoneCheckbox
                checked={milestone.is_completed}
                pending={pendingMilestoneId === milestone.id}
                label={
                  milestone.is_completed
                    ? `Mark ${milestone.title} as incomplete`
                    : `Mark ${milestone.title} as complete`
                }
                onToggle={() => {
                  void toggleMilestone(milestone, !milestone.is_completed);
                }}
                className="size-3.5"
              />
              <span
                className={cn(
                  "min-w-0 truncate",
                  milestone.is_completed && "text-muted-foreground line-through",
                )}
              >
                {milestone.title}
              </span>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <div
          role="alert"
          className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-[11px] leading-relaxed text-accent-rose"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
          {failed ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px] text-accent-rose hover:text-foreground"
              disabled={updateMilestone.isPending}
              onClick={() => {
                void toggleMilestone(failed.milestone, failed.next);
              }}
            >
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function EditableMilestoneRow({
  projectId,
  milestone,
}: {
  projectId: string;
  milestone: ProjectMilestone;
}) {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(milestone.title);
  const [editError, setEditError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const updateMilestone = useUpdateProjectMilestone();
  const deleteMilestone = useDeleteProjectMilestone();

  const isUpdating = updateMilestone.isPending;
  const isDeleting = deleteMilestone.isPending;
  const busy = isUpdating || isDeleting;
  const editInputId = `edit-milestone-${milestone.id}`;

  async function toggleCompletion() {
    if (busy) return;
    setActionError(null);
    try {
      await updateMilestone.mutateAsync({
        projectId,
        milestoneId: milestone.id,
        payload: { is_completed: !milestone.is_completed },
      });
    } catch (caught) {
      setActionError(
        mutationMessage(caught, "Unable to update the milestone. Please try again."),
      );
    }
  }

  function beginEditing() {
    setEditTitle(milestone.title);
    setEditError(null);
    setActionError(null);
    setConfirmingDelete(false);
    setEditing(true);
  }

  async function saveTitle(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;

    const trimmed = editTitle.trim();
    if (!trimmed) {
      setEditError("Milestone title is required.");
      editInputRef.current?.focus();
      return;
    }
    if (trimmed.length > MILESTONE_TITLE_MAX_LENGTH) {
      setEditError(
        `Milestone title must be ${MILESTONE_TITLE_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }

    setEditError(null);
    setActionError(null);
    try {
      await updateMilestone.mutateAsync({
        projectId,
        milestoneId: milestone.id,
        payload: { title: trimmed },
      });
      setEditing(false);
    } catch (caught) {
      setEditError(
        mutationMessage(caught, "Unable to rename the milestone. Please try again."),
      );
    }
  }

  async function deleteMilestoneRow() {
    if (busy) return;
    setActionError(null);
    try {
      await deleteMilestone.mutateAsync({ projectId, milestoneId: milestone.id });
    } catch (caught) {
      setActionError(
        mutationMessage(caught, "Unable to delete the milestone. Please try again."),
      );
      setConfirmingDelete(false);
    }
  }

  return (
    <li className="px-4 py-3 transition-colors duration-200 hover:bg-foreground/[0.02]">
      {editing ? (
        <form
          aria-label={`Edit milestone ${milestone.title}`}
          className="flex flex-col gap-2"
          noValidate
          onSubmit={(event) => {
            void saveTitle(event);
          }}
        >
          <label htmlFor={editInputId} className="sr-only">
            Milestone title
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={editInputRef}
              id={editInputId}
              type="text"
              value={editTitle}
              onChange={(event) => {
                setEditTitle(event.target.value);
                setEditError(null);
              }}
              maxLength={MILESTONE_TITLE_MAX_LENGTH}
              disabled={busy}
              aria-invalid={editError ? true : undefined}
              autoFocus
              className={cn(
                fieldInputClass,
                "h-8 min-w-0 flex-1 text-xs disabled:opacity-60",
                editError ? "border-destructive/60" : "",
              )}
            />
            <Button
              type="submit"
              size="sm"
              className="h-8 shrink-0"
              disabled={busy}
            >
              {isUpdating ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-3.5" aria-hidden="true" />
              )}
              Save
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 shrink-0"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setEditError(null);
                setEditTitle(milestone.title);
              }}
            >
              Cancel
            </Button>
          </div>
          {editError ? (
            <p role="alert" className="text-[11px] text-accent-rose">
              {editError}
            </p>
          ) : null}
        </form>
      ) : (
        <div className="flex items-start gap-3">
          <MilestoneCheckbox
            checked={milestone.is_completed}
            pending={isUpdating && updateMilestone.variables?.payload.is_completed !== undefined}
            label={
              milestone.is_completed
                ? `Mark ${milestone.title} as incomplete`
                : `Mark ${milestone.title} as complete`
            }
            onToggle={() => {
              void toggleCompletion();
            }}
            disabled={busy}
            className="mt-0.5"
          />
          <span
            className={cn(
              "min-w-0 flex-1 break-words text-sm leading-5",
              milestone.is_completed && "text-muted-foreground line-through",
            )}
          >
            {milestone.title}
          </span>

          {confirmingDelete ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
              <span className="text-[11px] text-muted-foreground">Delete?</span>
              <Button
                variant="destructive"
                size="sm"
                className="h-7 px-2 text-[11px]"
                disabled={busy}
                aria-label={`Confirm delete milestone ${milestone.title}`}
                onClick={() => {
                  void deleteMilestoneRow();
                }}
              >
                {isDeleting ? (
                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-3" aria-hidden="true" />
                )}
                Confirm
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                disabled={busy}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-foreground"
                aria-label={`Edit milestone ${milestone.title}`}
                disabled={busy}
                onClick={beginEditing}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:bg-destructive-subtle hover:text-accent-rose"
                aria-label={`Delete milestone ${milestone.title}`}
                disabled={busy}
                onClick={() => {
                  setActionError(null);
                  setConfirmingDelete(true);
                }}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      )}

      {actionError ? (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-[11px] leading-relaxed text-accent-rose"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{actionError}</span>
        </div>
      ) : null}
    </li>
  );
}

export function ProjectMilestonesPanel({ project }: { project: Project }) {
  const [newTitle, setNewTitle] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const createMilestone = useCreateProjectMilestone();
  const creating = createMilestone.isPending;

  async function addMilestone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;

    const trimmed = newTitle.trim();
    if (!trimmed) {
      setAddError("Milestone title is required.");
      return;
    }
    if (trimmed.length > MILESTONE_TITLE_MAX_LENGTH) {
      setAddError(
        `Milestone title must be ${MILESTONE_TITLE_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }

    setAddError(null);
    try {
      await createMilestone.mutateAsync({
        projectId: project.id,
        payload: { title: trimmed },
      });
      setNewTitle("");
    } catch (caught) {
      setAddError(
        mutationMessage(caught, "Unable to add the milestone. Please try again."),
      );
    }
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">Milestone progress</p>
          <p className="mt-0.5 text-sm font-medium text-foreground">
            <span className="font-mono">{project.milestones_completed}</span> of{" "}
            <span className="font-mono">{project.milestones_total}</span> completed
          </p>
        </div>
        <span className="rounded-lg border border-foreground/10 bg-foreground/[0.03] px-2.5 py-1 font-mono text-sm font-medium text-foreground shadow-[inset_0_1px_0_0_var(--edge-top)]">
          {project.progress_percent}%
        </span>
      </div>
      <ProgressBar
        value={project.progress_percent}
        label={`${project.title} milestone progress`}
        className="mt-3"
      />

      <form
        aria-label="Add milestone form"
        className="mt-5 flex flex-col gap-2 sm:flex-row"
        noValidate
        onSubmit={(event) => {
          void addMilestone(event);
        }}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="new-milestone-title" className="sr-only">
            New milestone
          </label>
          <input
            id="new-milestone-title"
            type="text"
            value={newTitle}
            onChange={(event) => {
              setNewTitle(event.target.value);
              setAddError(null);
            }}
            maxLength={MILESTONE_TITLE_MAX_LENGTH}
            disabled={creating}
            aria-invalid={addError ? true : undefined}
            placeholder="Add a milestone..."
            autoComplete="off"
            className={cn(
              fieldInputClass,
              "disabled:cursor-not-allowed disabled:opacity-60",
              addError ? "border-destructive/60" : "",
            )}
          />
        </div>
        <Button type="submit" className="shrink-0" disabled={creating}>
          {creating ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          Add milestone
        </Button>
      </form>
      {addError ? (
        <p role="alert" className="mt-2 text-[11px] text-accent-rose">
          {addError}
        </p>
      ) : null}

      {project.milestones.length === 0 ? (
        <p className="mt-5 rounded-lg border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
          No milestones yet. Add the first step to start tracking progress.
        </p>
      ) : (
        <ul
          aria-label={`Milestones for ${project.title}`}
          className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border"
        >
          {project.milestones.map((milestone) => (
            <EditableMilestoneRow
              key={milestone.id}
              projectId={project.id}
              milestone={milestone}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
