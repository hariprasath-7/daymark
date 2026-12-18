import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Flag,
  FolderKanban,
  Inbox,
  ListTodo,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Link } from "react-router";

import { TagManagementDialog } from "../tags/tag-management-dialog";
import { TagChips } from "../tags/tag-chip";
import { useTaskTags } from "../tags/hooks";
import { useProjects } from "../projects/hooks";
import { Button } from "../../components/ui/button";
import { fieldInputClass, fieldSelectClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import type {
  Task,
  TaskListParams,
  TaskPriority,
  TaskSortField,
  TaskSortOrder,
  TaskStatus,
} from "./api";
import { CreateTaskDialog } from "./create-task-dialog";
import { DeleteTaskDialog } from "./delete-task-dialog";
import { EditTaskDialog } from "./edit-task-dialog";
import { useTasks, useUpdateTask } from "./hooks";
import { TASK_PROJECT_OPTIONS_PARAMS } from "./task-project";

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;
const STATUS_ORDER: TaskStatus[] = ["todo", "in_progress", "done"];
const PRIORITY_ORDER: TaskPriority[] = ["low", "medium", "high"];
const DEFAULT_SORT_BY: TaskSortField = "created_at";
const DEFAULT_SORT_ORDER: TaskSortOrder = "desc";
const SORT_FIELD_OPTIONS: { value: TaskSortField; label: string }[] = [
  { value: "created_at", label: "Created date" },
  { value: "updated_at", label: "Updated date" },
  { value: "due_date", label: "Due date" },
  { value: "priority", label: "Priority" },
  { value: "status", label: "Status" },
  { value: "title", label: "Title" },
];
const SORT_ORDER_OPTIONS: { value: TaskSortOrder; label: string }[] = [
  { value: "asc", label: "Ascending" },
  { value: "desc", label: "Descending" },
];
const filterSelectClass = cn(fieldSelectClass, "h-9 text-xs");

const statusMeta: Record<
  TaskStatus,
  {
    label: string;
    badge: string;
    text: string;
    accent: string;
    iconWrap: string;
    icon: typeof Circle;
  }
> = {
  todo: {
    label: "To do",
    badge: "border-accent-blue/25 bg-accent-blue/10 text-accent-blue-text",
    text: "text-accent-blue-text",
    accent: "bg-accent-blue/70",
    iconWrap: "border-accent-blue/25 bg-accent-blue/10 text-accent-blue-text",
    icon: Circle,
  },
  in_progress: {
    label: "In progress",
    badge: "border-accent-cyan/25 bg-info-subtle text-info",
    text: "text-info",
    accent: "bg-info",
    iconWrap: "border-accent-cyan/25 bg-info-subtle text-info",
    icon: Clock,
  },
  done: {
    label: "Done",
    badge: "border-accent-green/25 bg-success-subtle text-success",
    text: "text-success",
    accent: "bg-success",
    iconWrap: "border-accent-green/25 bg-success-subtle text-success",
    icon: CheckCircle2,
  },
};

const priorityMeta: Record<TaskPriority, { label: string; badge: string; dot: string }> = {
  high: {
    label: "High",
    badge: "border-accent-rose/25 bg-accent-rose/10 text-accent-rose",
    dot: "bg-accent-rose",
  },
  medium: {
    label: "Medium",
    badge: "border-accent-amber/25 bg-accent-amber/10 text-accent-amber",
    dot: "bg-accent-amber",
  },
  low: {
    label: "Low",
    badge: "border-accent-cyan/25 bg-accent-cyan/10 text-accent-cyan",
    dot: "bg-accent-cyan",
  },
};

function formatDueDate(dueDate: string): string {
  const parts = dueDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
    return dueDate;
  }

  const [year, month, day] = parts;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatDue(task: Task): string {
  const date = task.due_date ? formatDueDate(task.due_date) : null;
  const time = task.due_time ? task.due_time.slice(0, 5) : null;

  if (date && time) return `${date} · ${time}`;
  return date ?? time ?? "";
}

function taskCountLabel(total: number): string {
  return `${total} ${total === 1 ? "task" : "tasks"}`;
}

function LiveBadge() {
  return (
    <span className="inline-flex select-none items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-2 py-[3px] font-mono text-[11px] font-medium leading-none text-info">
      <span className="size-1.5 rounded-full bg-info shadow-[0_0_8px_0_var(--info)]" aria-hidden="true" />
      Live data
    </span>
  );
}

function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const meta = priorityMeta[priority];

  return (
    <span
      aria-label={`Priority: ${meta.label}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-[3px] text-[11px] font-medium leading-none",
        meta.badge,
      )}
    >
      <Flag className="size-3" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function TaskRowTagChips({ task }: { task: Task }) {
  const { data } = useTaskTags(task.id);
  const tags = data?.items ?? [];
  if (tags.length === 0) return null;

  return <TagChips tags={tags} ariaLabel={`Tags for ${task.title}`} className="mt-2" />;
}

function TaskProjectBadge({ projectId, title }: { projectId: string; title: string }) {
  return (
    <Link
      to={`/projects/${projectId}`}
      title={title}
      className="inline-flex min-w-0 max-w-56 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-[3px] text-[11px] font-medium leading-none text-accent-purple-text transition-colors duration-200 hover:border-primary/50 hover:bg-primary/15 hover:text-foreground sm:max-w-64"
    >
      <FolderKanban className="size-3 shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{title}</span>
    </Link>
  );
}

function TaskRow({
  task,
  projectTitle,
  onDeleted,
}: {
  task: Task;
  projectTitle?: string;
  onDeleted?: () => void;
}) {
  const status = statusMeta[task.status];
  const StatusIcon = status.icon;
  const due = formatDue(task);
  const isDone = task.status === "done";
  const updateTask = useUpdateTask();
  const statusSubmittingRef = useRef(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [failedStatus, setFailedStatus] = useState<TaskStatus | null>(null);
  const statusPending = updateTask.isPending;

  async function changeStatus(nextStatus: TaskStatus) {
    if (nextStatus === task.status) {
      setStatusError(null);
      setFailedStatus(null);
      return;
    }

    if (statusSubmittingRef.current || updateTask.isPending) {
      return;
    }

    statusSubmittingRef.current = true;
    setStatusError(null);
    setFailedStatus(null);

    try {
      await updateTask.mutateAsync({ taskId: task.id, payload: { status: nextStatus } });
    } catch (error) {
      setFailedStatus(nextStatus);
      setStatusError(
        error instanceof Error
          ? error.message
          : "Unable to update task status. Please try again.",
      );
    } finally {
      statusSubmittingRef.current = false;
    }
  }

  return (
    <li className="relative flex gap-3 px-4 py-3.5 transition-colors duration-200 ease-out hover:bg-foreground/[0.04] sm:gap-4 sm:px-5 sm:py-4">
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border",
          status.iconWrap,
        )}
        aria-hidden="true"
      >
        <StatusIcon className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3
              className={cn(
                "break-words text-sm font-medium leading-5",
                isDone
                  ? "text-muted-foreground line-through decoration-muted-foreground/60"
                  : "text-foreground",
              )}
            >
              {task.title}
            </h3>
            {task.description ? (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {task.description}
              </p>
            ) : null}
            <TaskRowTagChips task={task} />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {statusPending ? (
              <Loader2
                className="size-3.5 animate-spin text-muted-foreground"
                aria-hidden="true"
              />
            ) : null}
            <div className="relative inline-flex items-center">
              <span
                className={cn(
                  "pointer-events-none absolute left-2.5 size-1.5 rounded-full",
                  status.accent,
                )}
                aria-hidden="true"
              />
              <select
                aria-label={`Status for ${task.title}`}
                aria-busy={statusPending || undefined}
                value={task.status}
                disabled={statusPending}
                onChange={(event) => {
                  void changeStatus(event.target.value as TaskStatus);
                }}
                className={cn(
                  "h-7 cursor-pointer appearance-none rounded-full border py-1 pl-6 pr-7 text-[11px] font-medium leading-none transition-colors focus:border-primary/60 disabled:cursor-wait disabled:opacity-70",
                  status.badge,
                )}
              >
                {STATUS_ORDER.map((value) => (
                  <option key={value} value={value} className="bg-surface text-foreground">
                    {statusMeta[value].label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className={cn(
                  "pointer-events-none absolute right-2 size-3 opacity-80",
                  status.text,
                )}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-mono text-muted-foreground">
            <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
            {due ? (
              <>
                Due <span className="tabular-nums text-foreground/90">{due}</span>
              </>
            ) : (
              <span className="text-muted-foreground/70">No due date</span>
            )}
          </span>
          {task.project_id && projectTitle ? (
            <TaskProjectBadge projectId={task.project_id} title={projectTitle} />
          ) : null}
          <PriorityBadge priority={task.priority} />
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <EditTaskDialog task={task} />
            <DeleteTaskDialog task={task} onDeleted={onDeleted} />
          </div>
        </div>

        {statusError ? (
          <div
            role="alert"
            className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-destructive/30 bg-destructive-subtle px-2.5 py-1.5 text-2xs leading-relaxed text-accent-rose"
          >
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{statusError}</span>
            {failedStatus ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-2xs text-accent-rose hover:text-foreground"
                disabled={statusPending}
                onClick={() => {
                  void changeStatus(failedStatus);
                }}
              >
                Retry
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function TaskListSkeleton() {
  return (
    <div role="status" aria-label="Loading tasks" className="divide-y divide-border">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex gap-3 px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4"
        >
          <div className="size-8 shrink-0 animate-pulse rounded-lg bg-muted" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="h-3.5 w-1/2 max-w-64 animate-pulse rounded-sm bg-muted" />
              <div className="h-5 w-16 shrink-0 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-3 w-3/4 max-w-80 animate-pulse rounded-sm bg-muted/80" />
            <div className="flex gap-2">
              <div className="h-4 w-28 animate-pulse rounded-sm bg-muted" />
              <div className="h-4 w-14 animate-pulse rounded-full bg-muted" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function TaskListEmpty({
  filtered,
  onClearFilters,
}: {
  filtered: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center px-6 py-7 text-center">
      <span className="flex size-10 place-items-center rounded-lg border border-foreground/10 bg-muted/50 text-muted-foreground">
        {filtered ? (
          <Search className="size-5" aria-hidden="true" />
        ) : (
          <Inbox className="size-5" aria-hidden="true" />
        )}
      </span>
      <h3 className="mt-4 text-sm font-medium text-foreground">
        {filtered ? "No matching tasks" : "No tasks yet"}
      </h3>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {filtered
          ? "No tasks match your current search or filters. Try adjusting them or clear all filters."
          : "Your task list is empty. Tasks added to the workspace will appear here."}
      </p>
      {filtered ? (
        <Button variant="outline" size="sm" className="mt-3" onClick={onClearFilters}>
          Clear all filters
        </Button>
      ) : null}
    </div>
  );
}

function TaskListError({
  message,
  retrying,
  onRetry,
}: {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="flex min-h-44 flex-col items-center justify-center px-6 py-7 text-center">
      <span className="flex size-10 place-items-center rounded-lg border border-destructive/30 bg-destructive-subtle text-accent-rose">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-sm font-medium text-foreground">Unable to load tasks</h3>
      <p className="mt-1 max-w-xs break-words text-xs leading-relaxed text-muted-foreground">
        {message}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        disabled={retrying}
        onClick={onRetry}
      >
        <RefreshCw className={cn("size-3.5", retrying && "animate-spin")} aria-hidden="true" />
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}

function Pagination({
  page,
  pageSize,
  total,
  itemCount,
  totalPages,
  isFetching,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  itemCount: number;
  totalPages: number;
  isFetching: boolean;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) {
    return (
      <div className="border-t border-border bg-foreground/[0.02] px-4 py-2.5 font-mono text-[11px] text-muted-foreground sm:px-5">
        Showing {taskCountLabel(total)}
      </div>
    );
  }

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(start + itemCount - 1, total);

  return (
    <div className="flex flex-col gap-2.5 border-t border-border bg-foreground/[0.02] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
        Showing <span className="text-foreground/90">{start}–{end}</span> of {total} tasks
      </p>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <Button
          variant="outline"
          size="sm"
          aria-label="Previous page"
          disabled={page <= 1 || isFetching}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          Previous
        </Button>
        <span className="min-w-20 text-center font-mono text-[11px] tabular-nums text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          aria-label="Next page"
          disabled={page >= totalPages || isFetching}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function TasksPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "">("");
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "">("");
  const [projectFilter, setProjectFilter] = useState("");
  const [sortBy, setSortBy] = useState<TaskSortField>(DEFAULT_SORT_BY);
  const [sortOrder, setSortOrder] = useState<TaskSortOrder>(DEFAULT_SORT_ORDER);
  const [sortExplicit, setSortExplicit] = useState(false);
  const debounceTimerRef = useRef<number | null>(null);
  const committedSearchRef = useRef("");

  useEffect(
    () => () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    },
    [],
  );

  function cancelPendingSearch() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }

  function commitSearch(value: string) {
    const nextSearch = value.trim();
    if (nextSearch === committedSearchRef.current) {
      return;
    }
    committedSearchRef.current = nextSearch;
    setSearch(nextSearch);
    setPage(1);
  }

  function handleSearchChange(value: string) {
    setSearchInput(value);
    cancelPendingSearch();
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      commitSearch(value);
    }, SEARCH_DEBOUNCE_MS);
  }

  function handleClearSearch() {
    cancelPendingSearch();
    setSearchInput("");
    if (committedSearchRef.current !== "") {
      committedSearchRef.current = "";
      setSearch("");
      setPage(1);
    }
  }

  function clearAllFilters() {
    cancelPendingSearch();
    setSearchInput("");
    committedSearchRef.current = "";
    setSearch("");
    setStatusFilter("");
    setPriorityFilter("");
    setProjectFilter("");
    setSortBy(DEFAULT_SORT_BY);
    setSortOrder(DEFAULT_SORT_ORDER);
    setSortExplicit(false);
    setPage(1);
  }

  const queryParams: TaskListParams = {
    page,
    page_size: PAGE_SIZE,
    search: search || undefined,
    status: statusFilter || undefined,
    priority: priorityFilter || undefined,
    project_id: projectFilter || undefined,
    sort_by: sortExplicit ? sortBy : undefined,
    sort_order: sortExplicit ? sortOrder : undefined,
  };
  const { data, error, isError, isFetching, isPending, refetch } = useTasks(queryParams);
  const projectsQuery = useProjects(TASK_PROJECT_OPTIONS_PARAMS);
  const projectOptions = projectsQuery.data?.items ?? [];
  const projectTitleById = new Map(
    projectOptions.map((project) => [project.id, project.title]),
  );

  const total = data?.total ?? 0;
  const pageSize = data?.page_size ?? PAGE_SIZE;
  const currentPage = data?.page ?? page;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(pageSize, 1)));
  const itemCount = data?.items.length ?? 0;
  const pageOutOfRange =
    data !== undefined && data.items.length === 0 && total > 0 && currentPage > totalPages;
  const isDebouncing = searchInput.trim() !== search;
  const hasFilterCriteria =
    search !== "" || statusFilter !== "" || priorityFilter !== "" || projectFilter !== "";
  const hasActiveFilters = searchInput.trim() !== "" || hasFilterCriteria;
  const hasActiveControls = hasActiveFilters || sortExplicit;
  const showFilteredEmptyState =
    data !== undefined &&
    !pageOutOfRange &&
    data.items.length === 0 &&
    hasFilterCriteria;

  return (
    <div className="@container space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Tasks</h2>
            <LiveBadge />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Create, schedule, and track everything you need to do.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <TagManagementDialog />
          <CreateTaskDialog onCreated={() => setPage(1)} />
        </div>
      </header>

      <section
        aria-label="Task filters"
        className="surface p-3 sm:p-4"
      >
        <div className="grid grid-cols-2 gap-3 @min-[640px]:grid-cols-3 @min-[640px]:items-end @min-[900px]:grid-cols-5 @min-[1000px]:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,1fr))]">
          <div className="col-span-2 min-w-0 @min-[640px]:col-span-3 @min-[900px]:col-span-5 @min-[1000px]:col-span-1">
            <label
              htmlFor="tasks-search"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Search
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground"
                aria-hidden="true"
              />
              <input
                id="tasks-search"
                type="search"
                value={searchInput}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Search tasks..."
                autoComplete="off"
                className={cn(fieldInputClass, "pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none")}
              />
              {searchInput.length > 0 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-1.5 top-1/2 size-6 -translate-y-1/2"
                  aria-label="Clear search"
                  onClick={handleClearSearch}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="tasks-status-filter"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Status
            </label>
            <select
              id="tasks-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as TaskStatus | "");
                setPage(1);
              }}
              className={filterSelectClass}
            >
              <option value="">All statuses</option>
              {STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {statusMeta[status].label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="tasks-priority-filter"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Priority
            </label>
            <select
              id="tasks-priority-filter"
              value={priorityFilter}
              onChange={(event) => {
                setPriorityFilter(event.target.value as TaskPriority | "");
                setPage(1);
              }}
              className={filterSelectClass}
            >
              <option value="">All priorities</option>
              {PRIORITY_ORDER.map((priority) => (
                <option key={priority} value={priority}>
                  {priorityMeta[priority].label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 min-w-0 @min-[640px]:col-span-1">
            <label
              htmlFor="tasks-project-filter"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Project
            </label>
            <select
              id="tasks-project-filter"
              value={projectFilter}
              aria-busy={projectsQuery.isPending || undefined}
              onChange={(event) => {
                setProjectFilter(event.target.value);
                setPage(1);
              }}
              className={filterSelectClass}
            >
              <option value="">All projects</option>
              {projectOptions.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
            {projectsQuery.isError ? (
              <div
                role="alert"
                className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs leading-relaxed text-accent-rose"
              >
                <span className="break-words">Projects unavailable.</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-2xs text-accent-rose hover:text-foreground"
                  disabled={projectsQuery.isFetching}
                  onClick={() => {
                    void projectsQuery.refetch();
                  }}
                >
                  Retry
                </Button>
              </div>
            ) : null}
          </div>

          <div className="min-w-0">
            <label
              htmlFor="tasks-sort-by"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Sort by
            </label>
            <select
              id="tasks-sort-by"
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as TaskSortField);
                setSortExplicit(true);
                setPage(1);
              }}
              className={filterSelectClass}
            >
              {SORT_FIELD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="tasks-sort-order"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Direction
            </label>
            <select
              id="tasks-sort-order"
              value={sortOrder}
              onChange={(event) => {
                setSortOrder(event.target.value as TaskSortOrder);
                setSortExplicit(true);
                setPage(1);
              }}
              className={filterSelectClass}
            >
              {SORT_ORDER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveControls && !showFilteredEmptyState ? (
          <div className="mt-3 flex justify-end border-t border-border pt-2.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              onClick={clearAllFilters}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Clear all filters
            </Button>
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="tasks-list-heading"
        aria-busy={isDebouncing || isFetching ? true : undefined}
        className="surface overflow-hidden"
      >
        <header className="flex h-12 items-center justify-between gap-3 border-b border-border bg-foreground/[0.02] px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <ListTodo className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <h3 id="tasks-list-heading" className="truncate text-sm font-medium tracking-tight text-foreground">
              All tasks
            </h3>
          </div>
          {data ? (
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
              {taskCountLabel(data.total)}
            </span>
          ) : null}
        </header>

        {data ? (
          pageOutOfRange ? (
            <TaskListSkeleton />
          ) : data.items.length === 0 ? (
            <TaskListEmpty
              filtered={showFilteredEmptyState}
              onClearFilters={clearAllFilters}
            />
          ) : (
            <>
              <ul aria-label="Tasks" className="divide-y divide-border">
                {data.items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    projectTitle={
                      task.project_id ? projectTitleById.get(task.project_id) : undefined
                    }
                    onDeleted={() => {
                      if (itemCount === 1 && currentPage > 1) {
                        setPage(currentPage - 1);
                      }
                    }}
                  />
                ))}
              </ul>
              <Pagination
                page={currentPage}
                pageSize={pageSize}
                total={data.total}
                itemCount={itemCount}
                totalPages={totalPages}
                isFetching={isFetching}
                onPageChange={setPage}
              />
            </>
          )
        ) : isPending ? (
          <TaskListSkeleton />
        ) : isError ? (
          <TaskListError
            message={
              error instanceof Error
                ? error.message
                : "Something went wrong while loading your tasks."
            }
            retrying={isFetching}
            onRetry={() => {
              void refetch();
            }}
          />
        ) : null}
      </section>
    </div>
  );
}
