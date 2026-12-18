import {
  AlertCircle,
  Check,
  Flag,
  ListTodo,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { useTasks, useUpdateTask } from "../tasks/hooks";
import type { Task, TaskPriority } from "../tasks/api";

const PRIORITY_STYLES: Record<TaskPriority, { label: string; className: string }> = {
  high: { label: "High", className: "text-accent-rose" },
  medium: { label: "Medium", className: "text-warning" },
  low: { label: "Low", className: "text-info" },
};

const STATUS_LABELS: Record<Task["status"], string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

function TaskCompletionCheckbox({
  checked,
  label,
  onToggle,
  pending,
  disabled,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
  pending: boolean;
  disabled: boolean;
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

function formatTaskDueDate(task: Task): string | null {
  if (!task.due_date) return null;
  const [year, month, day] = task.due_date.split("-").map(Number);
  if (!year || !month || !day) return task.due_date;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function ProjectLinkedTasks({
  projectId,
  projectTitle,
  variant = "card",
}: {
  projectId: string;
  projectTitle: string;
  variant?: "card" | "detail";
}) {
  const [failed, setFailed] = useState<{ task: Task; nextStatus: Task["status"] } | null>(
    null,
  );
  const [toggleError, setToggleError] = useState<string | null>(null);
  const pageSize = variant === "card" ? 3 : 50;
  const tasksQuery = useTasks({
    project_id: projectId,
    page: 1,
    page_size: pageSize,
    sort_by: "created_at",
    sort_order: "desc",
  });
  const updateTask = useUpdateTask();
  const pendingTaskId = updateTask.isPending ? updateTask.variables?.taskId : undefined;

  async function setTaskStatus(task: Task, nextStatus: Task["status"]) {
    if (updateTask.isPending) return;
    setToggleError(null);
    setFailed(null);
    try {
      await updateTask.mutateAsync({ taskId: task.id, payload: { status: nextStatus } });
    } catch (error) {
      setFailed({ task, nextStatus });
      setToggleError(
        error instanceof Error
          ? error.message
          : "Unable to update the task status. Please try again.",
      );
    }
  }

  const content = (
    <>
      {variant === "card" ? (
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ListTodo className="size-3.5" aria-hidden="true" />
            Linked tasks
          </p>
          {tasksQuery.data ? (
            <span className="font-mono text-[11px] text-muted-foreground">
              {tasksQuery.data.total}
            </span>
          ) : null}
        </div>
      ) : tasksQuery.data ? (
        <p className="font-mono text-[11px] text-muted-foreground">
          {tasksQuery.data.total} {tasksQuery.data.total === 1 ? "task" : "tasks"} linked
        </p>
      ) : null}

      {tasksQuery.isPending ? (
        <div
          role="status"
          aria-label={`Loading linked tasks for ${projectTitle}`}
          className="mt-2 space-y-2"
        >
          <div className="h-4 w-3/4 animate-pulse rounded-sm bg-muted" aria-hidden="true" />
          <div className="h-4 w-1/2 animate-pulse rounded-sm bg-muted/80" aria-hidden="true" />
        </div>
      ) : tasksQuery.isError ? (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-[11px] leading-relaxed text-accent-rose"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">
            {tasksQuery.error instanceof Error && tasksQuery.error.message
              ? tasksQuery.error.message
              : "Unable to load linked tasks."}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px] text-accent-rose hover:text-foreground"
            disabled={tasksQuery.isFetching}
            onClick={() => {
              void tasksQuery.refetch();
            }}
          >
            <RefreshCw
              className={cn("size-3", tasksQuery.isFetching && "animate-spin")}
              aria-hidden="true"
            />
            Retry
          </Button>
        </div>
      ) : tasksQuery.data.items.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground/80">
          {variant === "detail"
            ? "No tasks are linked to this project yet."
            : "No development tasks linked yet."}
        </p>
      ) : (
        <ul
          aria-label={`Linked tasks for ${projectTitle}`}
          className={cn(variant === "detail" ? "mt-3 divide-y divide-border" : "mt-2 space-y-1.5")}
        >
          {tasksQuery.data.items.map((task) => {
            const done = task.status === "done";
            const priority = PRIORITY_STYLES[task.priority];
            const dueDate = formatTaskDueDate(task);
            return (
              <li
                key={task.id}
                className={cn(
                  variant === "detail"
                    ? "flex flex-wrap items-start gap-2.5 py-3 first:pt-0 last:pb-0"
                    : "flex items-center gap-2 text-[13px]",
                )}
              >
                <TaskCompletionCheckbox
                  checked={done}
                  pending={pendingTaskId === task.id}
                  disabled={updateTask.isPending && pendingTaskId !== task.id}
                  label={
                    done ? `Mark ${task.title} as incomplete` : `Mark ${task.title} as complete`
                  }
                  onToggle={() => {
                    void setTaskStatus(task, done ? "todo" : "done");
                  }}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    to="/tasks"
                    className={cn(
                      "break-words hover:text-accent-purple-text",
                      done && "text-muted-foreground line-through",
                    )}
                  >
                    {task.title}
                  </Link>
                  {variant === "detail" ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                      <span>{STATUS_LABELS[task.status]}</span>
                      <span className={cn("inline-flex items-center gap-1", priority.className)}>
                        <Flag className="size-3" aria-hidden="true" />
                        {priority.label}
                      </span>
                      {dueDate ? <span>Due {dueDate}</span> : null}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {toggleError ? (
        <div
          role="alert"
          className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-[11px] leading-relaxed text-accent-rose"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">{toggleError}</span>
          {failed ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px] text-accent-rose hover:text-foreground"
              disabled={updateTask.isPending}
              onClick={() => {
                void setTaskStatus(failed.task, failed.nextStatus);
              }}
            >
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );

  if (variant === "detail") {
    return <div className="min-w-0">{content}</div>;
  }

  return <div className="flex-1 border-t border-border px-4 py-3">{content}</div>;
}
