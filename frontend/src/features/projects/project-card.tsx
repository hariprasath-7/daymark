import { ArrowUpRight, CalendarClock } from "lucide-react";
import { Link } from "react-router";

import { buttonVariants } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { Project } from "./api";
import { DeleteProjectDialog } from "./delete-project-dialog";
import { EditProjectDialog } from "./edit-project-dialog";
import { ProjectLinkedTasks } from "./project-linked-tasks";
import { ProjectCardMilestones } from "./project-milestones";
import { ProjectRepoLink, ProjectStatusBadge, TechStackChips } from "./project-ui";
import { DEADLINE_TONE_CLASS, formatProjectDeadline } from "./project-format";

export function ProjectCard({ project }: { project: Project }) {
  const deadline = formatProjectDeadline(project.deadline, project.status);
  const hasLinks = Boolean(project.repo_url) || project.tech_stack.length > 0;

  return (
    <article className="surface flex h-full min-w-0 flex-col lift">
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-[15px] font-semibold leading-5 tracking-tight text-foreground">
            <Link
              to={`/projects/${project.id}`}
              className="break-words transition-colors hover:text-accent-purple-text focus-visible:outline-none"
            >
              {project.title}
            </Link>
          </h3>
          <ProjectStatusBadge status={project.status} />
        </div>

        <p
          className={cn(
            "mt-1.5 line-clamp-2 min-h-10 text-[13px] leading-snug",
            project.description ? "text-muted-foreground" : "text-muted-foreground/70 italic",
          )}
        >
          {project.description ?? "No description yet."}
        </p>

        {hasLinks ? (
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-1.5">
            <ProjectRepoLink repoUrl={project.repo_url} />
            <TechStackChips items={project.tech_stack} />
          </div>
        ) : null}
      </div>

      <ProjectCardMilestones project={project} />

      <ProjectLinkedTasks projectId={project.id} projectTitle={project.title} variant="card" />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs">
        <span
          className={cn(
            "inline-flex min-w-0 items-center gap-1.5 font-mono",
            DEADLINE_TONE_CLASS[deadline.tone],
          )}
        >
          <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{deadline.text}</span>
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          {deadline.detail ? (
            <span
              className={cn(
                "mr-1 font-mono text-[11px]",
                DEADLINE_TONE_CLASS[deadline.tone],
              )}
            >
              {deadline.detail}
            </span>
          ) : null}
          <EditProjectDialog project={project} />
          <DeleteProjectDialog project={project} />
          <Link
            to={`/projects/${project.id}`}
            aria-label={`Open project ${project.title}`}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "size-7 text-muted-foreground hover:text-foreground",
            )}
          >
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
