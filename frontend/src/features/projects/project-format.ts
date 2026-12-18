import type { ProjectStatus } from "./api";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "Planning",
  active: "Active",
  shipped: "Shipped",
};

export type DeadlineTone = "muted" | "warning" | "danger" | "success";

export interface DeadlineDisplay {
  text: string;
  detail: string | null;
  tone: DeadlineTone;
}

export const DEADLINE_TONE_CLASS: Record<DeadlineTone, string> = {
  muted: "text-muted-foreground",
  warning: "text-warning",
  danger: "text-danger",
  success: "text-success",
};

function formatDateOnly(deadline: string): string {
  const [year, month, day] = deadline.split("-").map(Number);
  if (!year || !month || !day) return deadline;

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatProjectDeadline(
  deadline: string | null,
  status: ProjectStatus,
  now: Date = new Date(),
): DeadlineDisplay {
  if (!deadline) {
    return {
      text: status === "shipped" ? "Shipped" : "No deadline",
      detail: null,
      tone: status === "shipped" ? "success" : "muted",
    };
  }

  const dateLabel = formatDateOnly(deadline);
  const [year, month, day] = deadline.split("-").map(Number);
  const dueUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((dueUtc - todayUtc) / 86_400_000);

  if (status === "shipped") {
    return { text: `Shipped · ${dateLabel}`, detail: null, tone: "success" };
  }
  if (days < 0) {
    const overdueDays = Math.abs(days);
    return {
      text: `Overdue · ${dateLabel}`,
      detail: `${overdueDays}d overdue`,
      tone: "danger",
    };
  }
  if (days === 0) {
    return { text: `Due today · ${dateLabel}`, detail: "0d left", tone: "warning" };
  }
  return {
    text: `Due ${dateLabel}`,
    detail: `${days}d left`,
    tone: days <= 3 ? "warning" : "muted",
  };
}

export function formatProjectDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}
