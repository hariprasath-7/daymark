import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "../../components/ui/button";
import { fieldInputClass, fieldSelectClass } from "../../components/ui/form-styles";
import { cn } from "../../lib/utils";
import type {
  ProjectListParams,
  ProjectSortField,
  ProjectSortOrder,
  ProjectStatus,
} from "./api";
import { CreateProjectDialog } from "./create-project-dialog";
import { useProjects } from "./hooks";
import { ProjectCard } from "./project-card";
import { PROJECT_STATUS_LABELS } from "./project-format";

const PAGE_SIZE = 9;
const SEARCH_DEBOUNCE_MS = 300;
const STATUS_ORDER: ProjectStatus[] = ["planning", "active", "shipped"];
const DEFAULT_SORT_BY: ProjectSortField = "created_at";
const DEFAULT_SORT_ORDER: ProjectSortOrder = "desc";
const SORT_FIELD_OPTIONS: { value: ProjectSortField; label: string }[] = [
  { value: "created_at", label: "Created date" },
  { value: "updated_at", label: "Updated date" },
  { value: "title", label: "Title" },
  { value: "status", label: "Status" },
  { value: "deadline", label: "Deadline" },
];
const SORT_ORDER_OPTIONS: { value: ProjectSortOrder; label: string }[] = [
  { value: "asc", label: "Ascending" },
  { value: "desc", label: "Descending" },
];

const filterSelectClass = cn(fieldSelectClass, "h-9 text-xs");

function projectCountLabel(total: number): string {
  return `${total} ${total === 1 ? "project" : "projects"}`;
}

function LiveBadge() {
  return (
    <span className="inline-flex select-none items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-2 py-[3px] font-mono text-[11px] font-medium leading-none text-info">
      <span
        className="size-1.5 rounded-full bg-info shadow-[0_0_8px_0_var(--info)]"
        aria-hidden="true"
      />
      Live data
    </span>
  );
}

function ProjectGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading projects"
      className="grid grid-cols-1 gap-5 @min-[552px]:grid-cols-2 @min-[800px]:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} aria-hidden="true" className="surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-1/2 animate-pulse rounded-sm bg-muted" />
            <div className="h-5 w-16 animate-pulse rounded-md bg-muted" />
          </div>
          <div className="mt-3 space-y-2">
            <div className="h-3 w-full animate-pulse rounded-sm bg-muted/80" />
            <div className="h-3 w-3/4 animate-pulse rounded-sm bg-muted/80" />
          </div>
          <div className="mt-4 flex gap-1.5">
            <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="mt-5 h-1.5 w-full animate-pulse rounded-full bg-muted" />
          <div className="mt-4 space-y-2">
            <div className="h-4 w-2/3 animate-pulse rounded-sm bg-muted/80" />
            <div className="h-4 w-1/2 animate-pulse rounded-sm bg-muted/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProjectListEmpty({
  filtered,
  onClearFilters,
}: {
  filtered: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="surface flex min-h-44 flex-col items-center justify-center px-6 py-7 text-center">
      <span className="flex size-10 place-items-center rounded-lg border border-foreground/10 bg-muted/50 text-muted-foreground">
        {filtered ? (
          <Search className="size-5" aria-hidden="true" />
        ) : (
          <FolderKanban className="size-5" aria-hidden="true" />
        )}
      </span>
      <h3 className="mt-4 text-sm font-medium text-foreground">
        {filtered ? "No matching projects" : "No projects yet"}
      </h3>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {filtered
          ? "No projects match your current search or filters. Try adjusting them or clear all filters."
          : "Create a project to track milestones, deadlines and linked tasks in one place."}
      </p>
      {filtered ? (
        <Button variant="outline" size="sm" className="mt-3" onClick={onClearFilters}>
          Clear all filters
        </Button>
      ) : (
        <CreateProjectDialog triggerLabel="Create your first project" onCreated={onClearFilters} />
      )}
    </div>
  );
}

function ProjectListError({
  message,
  retrying,
  onRetry,
}: {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="surface flex min-h-44 flex-col items-center justify-center px-6 py-7 text-center"
    >
      <span className="flex size-10 place-items-center rounded-lg border border-destructive/30 bg-destructive-subtle text-accent-rose">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-sm font-medium text-foreground">Unable to load projects</h3>
      <p className="mt-1 max-w-xs break-words text-xs leading-relaxed text-muted-foreground">
        {message}
      </p>
      <Button variant="outline" size="sm" className="mt-3" disabled={retrying} onClick={onRetry}>
        <RefreshCw className={cn("size-3.5", retrying && "animate-spin")} aria-hidden="true" />
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}

function ProjectPagination({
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
      <p className="font-mono text-[11px] text-muted-foreground">
        Showing {projectCountLabel(total)}
      </p>
    );
  }

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(start + itemCount - 1, total);

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
        Showing{" "}
        <span className="text-foreground/90">
          {start}–{end}
        </span>{" "}
        of {total} projects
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

export function ProjectsPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "">("");
  const [sortBy, setSortBy] = useState<ProjectSortField>(DEFAULT_SORT_BY);
  const [sortOrder, setSortOrder] = useState<ProjectSortOrder>(DEFAULT_SORT_ORDER);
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
    setSortBy(DEFAULT_SORT_BY);
    setSortOrder(DEFAULT_SORT_ORDER);
    setSortExplicit(false);
    setPage(1);
  }

  const queryParams: ProjectListParams = {
    page,
    page_size: PAGE_SIZE,
    search: search || undefined,
    status: statusFilter || undefined,
    sort_by: sortExplicit ? sortBy : undefined,
    sort_order: sortExplicit ? sortOrder : undefined,
  };
  const { data, error, isError, isFetching, isPending, refetch } = useProjects(queryParams);

  const total = data?.total ?? 0;
  const pageSize = data?.page_size ?? PAGE_SIZE;
  const currentPage = data?.page ?? page;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(pageSize, 1)));
  const itemCount = data?.items.length ?? 0;
  const pageOutOfRange = data !== undefined && data.items.length === 0 && total > 0 && currentPage > totalPages;

  const hasFilterCriteria = search !== "" || statusFilter !== "";
  const hasActiveFilters = searchInput.trim() !== "" || hasFilterCriteria;
  const hasActiveControls = hasActiveFilters || sortExplicit;
  const showFilteredEmptyState =
    data !== undefined && !pageOutOfRange && data.items.length === 0 && hasFilterCriteria;

  return (
    <div className="@container space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Projects</h2>
            <LiveBadge />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Track side projects with milestones, deadlines and linked development tasks.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <CreateProjectDialog onCreated={() => setPage(1)} />
        </div>
      </header>

      <section aria-label="Project filters" className="surface p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:items-end xl:grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 min-w-0 md:col-span-3 xl:col-span-1">
            <label
              htmlFor="projects-search"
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
                id="projects-search"
                type="search"
                value={searchInput}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Search projects..."
                autoComplete="off"
                className={cn(
                  fieldInputClass,
                  "pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none",
                )}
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
              htmlFor="projects-status-filter"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Status
            </label>
            <select
              id="projects-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as ProjectStatus | "");
                setPage(1);
              }}
              className={filterSelectClass}
            >
              <option value="">All statuses</option>
              {STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="projects-sort-by"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Sort by
            </label>
            <select
              id="projects-sort-by"
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as ProjectSortField);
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

          <div className="col-span-2 min-w-0 md:col-span-1">
            <label
              htmlFor="projects-sort-order"
              className="mb-1.5 block text-[11px] font-medium text-muted-foreground"
            >
              Sort order
            </label>
            <select
              id="projects-sort-order"
              value={sortOrder}
              onChange={(event) => {
                setSortOrder(event.target.value as ProjectSortOrder);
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

        {isFetching && !isPending && data !== undefined ? (
          <p className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            Updating projects…
          </p>
        ) : null}
      </section>

      {isPending ? (
        <ProjectGridSkeleton />
      ) : isError ? (
        <ProjectListError
          message={
            error instanceof Error ? error.message : "Unable to load projects. Please try again."
          }
          retrying={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : pageOutOfRange ? (
        <div className="surface flex flex-col items-center justify-center px-6 py-14 text-center">
          <h3 className="text-sm font-medium text-foreground">This page is out of range</h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            The project list changed. Return to the first page to see the current projects.
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setPage(1)}>
            Back to first page
          </Button>
        </div>
      ) : showFilteredEmptyState || (data !== undefined && data.items.length === 0) ? (
        <ProjectListEmpty filtered={showFilteredEmptyState} onClearFilters={clearAllFilters} />
      ) : data !== undefined ? (
        <>
          <ul
            aria-label="Projects"
            className="grid grid-cols-1 gap-5 @min-[552px]:grid-cols-2 @min-[800px]:grid-cols-3"
          >
            {data.items.map((project) => (
              <li key={project.id} className="min-w-0">
                <ProjectCard project={project} />
              </li>
            ))}
            <li className="min-w-0">
              <CreateProjectDialog
                triggerVariant="tile"
                triggerLabel="New project"
                onCreated={() => setPage(1)}
              />
            </li>
          </ul>
          <ProjectPagination
            page={currentPage}
            pageSize={pageSize}
            total={total}
            itemCount={itemCount}
            totalPages={totalPages}
            isFetching={isFetching}
            onPageChange={setPage}
          />
        </>
      ) : (
        <ProjectGridSkeleton />
      )}
    </div>
  );
}
