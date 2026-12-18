import { type FormEvent, type ReactNode, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Flag,
  GraduationCap,
  ListTodo,
  Plus,
  RotateCcw,
  Timer,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router";

import { Button } from "../../components/ui/button";
import { fieldInputClass, fieldSelectClass } from "../../components/ui/form-styles";
import { Panel } from "../../components/ui/panel";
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
import {
  AreaProgress,
  DifficultyBar,
  FocusVisual,
  GlowRing,
  Sparkline,
} from "./widgets";

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function DemoBadge() {
  return (
    <span className="inline-flex select-none items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2 py-[3px] font-mono text-[11px] font-medium leading-none text-warning">
      <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
      Demo data
    </span>
  );
}

function PriorityPill({ priority }: { priority: TaskPriority }) {
  const styles: Record<TaskPriority, string> = {
    high: "border-danger/30 bg-danger/10 text-danger",
    medium: "border-warning/30 bg-warning/10 text-warning",
    low: "border-info/30 bg-info/10 text-info",
  };
  const labels: Record<TaskPriority, string> = { high: "High", medium: "Medium", low: "Low" };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-[3px] text-[11px] font-medium capitalize leading-none",
        styles[priority],
      )}
    >
      <Flag className="size-3" aria-hidden="true" />
      {labels[priority]}
    </span>
  );
}

function DemoCheckCircle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onChange();
      }}
      className={cn(
        "mt-0.5 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition-all duration-200 ease-out focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:scale-90",
        checked
          ? "border-success bg-success text-background shadow-[0_0_10px_-2px_var(--success)]"
          : "border-foreground/25 bg-foreground/[0.03] hover:border-primary hover:bg-primary/15",
      )}
    >
      {checked ? <Check className="size-3 animate-check" strokeWidth={3.5} aria-hidden="true" /> : null}
    </button>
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
    <form onSubmit={submit} className="border-b border-border bg-foreground/[0.02] px-5 py-4">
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
          className={cn(fieldInputClass, "h-8 min-w-0 flex-1 px-2.5 text-[13px]")}
        />
        <div className="flex items-center gap-2">
          <select
            aria-label="Priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as TaskPriority)}
            className={cn(fieldSelectClass, "h-8 w-auto px-2 text-xs")}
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
        <p role="alert" className="mt-1.5 text-[11px] text-danger">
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
      icon={ListTodo}
      className="lg:col-span-5"
      bodyClassName="p-0 md:p-0"
      action={
        <>
          <span className="mr-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            {remaining} remaining
          </span>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onStartAdd}>
            <Plus className="size-3.5" aria-hidden="true" />
            New
          </Button>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onReset}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset
          </Button>
        </>
      }
      footer={
        <p className="text-[11px] text-muted-foreground">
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
        <div className="px-6 py-12 text-center">
          <span className="mx-auto flex size-10 items-center justify-center rounded-lg border border-success/30 bg-success/10">
            <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">All priorities cleared</p>
          <p className="mx-auto mt-1 max-w-64 text-xs leading-relaxed text-muted-foreground">
            {tasks.length} tasks completed for today. Add another or reset the demo.
          </p>
        </div>
      ) : (
        <ul>
          {tasks.map((task) => (
            <li key={task.id} className="border-b border-border last:border-b-0">
              <div className="flex items-start gap-3 px-5 py-3 transition-colors duration-200 ease-out hover:bg-foreground/[0.04]">
                <DemoCheckCircle
                  checked={task.done}
                  onChange={() => onToggle(task.id)}
                  label={`Mark ${task.title} as complete`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p
                      className={cn(
                        "min-w-0 break-words text-sm",
                        task.done
                          ? "text-muted-foreground line-through decoration-muted-foreground/60"
                          : "font-medium text-foreground",
                      )}
                    >
                      {task.title}
                    </p>
                    <PriorityPill priority={task.priority} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground">
                    <span className="truncate">{task.project}</span>
                    {task.due ? (
                      <>
                        <span aria-hidden="true" className="text-muted-foreground/50">
                          ·
                        </span>
                        <span className="shrink-0 tabular-nums">Due {task.due}</span>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const scheduleStyles: Record<BlockStatus, { card: string; dot: string; status: string; label: string }> = {
  done: {
    card: "border-foreground/10 bg-foreground/[0.025] text-muted-foreground opacity-60",
    dot: "bg-muted-foreground/50",
    status: "text-muted-foreground",
    label: "Done",
  },
  active: {
    card: "border-primary/40 bg-primary/12 text-foreground shadow-[0_0_24px_-12px_var(--primary)]",
    dot: "bg-primary shadow-[0_0_8px_0_var(--primary)]",
    status: "text-accent-purple-text",
    label: "In progress",
  },
  upcoming: {
    card: "border-foreground/10 border-t-foreground/[0.15] bg-foreground/[0.04] text-foreground/90",
    dot: "bg-info shadow-[0_0_8px_0_var(--info)]",
    status: "text-info",
    label: "Upcoming",
  },
};

function SchedulePanel() {
  return (
    <Panel
      title="Today's schedule"
      icon={CalendarDays}
      className="lg:col-span-4 lg:row-span-2"
      bodyClassName="p-0 md:p-0"
      action={
        <Link
          to="/timetable"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors duration-200 hover:text-foreground"
        >
          Open timetable
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      }
    >
      <ol className="space-y-3 px-5 py-5">
        {todaySchedule.map((block) => {
          const status = scheduleStyles[block.status];
          return (
            <li key={block.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2">
              <span className="pt-2.5 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                {block.time}
              </span>
              <div
                className={cn(
                  "relative rounded-lg border px-3.5 py-2.5 transition-all duration-200 ease-out hover:brightness-110",
                  status.card,
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <span className={cn("size-1.5 shrink-0 rounded-full", status.dot)} aria-hidden="true" />
                    <span className="truncate">{block.title}</span>
                  </p>
                  <span className={cn("shrink-0 font-mono text-[10px] font-medium", status.status)}>
                    {block.status === "active" ? "NOW" : status.label}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                  <span>{block.kind}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{block.time}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{block.duration}</span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}h ${String(rest).padStart(2, "0")}m`;
}

const focusWeekTotal = weeklyFocus.reduce((sum, day) => sum + day.minutes, 0);
const focusPercent = Math.min(
  100,
  Math.round((focusWeekTotal / Math.max(weeklyFocus.length * 60, 1)) * 100),
);
const maxFocusDay = Math.max(...weeklyFocus.map((day) => day.minutes), 1);

function FocusPanel() {
  return (
    <section
      className="surface relative flex min-w-0 flex-col overflow-hidden lg:col-span-3"
      aria-label="Focus timer"
    >
      <div className="ambient absolute inset-x-0 top-0 h-56" aria-hidden="true" />
      <header className="relative flex h-12 shrink-0 items-center gap-2 border-b border-border px-5">
        <Timer className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-sm font-medium tracking-tight text-foreground">Focus</h2>
        <span className="ml-auto font-mono text-[11px] text-muted-foreground">3 sessions</span>
      </header>
      <div className="relative flex flex-1 flex-col items-center justify-center px-5 py-7">
        <FocusVisual value={focusPercent}>
          <span className="font-mono text-3xl font-semibold tracking-tight text-foreground">
            {dailyFocusSummary}
          </span>
          <span className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Focus today
          </span>
        </FocusVisual>
      </div>
      <div className="relative border-t border-border px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">This week</h3>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {formatMinutes(focusWeekTotal)}
          </span>
        </div>
        <div className="mt-3 flex h-12 items-end gap-1.5" aria-hidden="true">
          {weeklyFocus.map((day, index) => {
            const height = Math.max(8, Math.round((day.minutes / maxFocusDay) * 100));
            return (
              <div key={index} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <div className="flex h-8 w-full items-end">
                  <span
                    className={cn(
                      "w-full rounded-sm transition-[height] duration-500 ease-out",
                      day.minutes === maxFocusDay ? "bg-primary shadow-[0_0_10px_-2px_var(--primary)]" : "bg-primary/25",
                    )}
                    style={{ height: `${height}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">{day.day}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const pathTints = [
  {
    wash: "from-primary/20",
    bar: "bg-primary text-primary",
    icon: "bg-primary/15 text-accent-purple-text",
  },
  {
    wash: "from-info/20",
    bar: "bg-info text-info",
    icon: "bg-info/15 text-info",
  },
  {
    wash: "from-success/20",
    bar: "bg-success text-success",
    icon: "bg-success/15 text-success",
  },
];

function LearningPanel() {
  return (
    <Panel
      title="Learning progress"
      icon={GraduationCap}
      className="lg:col-span-8"
      action={
        <Link
          to="/learning"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors duration-200 hover:text-foreground"
        >
          View
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      }
    >
      <div className="grid gap-4 md:grid-cols-3">
        {learningPaths.map((path, index) => {
          const tint = pathTints[index % pathTints.length] ?? pathTints[0]!;
          return (
            <article
              key={path.id}
              className="lift relative overflow-hidden rounded-lg border border-foreground/[0.07] border-t-foreground/[0.12] bg-foreground/[0.025] p-4"
            >
              <div
                className={cn(
                  "pointer-events-none absolute inset-x-0 top-0 h-20 bg-linear-to-b to-transparent",
                  tint.wash,
                )}
                aria-hidden="true"
              />
              <div className="relative">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg",
                        tint.icon,
                      )}
                    >
                      <GraduationCap className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                        {path.name}
                      </h3>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                        {path.detail}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-lg font-semibold tabular-nums text-foreground">
                    {path.percent}
                    <span className="text-xs text-muted-foreground">%</span>
                  </span>
                </div>
                <div className="mt-4">
                  <AreaProgress
                    value={path.percent}
                    label={`${path.name} progress`}
                    tone={tint.bar}
                    glow
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="mt-5 border-t border-border pt-5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
            <Code2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
            DSA practice
          </p>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {dsaProgress.solved} / {dsaProgress.total}
          </span>
        </div>
        <div className="mt-3 max-w-md">
          <DifficultyBar
            easy={dsaProgress.easy}
            medium={dsaProgress.medium}
            hard={dsaProgress.hard}
          />
        </div>
      </div>
    </Panel>
  );
}

function QuickAccessPanel() {
  return (
    <Panel title="Quick access" icon={TrendingUp} className="lg:col-span-4" bodyClassName="p-2 md:p-2">
      <ul className="flex flex-col gap-0.5">
        {quickLinks.map(({ label, to, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors duration-200 hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
              <ArrowRight
                className="ml-auto size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function KpiCard({
  label,
  icon: Icon,
  tone,
  children,
}: {
  label: string;
  icon: typeof Clock;
  tone: string;
  children: ReactNode;
}) {
  return (
    <div className="surface lift relative overflow-hidden p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className={cn("size-4 shrink-0", tone)} aria-hidden="true" />
      </div>
      {children}
    </div>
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
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted-foreground">{today}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <h2 className="text-3xl font-semibold tracking-tight text-foreground">{greeting}</h2>
            <DemoBadge />
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {overview}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/tasks"
            className="inline-flex h-8 items-center gap-2 rounded-md border border-foreground/10 border-t-foreground/20 bg-foreground/[0.03] px-3 text-xs font-medium text-foreground transition-[background-color,border-color] duration-200 hover:border-foreground/20 hover:bg-foreground/[0.07]"
          >
            <ListTodo className="size-3.5" aria-hidden="true" />
            Open tasks
          </Link>
          <Button size="sm" onClick={() => setAddingTask(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            Add task
          </Button>
        </div>
      </header>

      <div className="relative">
        <div className="ambient absolute -inset-x-6 -top-10 h-48" aria-hidden="true" />
        <section
          aria-label="Daily progress"
          role="region"
          className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <KpiCard label="Completed" icon={CheckCircle2} tone="text-success">
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {`${completed} / ${total}`}
                </p>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {completedPercent}% of today
                </p>
              </div>
              <GlowRing value={completedPercent} size={60} stroke={6} tone="success">
                {completedPercent}%
              </GlowRing>
            </div>
          </KpiCard>

          <KpiCard label="Remaining" icon={ListTodo} tone="text-info">
            <div className="mt-4">
              <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                {remaining}
              </p>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {remaining === 0 ? "All clear" : "priorities open"}
              </p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-info shadow-[0_0_10px_-1px_var(--info)] transition-[width] duration-500 ease-out"
                  style={{ width: `${completedPercent}%` }}
                />
              </div>
            </div>
          </KpiCard>

          <KpiCard label="Focus time" icon={Clock} tone="text-primary">
            <div className="mt-4 flex items-end justify-between gap-3">
              <div className="shrink-0">
                <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {dailyFocusSummary}
                </p>
                <p className="mt-1.5 text-[11px] text-muted-foreground">Across 3 sessions</p>
              </div>
              <div className="min-w-0 flex-1 pb-1 pl-2">
                <Sparkline values={weeklyFocus.map((day) => day.minutes)} />
                <p className="mt-1 text-right font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  This week
                </p>
              </div>
            </div>
          </KpiCard>

          <KpiCard label="Learning" icon={TrendingUp} tone="text-info">
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {`${dailyLearningPercent}%`}
                </p>
                <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
                  Backend engineering
                </p>
              </div>
              <GlowRing value={dailyLearningPercent} size={60} stroke={6} tone="info">
                {dailyLearningPercent}%
              </GlowRing>
            </div>
          </KpiCard>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <SchedulePanel />
        <PrioritiesPanel
          tasks={tasks}
          adding={addingTask}
          onToggle={toggleTask}
          onAdd={addTask}
          onStartAdd={() => setAddingTask(true)}
          onCancelAdd={() => setAddingTask(false)}
          onReset={resetTasks}
        />
        <FocusPanel />
        <LearningPanel />
        <QuickAccessPanel />
      </div>
    </div>
  );
}
