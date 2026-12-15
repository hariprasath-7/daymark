import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { addDays, format } from "date-fns";
import { ArrowRight, CalendarDays, CheckCircle2, Clock, Code2, Flame, GraduationCap, ListTodo, Play, Plus, RotateCcw, Target, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TaskDrawer } from "@/components/daymark/task-drawer";
import { TaskRow } from "@/components/daymark/task-row";
import { Bar, EmptyState, Panel } from "@/components/daymark/ui";
import { DifficultyBar, FlameMatrix, FocusRing, GlowRing, Sparkline } from "@/components/daymark/widgets";
import { blockTypeMeta, pathProgress } from "@/lib/data";
import { formatHour, useHour, useNowMinutes, useToday, weekdayIndex } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — DAYMARK" },
      { name: "description", content: "Today's schedule, priority tasks, learning progress and habits at a glance." },
      { property: "og:title", content: "Dashboard — DAYMARK" },
      { property: "og:description", content: "Today's schedule, priority tasks, learning progress and habits at a glance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const priorityRank = { high: 0, medium: 1, low: 2 } as const;
const focusTrend = [2.5, 3.2, 2.1, 3.8, 3.1, 4.2];

const pathTints = [
  { wash: "from-primary/20", bar: "bg-primary text-primary", pill: "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20", icon: "bg-primary/15 text-primary" },
  { wash: "from-info/20", bar: "bg-info text-info", pill: "border-info/30 bg-info/10 text-info hover:bg-info/20", icon: "bg-info/15 text-info" },
  { wash: "from-success/20", bar: "bg-success text-success", pill: "border-success/30 bg-success/10 text-success hover:bg-success/20", icon: "bg-success/15 text-success" },
];

function NowLine({ label }: { label: string }) {
  return (
    <div className="relative flex items-center" aria-label={`Current time ${label}`}>
      <span className="w-16 pr-3 text-right font-mono text-[10px] font-medium text-danger">{label}</span>
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-danger shadow-[0_0_10px_1px_var(--danger)]" />
      </span>
      <span className="h-px flex-1 bg-linear-to-r from-danger to-transparent shadow-[0_0_8px_0_var(--danger)]" />
    </div>
  );
}

function KpiCard({ label, icon: Icon, tone, children }: { label: string; icon: typeof Clock; tone: string; children: React.ReactNode }) {
  return (
    <div className="surface lift relative overflow-hidden p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className={cn("size-4 shrink-0", tone)} />
      </div>
      {children}
    </div>
  );
}

function Metric({ value, suffix }: { value: string; suffix: string }) {
  return (
    <p className="font-mono text-3xl font-semibold tracking-tight">
      {value}
      <span className="ml-1.5 text-sm font-normal text-muted-foreground">{suffix}</span>
    </p>
  );
}

function Dashboard() {
  const { tasks, blocks, habits, problems, paths, sessions, toggleHabit, setQuickAdd, startTimer } = useStore();
  const today = useToday();
  const hour = useHour();
  const nowMin = useNowMinutes();
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);

  const greeting = hour < 0 ? "Welcome back" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayTasks = tasks.filter((t) => t.due <= 0);
  const doneToday = todayTasks.filter((t) => t.status === "done").length;
  const donePct = todayTasks.length ? Math.round((doneToday / todayTasks.length) * 100) : 0;
  const focusSessions = sessions.filter((s) => s.kind === "focus");
  const focusHours = focusSessions.reduce((a, s) => a + s.minutes, 0) / 60;
  const solved = problems.filter((p) => p.status === "solved");
  const leetcode = habits.find((h) => h.id === "h1");
  const schedule = blocks.filter((b) => b.day === weekdayIndex(today)).sort((a, b) => a.start - b.start);
  const priorityTasks = tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => a.due - b.due || priorityRank[a.priority] - priorityRank[b.priority])
    .slice(0, 6);
  const revisionQueue = problems.filter((p) => p.status === "revision").slice(0, 3);
  const now = nowMin / 60;
  const nowLabel = nowMin < 0 ? "" : formatHour(Math.floor(now) + Math.round((now % 1) * 60) / 60).replace(" ", "\u00a0");
  const nowIndex = nowMin < 0 ? -1 : schedule.findIndex((b) => b.start + b.duration > now);
  const dayLetters = Array.from({ length: 7 }, (_, i) => format(addDays(today, i - 6), "EEEEE"));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted-foreground">{format(today, "EEEE, MMMM d, yyyy")}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight">{greeting}, Hari</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="bg-foreground/[0.03] transition-all duration-200 ease-out" onClick={() => setQuickAdd("task")}>
            <Plus /> Task
          </Button>
          <Button variant="outline" size="sm" className="bg-foreground/[0.03] transition-all duration-200 ease-out" onClick={() => setQuickAdd("problem")}>
            <Plus /> Log Problem
          </Button>
          <Button
            size="sm"
            className="shadow-[0_0_20px_-6px_var(--primary),inset_0_1px_0_0_oklch(1_0_0/0.25)] transition-all duration-200 ease-out hover:brightness-110"
            onClick={() => {
              startTimer();
              void navigate({ to: "/focus" });
            }}
          >
            <Play /> Start Focus
          </Button>
        </div>
      </div>

      <div className="relative">
        <div className="ambient absolute -inset-x-6 -top-10 h-48" />
        <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5 xl:grid-cols-4">
          <KpiCard label="Tasks completed today" icon={CheckCircle2} tone="text-success">
            <div className="mt-4 flex items-center justify-between gap-3">
              <div>
                <Metric value={`${doneToday}`} suffix={`/ ${todayTasks.length}`} />
                <p className="mt-1.5 text-[11px] text-muted-foreground">{todayTasks.length - doneToday} left for today</p>
              </div>
              <GlowRing value={donePct} size={60} stroke={6}>{donePct}%</GlowRing>
            </div>
          </KpiCard>
          <KpiCard label="Focus / study hours" icon={Clock} tone="text-primary">
            <div className="mt-4 flex items-end justify-between gap-3">
              <div className="shrink-0">
                <Metric value={focusHours.toFixed(1)} suffix="h" />
                <p className="mt-1.5 text-[11px] text-muted-foreground">{focusSessions.length} sessions · goal 4h</p>
              </div>
              <div className="min-w-0 flex-1 pb-1 pl-2">
                <Sparkline values={[...focusTrend, focusHours]} />
                <p className="mt-1 text-right font-mono text-[9px] uppercase tracking-wider text-muted-foreground">7 days</p>
              </div>
            </div>
          </KpiCard>
          <KpiCard label="Active streak" icon={Flame} tone="text-warning">
            <div className="mt-4">
              <Metric value={`${leetcode?.streak ?? 0}`} suffix="days" />
              <div className="mt-3">
                <FlameMatrix week={leetcode?.week ?? []} labels={dayLetters} />
              </div>
            </div>
          </KpiCard>
          <KpiCard label="DSA problems solved" icon={Code2} tone="text-info">
            <div className="mt-4">
              <Metric value={`${solved.length}`} suffix={`/ ${problems.length}`} />
              <div className="mt-4">
                <DifficultyBar
                  easy={solved.filter((p) => p.difficulty === "Easy").length}
                  medium={solved.filter((p) => p.difficulty === "Medium").length}
                  hard={solved.filter((p) => p.difficulty === "Hard").length}
                />
              </div>
            </div>
          </KpiCard>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Panel
          title="Today's schedule"
          icon={CalendarDays}
          className="lg:col-span-4 lg:row-span-2"
          bodyClassName="p-0 md:p-0"
          action={
            <Link to="/timetable" className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors duration-200 hover:text-foreground">
              Week <ArrowRight className="size-3" />
            </Link>
          }
        >
          {schedule.length === 0 ? (
            <EmptyState icon={CalendarDays} title="Nothing scheduled" description="Drag tasks into your timetable to plan the day." />
          ) : (
            <ol className="space-y-3 py-5 pr-5">
              {schedule.map((b, i) => {
                const meta = blockTypeMeta[b.type];
                const active = nowMin >= 0 && now >= b.start && now < b.start + b.duration;
                const past = nowMin >= 0 && now >= b.start + b.duration;
                return (
                  <li key={b.id} className="space-y-3">
                    {i === nowIndex && !active ? <NowLine label={nowLabel} /> : null}
                    <div className="grid grid-cols-[4rem_minmax(0,1fr)]">
                      <div className="pr-3 pt-2.5 text-right font-mono text-[11px] text-muted-foreground">{formatHour(b.start)}</div>
                      <div className={cn("relative rounded-lg border px-3.5 py-2.5 transition-all duration-200 ease-out hover:brightness-125", meta.className, past && "opacity-50")}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-medium">{b.title}</p>
                          {active ? (
                            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-danger/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-danger">
                              <span className="size-1.5 animate-pulse rounded-full bg-danger" /> NOW
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 truncate text-[11px] text-muted-foreground">
                          {meta.label} · <span className="font-mono">{formatHour(b.start)} – {formatHour(b.start + b.duration)}</span>
                        </p>
                        {active ? (
                          <span
                            className="pointer-events-none absolute -left-1 right-0 h-px bg-linear-to-r from-danger to-transparent shadow-[0_0_8px_0_var(--danger)]"
                            style={{ top: `${((now - b.start) / b.duration) * 100}%` }}
                          >
                            <span className="absolute -left-1 -top-[3px] size-[7px] animate-pulse rounded-full bg-danger shadow-[0_0_10px_1px_var(--danger)]" />
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
              {nowIndex === -1 && nowMin >= 0 ? (
                <li>
                  <NowLine label={nowLabel} />
                </li>
              ) : null}
            </ol>
          )}
        </Panel>

        <Panel
          title="Priority tasks & deadlines"
          icon={ListTodo}
          className="lg:col-span-5"
          bodyClassName="p-0 md:p-0"
          action={
            <Link to="/tasks" className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors duration-200 hover:text-foreground">
              All tasks <ArrowRight className="size-3" />
            </Link>
          }
        >
          {priorityTasks.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="All clear" description="No open tasks. Add one to keep the momentum going." />
          ) : (
            <ul>
              {priorityTasks.map((t) => (
                <TaskRow key={t.id} task={t} compact onOpen={setOpenId} />
              ))}
            </ul>
          )}
        </Panel>

        <section className="surface relative flex flex-col overflow-hidden lg:col-span-3" aria-label="Focus timer">
          <div className="ambient absolute inset-x-0 top-0 h-56" />
          <header className="relative flex h-12 shrink-0 items-center gap-2 border-b px-5">
            <Timer className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-medium tracking-tight">Focus</h2>
            <span className="ml-auto font-mono text-[11px] text-muted-foreground">{focusSessions.length} today</span>
          </header>
          <div className="relative flex flex-1 flex-col items-center justify-center px-5 py-7">
            <FocusRing size={184} />
          </div>
          <div className="relative border-t px-5 py-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-muted-foreground">Revision queue</h3>
              <Link to="/dsa" search={{ status: "revision" }} className="text-[11px] text-muted-foreground transition-colors duration-200 hover:text-foreground">
                View all
              </Link>
            </div>
            <ul className="mt-2.5 space-y-2">
              {revisionQueue.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-[13px]">
                  <RotateCcw className="size-3.5 shrink-0 text-warning" />
                  <span className="font-mono text-[11px] text-muted-foreground">{p.number}</span>
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                </li>
              ))}
              {revisionQueue.length === 0 ? <li className="text-xs text-muted-foreground">Nothing due — you're caught up.</li> : null}
            </ul>
          </div>
        </section>

        <Panel
          title="Goals & habits"
          icon={Target}
          className="lg:col-span-8"
          action={<span className="font-mono text-[11px] text-muted-foreground">{habits.filter((h) => h.week[6]).length}/{habits.length} today</span>}
        >
          <div className="flex flex-wrap gap-2">
            {habits.map((h) => {
              const done = h.week[6] ?? false;
              return (
                <button
                  key={h.id}
                  type="button"
                  aria-pressed={done}
                  onClick={() => toggleHabit(h.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border py-1.5 pl-2.5 pr-3 text-sm transition-all duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]",
                    done
                      ? "border-success/40 bg-success/10 text-foreground shadow-[0_0_16px_-6px_var(--success)]"
                      : "border-foreground/10 bg-foreground/[0.03] text-muted-foreground hover:border-primary/50 hover:text-foreground",
                  )}
                >
                  <span aria-hidden>{h.emoji}</span>
                  <span className={cn(done && "line-through decoration-success/60")}>{h.name}</span>
                  <span className={cn("inline-flex items-center gap-0.5 font-mono text-[11px]", done ? "text-success" : "text-muted-foreground")}>
                    <Flame className="size-3" />
                    {h.streak}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-6 grid gap-5 border-t pt-5 sm:grid-cols-3">
            {[
              { label: "Finish NeetCode 150", value: 43, meta: "65 / 150 problems" },
              { label: "Ship FastAPI Auth v1", value: 40, meta: "2 / 5 milestones" },
              { label: "100 focus hours this quarter", value: 68, meta: "68 / 100 h" },
            ].map((g) => (
              <div key={g.label} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[13px] font-medium">{g.label}</p>
                  <span className="font-mono text-[11px] text-muted-foreground">{g.value}%</span>
                </div>
                <Bar value={g.value} className="mt-2.5 text-primary" glow />
                <p className="mt-2 font-mono text-[11px] text-muted-foreground">{g.meta}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <section aria-labelledby="paths-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="paths-heading" className="flex items-center gap-2 text-sm font-medium tracking-tight">
            <GraduationCap className="size-4 text-muted-foreground" /> Active learning paths
          </h2>
          <Link to="/learning" className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors duration-200 hover:text-foreground">
            Open tracker <ArrowRight className="size-3" />
          </Link>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {paths.map((path, i) => {
            const tint = pathTints[i % pathTints.length] ?? pathTints[0]!;
            const pct = pathProgress(path);
            const items = path.modules.flatMap((m) => m.topics.flatMap((t) => t.items));
            const next = path.modules.flatMap((m) => m.topics).find((t) => t.items.some((it) => !it.done));
            return (
              <article key={path.id} className="surface lift relative overflow-hidden">
                <div className={cn("pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b to-transparent", tint.wash)} />
                <div className="relative p-5 md:p-6">
                  <div className="flex items-center gap-3">
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tint.icon)}>
                      <GraduationCap className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[15px] font-semibold tracking-tight">{path.short}</h3>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {items.filter((it) => it.done).length}/{items.length} items · {path.modules.length} modules
                      </p>
                    </div>
                    <span className="font-mono text-xl font-semibold">{pct}<span className="text-xs text-muted-foreground">%</span></span>
                  </div>
                  <Bar value={pct} tone={tint.bar} className="mt-5" glow />
                  <Link
                    to="/learning"
                    className={cn("mt-5 inline-flex max-w-full items-center gap-1.5 rounded-full border py-1.5 pl-3 pr-2.5 text-xs font-medium transition-all duration-200 ease-out", tint.pill)}
                  >
                    <span className="truncate">Continue: {next?.title ?? "Review path"}</span>
                    <ArrowRight className="size-3 shrink-0" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <TaskDrawer taskId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
