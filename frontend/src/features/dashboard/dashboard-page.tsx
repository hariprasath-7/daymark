import { type FormEvent, type ReactNode, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Code2,
  ListTodo,
  type LucideIcon,
  Plus,
  RotateCcw,
  Timer,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import {
  dailyFocusSummary,
  dailyLearningPercent,
  dsaProgress,
  initialTasks,
  learningPaths,
  quickLinks,
  todaySchedule,
  weeklyFocus,
  type BlockStatus,
  type DemoTask,
  type TaskPriority,
} from "./data";

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function DemoBadge() {
  return (
    <span className="inline-flex select-none items-center gap-1.5 rounded-full border border-border bg-muted px-2 py-0.5 font-mono text-2xs uppercase tracking-[0.08em] text-muted-foreground">
      <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
      Demo data
    </span>
  );
}

function Panel({
  title,
  meta,
  action,
  children,
  footer,
}: {
  title: string;
  meta?: string;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-card shadow-card">
      <header className="flex min-h-11 items-center justify-between gap-3 border-b border-border px-4 py-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>
          {meta ? (
            <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{meta}</span>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
      </header>
      {children}
      {footer ? <div className="border-t border-border px-4 py-2">{footer}</div> : null}
    </section>
  );
}

function Metric({
  label,
  value,
  hint,
  icon: Icon,
  children,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate font-mono text-2xs uppercase tracking-[0.09em] text-subtle-foreground">
          {label}
        </p>
        <Icon className="size-3.5 shrink-0 text-subtle-foreground" aria-hidden="true" />
      </div>
      <p className="mt-1.5 text-lg font-semibold leading-none tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-1.5 truncate text-2xs text-muted-foreground">{hint}</p>
      {children}
    </div>
  );
}

const priorityStyles: Record<TaskPriority, { dot: string; label: string }> = {
  high: { dot: "bg-destructive", label: "High" },
  medium: { dot: "bg-warning", label: "Medium" },
  low: { dot: "bg-info", label: "Low" },
};

function PriorityTag({ priority }: { priority: TaskPriority }) {
  const style = priorityStyles[priority];
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-2xs text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {style.label}
    </span>
  );
}

function AddTaskForm({
  onAdd,
  onCancel,
}: {
  onAdd: (title: string, priority: TaskPriority) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Enter a task title.");
      return;
    }
    onAdd(trimmed, priority);
  }

  return (
    <form onSubmit={submit} className="border-b border-border bg-muted/40 px-4 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          autoFocus
          aria-label="Task title"
          value={title}
          maxLength={120}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") onCancel();
          }}
          placeholder="What needs doing?"
          className="h-8 min-w-0 flex-1 rounded-md border border-input bg-surface px-2.5 text-[13px] text-foreground placeholder:text-subtle-foreground"
        />
        <div className="flex items-center gap-2">
          <select
            aria-label="Priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as TaskPriority)}
            className="h-8 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <Button type="submit" size="sm">
            Add
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-2xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function PrioritiesPanel({
  tasks,
  adding,
  onToggle,
  onAdd,
  onStartAdd,
  onCancelAdd,
  onReset,
}: {
  tasks: DemoTask[];
  adding: boolean;
  onToggle: (id: string) => void;
  onAdd: (title: string, priority: TaskPriority) => void;
  onStartAdd: () => void;
  onCancelAdd: () => void;
  onReset: () => void;
}) {
  const remaining = tasks.filter((task) => !task.done).length;

  return (
    <Panel
      title="Today's priorities"
      meta={`${remaining} remaining`}
      action={
        <>
          <Button variant="ghost" size="sm" onClick={onStartAdd}>
            <Plus className="size-3.5" aria-hidden="true" />
            New
          </Button>
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset
          </Button>
        </>
      }
      footer={
        <p className="text-2xs text-subtle-foreground">
          Demo state · changes stay in this browser tab and reset on reload
        </p>
      }
    >
      {adding ? (
        <AddTaskForm
          onAdd={(title, priority) => {
            onAdd(title, priority);
            onCancelAdd();
          }}
          onCancel={onCancelAdd}
        />
      ) : null}

      {remaining === 0 ? (
        <div className="px-4 py-12 text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-full bg-success-subtle">
            <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">All priorities cleared</p>
          <p className="mx-auto mt-1 max-w-64 text-xs leading-relaxed text-muted-foreground">
            {tasks.length} tasks completed for today. Add another or reset the demo.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-hover/60"
            >
              <input
                type="checkbox"
                checked={task.done}
                onChange={() => onToggle(task.id)}
                aria-label={`Mark ${task.title} as complete`}
                className="mt-[3px] size-4 shrink-0 cursor-pointer accent-primary"
              />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <p
                    className={cn(
                      "truncate text-[13px]",
                      task.done
                        ? "text-subtle-foreground line-through"
                        : "font-medium text-foreground",
                    )}
                  >
                    {task.title}
                  </p>
                  <PriorityTag priority={task.priority} />
                </div>
                <p className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
                  <span className="truncate">{task.project}</span>
                  {task.due ? (
                    <>
                      <span aria-hidden="true" className="text-subtle-foreground">
                        ·
                      </span>
                      <span className="shrink-0 tabular-nums">Due {task.due}</span>
                    </>
                  ) : null}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const statusStyles: Record<BlockStatus, { label: string; className: string; dot: string }> = {
  done: {
    label: "Done",
    className: "bg-success-subtle text-success",
    dot: "bg-success",
  },
  active: {
    label: "In progress",
    className: "bg-info-subtle text-info",
    dot: "bg-info",
  },
  upcoming: {
    label: "Upcoming",
    className: "bg-muted text-muted-foreground",
    dot: "bg-border-strong",
  },
};

function SchedulePanel() {
  return (
    <Panel
      title="Today's schedule"
      meta={`${todaySchedule.length} blocks`}
      action={
        <Link
          to="/timetable"
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Open timetable
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
      }
    >
      <ol className="px-4 py-2">
        {todaySchedule.map((block) => {
          const status = statusStyles[block.status];
          return (
            <li key={block.id} className="flex gap-3">
              <span className="w-10 shrink-0 pt-3 text-right font-mono text-2xs tabular-nums text-muted-foreground">
                {block.time}
              </span>
              <div className="min-w-0 flex-1 border-l border-border py-2.5 pl-4">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-foreground">
                    <span
                      className={cn("size-1.5 shrink-0 rounded-full", status.dot)}
                      aria-hidden="true"
                    />
                    <span className="truncate">{block.title}</span>
                  </p>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium",
                      status.className,
                    )}
                  >
                    {status.label}
                  </span>
                </div>
                <p className="mt-0.5 text-2xs text-muted-foreground">
                  {block.kind} · {block.duration}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${value}%` }} />
    </div>
  );
}

function LearningPanel() {
  const maxMinutes = Math.max(...weeklyFocus.map((entry) => entry.minutes), 1);

  return (
    <Panel
      title="Learning progress"
      action={
        <Link
          to="/learning"
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          View
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
      }
    >
      <div className="flex flex-col gap-3 px-4 py-3">
        {learningPaths.map((path) => (
          <div key={path.id}>
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-[13px] font-medium text-foreground">{path.name}</p>
              <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                {path.percent}%
              </span>
            </div>
            <div className="mt-1.5">
              <ProgressBar value={path.percent} label={`${path.name} progress`} />
            </div>
            <p className="mt-1 text-2xs text-subtle-foreground">{path.detail}</p>
          </div>
        ))}

        <div className="mt-1 border-t border-border pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
              <Code2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
              DSA practice
            </p>
            <span className="text-2xs tabular-nums text-muted-foreground">
              {dsaProgress.solved} / {dsaProgress.total}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
              Easy <span className="tabular-nums text-foreground">{dsaProgress.easy}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
              Medium <span className="tabular-nums text-foreground">{dsaProgress.medium}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-destructive" aria-hidden="true" />
              Hard <span className="tabular-nums text-foreground">{dsaProgress.hard}</span>
            </span>
          </div>
        </div>

        <div className="mt-1 border-t border-border pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
              <Timer className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Focus this week
            </p>
            <span className="text-2xs tabular-nums text-muted-foreground">6h 20m</span>
          </div>
          <div className="mt-2 flex h-14 items-end gap-1.5" aria-hidden="true">
            {weeklyFocus.map((day, index) => {
              const height = Math.max(6, Math.round((day.minutes / maxMinutes) * 100));
              return (
                <div key={index} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div className="flex h-11 w-full items-end">
                    <div
                      className={cn(
                        "w-full rounded-sm",
                        day.minutes === maxMinutes ? "bg-primary" : "bg-primary/25",
                      )}
                      style={{ height: `${height}%` }}
                    />
                  </div>
                  <span className="text-2xs text-subtle-foreground">{day.day}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
  );
}

function QuickAccessPanel() {
  return (
    <Panel title="Quick access">
      <ul className="flex flex-col gap-0.5 p-2">
        {quickLinks.map(({ label, to, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
              <ArrowUpRight
                className="ml-auto size-3.5 shrink-0 text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function DashboardPage() {
  const [tasks, setTasks] = useState<DemoTask[]>(initialTasks);
  const [addingTask, setAddingTask] = useState(false);

  const total = tasks.length;
  const completed = tasks.filter((task) => task.done).length;
  const remaining = total - completed;
  const completedPercent = total === 0 ? 0 : Math.round((completed / total) * 100);

  const now = new Date();
  const greeting = greetingForHour(now.getHours());
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(now);

  function toggleTask(id: string) {
    setTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    );
  }

  function addTask(title: string, priority: TaskPriority) {
    setTasks((current) => [
      {
        id: crypto.randomUUID(),
        title,
        project: "Inbox",
        priority,
        done: false,
      },
      ...current,
    ]);
  }

  function resetTasks() {
    setTasks(initialTasks.map((task) => ({ ...task })));
  }

  const overview =
    remaining === 0
      ? "Every priority is cleared. Nothing else is scheduled for today."
      : `${remaining} priorities left · ${dailyFocusSummary} focused today · ${dailyLearningPercent}% through your active path`;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-2xs uppercase tracking-[0.1em] text-subtle-foreground">
            {today}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">{greeting}</h2>
            <DemoBadge />
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{overview}</p>
        </div>

        <Button size="sm" onClick={() => setAddingTask(true)}>
          <Plus className="size-3.5" aria-hidden="true" />
          Add task
        </Button>
      </header>

      <section
        aria-label="Daily progress"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4"
      >
        <Metric
          label="Completed"
          value={`${completed} / ${total}`}
          hint={`${completedPercent}% of today`}
          icon={CheckCircle2}
        >
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${completedPercent}%` }}
            />
          </div>
        </Metric>
        <Metric
          label="Remaining"
          value={`${remaining}`}
          hint={remaining === 0 ? "All clear" : "priorities open"}
          icon={ListTodo}
        />
        <Metric label="Focus time" value={dailyFocusSummary} hint="Across 3 sessions" icon={Clock} />
        <Metric
          label="Learning"
          value={`${dailyLearningPercent}%`}
          hint="Backend engineering"
          icon={TrendingUp}
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <PrioritiesPanel
            tasks={tasks}
            adding={addingTask}
            onToggle={toggleTask}
            onAdd={addTask}
            onStartAdd={() => setAddingTask(true)}
            onCancelAdd={() => setAddingTask(false)}
            onReset={resetTasks}
          />
          <SchedulePanel />
        </div>

        <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <LearningPanel />
          <QuickAccessPanel />
        </div>
      </div>
    </div>
  );
}