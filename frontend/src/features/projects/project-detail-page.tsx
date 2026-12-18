import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Flag,
  FolderKanban,
  ListTodo,
  RefreshCw,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";

import { Button } from "../../components/ui/button";
import { Panel } from "../../components/ui/panel";
import { ApiError } from "../../lib/api";
import { cn } from "../../lib/utils";
import { DeleteProjectDialog } from "./delete-project-dialog";
import { EditProjectDialog } from "./edit-project-dialog";
import { useProject } from "./hooks";
import { ProjectLinkedTasks } from "./project-linked-tasks";
import { ProjectMilestonesPanel } from "./project-milestones";
import { ProjectRepoLink, ProjectStatusBadge, TechStackChips } from "./project-ui";
import { DEADLINE_TONE_CLASS, formatProjectDate, formatProjectDeadline } from "./project-format";

function BackToProjectsLink() {
  return (
    <Link
      to="/projects"
      className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      Back to projects
    </Link>
  );
}

function ProjectDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading project" className="space-y-5">
      <div className="h-4 w-32 animate-pulse rounded-sm bg-muted" aria-hidden="true" />
      <div className="surface p-5 md:p-6" aria-hidden="true">
        <div className="flex items-center justify-between gap-3">
          <div className="h-7 w-1/2 max-w-80 animate-pulse rounded-sm bg-muted" />
          <div className="h-6 w-24 animate-pulse rounded-md bg-muted" />
        </div>
        <div className="mt-3 space-y-2">
          <div className="h-3.5 w-full max-w-2xl animate-pulse rounded-sm bg-muted/80" />
          <div className="h-3.5 w-2/3 max-w-xl animate-pulse rounded-sm bg-muted/80" />
        </div>
        <div className="mt-4 flex gap-2">
          <div className="h-5 w-32 animate-pulse rounded-full bg-muted" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="surface h-72 animate-pulse" aria-hidden="true" />
        <div className="surface h-72 animate-pulse" aria-hidden="true" />
      </div>
    </div>
  );
}

export function ProjectDetailPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { data: project, error, isError, isFetching, isPending, refetch } = useProject(projectId);
  const notFound =
    error instanceof ApiError && (error.status === 404 || error.status === 422);

  if (isPending) {
    return <ProjectDetailSkeleton />;
  }

  if (isError) {
    return (
      <div className="space-y-5">
        <BackToProjectsLink />
        <div
          role="alert"
          className="surface flex flex-col items-center justify-center px-6 py-16 text-center"
        >
          <span
            className={cn(
              "flex size-10 place-items-center rounded-lg border",
              notFound
                ? "border-foreground/10 bg-muted/50 text-muted-foreground"
                : "border-destructive/30 bg-destructive-subtle text-accent-rose",
            )}
          >
            {notFound ? (
              <FolderKanban className="size-5" aria-hidden="true" />
            ) : (
              <AlertCircle className="size-5" aria-hidden="true" />
            )}
          </span>
          <h2 className="mt-4 text-sm font-medium text-foreground">
            {notFound ? "Project not found" : "Unable to load project"}
          </h2>
          <p className="mt-1 max-w-sm break-words text-xs leading-relaxed text-muted-foreground">
            {notFound
              ? "This project may have been deleted, or the link is incorrect."
              : error instanceof Error
                ? error.message
                : "Something went wrong while loading this project. Please try again."}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {!notFound ? (
              <Button
                variant="outline"
                size="sm"
                disabled={isFetching}
                onClick={() => {
                  void refetch();
                }}
              >
                <RefreshCw
                  className={cn("size-3.5", isFetching && "animate-spin")}
                  aria-hidden="true"
                />
                {isFetching ? "Retrying…" : "Retry"}
              </Button>
            ) : null}
            <Button size="sm" onClick={() => navigate("/projects")}>
              Back to projects
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return null;
  }

  const deadline = formatProjectDeadline(project.deadline, project.status);

  return (
    <div className="space-y-5">
      <BackToProjectsLink />

      <header className="surface p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 break-words text-2xl font-semibold tracking-tight text-foreground">
                {project.title}
              </h2>
              <ProjectStatusBadge status={project.status} className="mt-1" />
            </div>
            <p
              className={cn(
                "mt-2 max-w-3xl whitespace-pre-line break-words text-sm leading-relaxed",
                project.description ? "text-muted-foreground" : "text-muted-foreground/70 italic",
              )}
            >
              {project.description ?? "No description yet."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <EditProjectDialog project={project} triggerVariant="button" />
            <DeleteProjectDialog
              project={project}
              triggerVariant="button"
              onDeleted={() => navigate("/projects")}
            />
          </div>
        </div>

        <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 font-mono",
              DEADLINE_TONE_CLASS[deadline.tone],
            )}
          >
            <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
            {deadline.text}
            {deadline.detail ? (
              <span className="text-muted-foreground">· {deadline.detail}</span>
            ) : null}
          </span>
          <ProjectRepoLink repoUrl={project.repo_url} />
          <TechStackChips items={project.tech_stack} />
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <Panel title="Milestones" icon={Flag} className="min-w-0">
          <ProjectMilestonesPanel project={project} />
        </Panel>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Linked tasks" icon={ListTodo} className="min-w-0">
            <ProjectLinkedTasks
              projectId={project.id}
              projectTitle={project.title}
              variant="detail"
            />
          </Panel>

          <Panel title="Details" icon={FolderKanban} className="min-w-0">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="mt-0.5 font-mono text-foreground/90">
                  {formatProjectDate(project.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Updated</dt>
                <dd className="mt-0.5 font-mono text-foreground/90">
                  {formatProjectDate(project.updated_at)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Milestones</dt>
                <dd className="mt-0.5 font-mono text-foreground/90">
                  {project.milestones_completed}/{project.milestones_total} completed
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Progress</dt>
                <dd className="mt-0.5 font-mono text-foreground/90">
                  {project.progress_percent}%
                </dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}
