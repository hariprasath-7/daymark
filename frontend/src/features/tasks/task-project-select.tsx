import { Loader2, RefreshCw } from "lucide-react";

import { Button } from "../../components/ui/button";
import { fieldSelectClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import { useProjects } from "../projects/hooks";
import { TASK_PROJECT_OPTIONS_PARAMS } from "./task-project";

interface TaskProjectSelectProps {
  idPrefix: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * Project selector shared by the Create and Edit Task dialogs.
 *
 * An empty value represents the explicit "No project" choice. The current
 * project id is kept as a fallback option while the project list is loading or
 * unavailable so editing a task never silently clears its assignment.
 */
export function TaskProjectSelect({
  idPrefix,
  value,
  onChange,
  disabled = false,
}: TaskProjectSelectProps) {
  const projectsQuery = useProjects(TASK_PROJECT_OPTIONS_PARAMS);
  const selectId = `${idPrefix}-project`;
  const statusId = `${selectId}-status`;

  const projects = projectsQuery.data?.items ?? [];
  const loading = projectsQuery.isPending;
  const loadError = projectsQuery.isError
    ? projectsQuery.error instanceof Error && projectsQuery.error.message
      ? projectsQuery.error.message
      : "Unable to load projects."
    : null;
  const controlsDisabled = disabled || loading || Boolean(loadError);
  const selectedExists = value === "" || projects.some((project) => project.id === value);
  const hasStatusMessage = Boolean(loadError) || (!loading && !loadError && projects.length === 0);

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={selectId} className="text-xs font-medium text-foreground">
          Project
        </label>
        <span className="text-[11px] text-muted-foreground">Optional</span>
      </div>

      <select
        id={selectId}
        name="project_id"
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
        <option value="">No project</option>
        {value !== "" && !selectedExists ? (
          <option value={value}>Current project</option>
        ) : null}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.title}
          </option>
        ))}
      </select>

      {loading ? (
        <p
          role="status"
          className="mt-1.5 inline-flex items-center gap-1.5 text-2xs text-muted-foreground"
        >
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          Loading projects…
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
            disabled={projectsQuery.isFetching}
            onClick={() => {
              void projectsQuery.refetch();
            }}
          >
            <RefreshCw
              className={cn("size-3", projectsQuery.isFetching && "animate-spin")}
              aria-hidden="true"
            />
            Retry
          </Button>
        </div>
      ) : null}

      {!loading && !loadError && projects.length === 0 ? (
        <p id={statusId} className="mt-1.5 text-2xs text-muted-foreground">
          No projects available. This task will be saved without a project.
        </p>
      ) : null}
    </div>
  );
}
