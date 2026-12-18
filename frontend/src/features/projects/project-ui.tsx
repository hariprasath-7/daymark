import { GitBranch } from "lucide-react";

import { cn } from "../../lib/utils";
import type { ProjectStatus } from "./api";
import { PROJECT_STATUS_LABELS } from "./project-format";

const STATUS_CLASSES: Record<ProjectStatus, string> = {
  planning: "border-warning/30 bg-warning/10 text-warning",
  active: "border-primary/30 bg-primary/10 text-accent-purple-text",
  shipped: "border-success/30 bg-success/10 text-success",
};

export function ProjectStatusBadge({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none",
        STATUS_CLASSES[status],
        className,
      )}
    >
      {PROJECT_STATUS_LABELS[status]}
    </span>
  );
}

export function ProgressBar({
  value,
  label,
  className,
  tone,
}: {
  value: number;
  label: string;
  className?: string;
  tone?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const fillTone = tone ?? (clamped === 100 ? "bg-success" : "bg-primary");

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.07]",
        className,
      )}
    >
      <div
        className={cn(
          "relative h-full rounded-full transition-all duration-500 ease-out",
          fillTone,
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function TechStackChips({
  items,
  label = "Tech stack",
  className,
}: {
  items: string[];
  label?: string;
  className?: string;
}) {
  if (items.length === 0) return null;

  return (
    <ul aria-label={label} className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      {items.map((item, index) => (
        <li
          key={`${item}-${index}`}
          className="inline-flex max-w-full items-center rounded-full border border-foreground/10 bg-foreground/[0.04] px-2 py-[3px] text-[11px] font-medium leading-none text-muted-foreground"
        >
          <span className="min-w-0 break-words">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function repoLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${host}${path}`;
  } catch {
    return url;
  }
}

export function ProjectRepoLink({
  repoUrl,
  className,
}: {
  repoUrl: string | null;
  className?: string;
}) {
  if (!repoUrl) return null;

  return (
    <a
      href={repoUrl}
      target="_blank"
      rel="noreferrer"
      title={repoUrl}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-foreground/10 bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-foreground transition-colors hover:border-primary/50 hover:text-accent-purple-text",
        className,
      )}
    >
      <GitBranch className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{repoLabel(repoUrl)}</span>
    </a>
  );
}
