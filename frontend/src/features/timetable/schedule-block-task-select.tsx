import { Loader2, RefreshCw } from "lucide-react";

import { Button } from "../../components/ui/button";
import { fieldSelectClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import type { TaskListParams } from "../tasks/api";
import { useTasks } from "../tasks/hooks";

const SCHEDULE_BLOCK_TASK_OPTIONS_PARAMS: TaskListParams = {
  page: 1,
  page_size: 100,
  sort_by: "title",
  sort_order: "asc",
};

interface ScheduleBlockTaskSelectProps {
  idPrefix: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * Optional task selector for a schedule block. An empty value means the block
 * is standalone; no task is required to create a block.
 */
export function ScheduleBlockTaskSelect({
  idPrefix,
  value,
  onChange,
  disabled = false,
}: ScheduleBlockTaskSelectProps) {
  const tasksQuery = useTasks(SCHEDULE_BLOCK_TASK_OPTIONS_PARAMS);
  const selectId = `${idPrefix}-task`;
  const statusId = `${selectId}-status`;

  const tasks = tasksQuery.data?.items ?? [];
  const loading = tasksQuery.isPending;
  const loadError = tasksQuery.isError
    ? tasksQuery.error instanceof Error && tasksQuery.error.message
      ? tasksQuery.error.message
      : "Unable to load tasks."
    : null;
  const controlsDisabled = disabled || loading || Boolean(loadError);
  const selectedExists = value === "" || tasks.some((task) => task.id === value);
  const hasStatusMessage =
    Boolean(loadError) || (!loading && !loadError && tasks.length === 0);

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={selectId} className="text-xs font-medium text-foreground">
          Linked task
        </label>
        <span className="text-[11px] text-muted-foreground">Optional</span>
      </div>

      <select
        id={selectId}
        name="task_id"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={controlsDisabled}
        aria-busy={loading || undefined}
        aria-describedby={hasStatusMessage ? statusId : undefined}
        className={cn(
          fieldSelectClass,
          "mt-1.5 disabled:cursor-not-allowed disabled:opacity-60",
        )}
      >
        <option value="">No linked task</option>
        {value !== "" && !selectedExists ? (
          <option value={value}>Current task</option>
        ) : null}
        {tasks.map((task) => (
          <option key={task.id} value={task.id}>
            {task.title}
          </option>
        ))}
      </select>

      {loading ? (
        <p
          role="status"
          className="mt-1.5 inline-flex items-center gap-1.5 text-2xs text-muted-foreground"
        >
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          Loading tasks…
        </p>
      ) : null}

      {loadError ? (
        <div
          id={statusId}
          role="alert"
          className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-2xs leading-relaxed text-accent-rose"
        >
          <span className="min-w-0 flex-1 break-words">{loadError}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-2xs text-accent-rose hover:text-foreground"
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
      ) : null}

      {!loading && !loadError && tasks.length === 0 ? (
        <p id={statusId} className="mt-1.5 text-2xs text-muted-foreground">
          No tasks available. This block will be saved without a linked task.
        </p>
      ) : null}
    </div>
  );
}
