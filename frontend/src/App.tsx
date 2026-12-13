import type { ReactNode } from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Code2,
  FolderKanban,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  ListTodo,
  type LucideIcon,
  Repeat,
  Search,
  Settings,
  StickyNote,
  TrendingUp,
  UserRound,
} from "lucide-react";

type NavItem = {
  label: string;
  icon: LucideIcon;
};

const primaryNav: NavItem[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Tasks", icon: ListTodo },
  { label: "Projects", icon: FolderKanban },
  { label: "Timetable", icon: CalendarDays },
  { label: "Learning", icon: GraduationCap },
  { label: "DSA Tracker", icon: Code2 },
  { label: "Habits", icon: Repeat },
  { label: "Notes", icon: StickyNote },
];

const secondaryNav: NavItem[] = [{ label: "Settings", icon: Settings }];

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <span className="flex size-8 items-center justify-center rounded-md bg-primary text-[13px] font-semibold tracking-tight text-primary-foreground">
        D
      </span>
      <span className="text-[15px] font-semibold tracking-[0.14em] text-foreground">DAYMARK</span>
    </div>
  );
}

function NavList({ items, active }: { items: NavItem[]; active?: string }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => {
        const isActive = item.label === active;
        return (
          <li key={item.label}>
            <span
              aria-current={isActive ? "page" : undefined}
              className={[
                "flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] font-medium transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground",
              ].join(" ")}
            >
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              {item.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-card lg:flex">
      <div className="flex h-16 items-center border-b border-border px-4">
        <Wordmark />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-4">
        <p className="px-2.5 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          Workspace
        </p>
        <NavList items={primaryNav} active="Overview" />
      </nav>

      <div className="border-t border-border p-2">
        <NavList items={secondaryNav} />
      </div>
    </aside>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-12 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted">
        <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-64 text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

function Panel({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-card shadow-xs">
      <header className="flex items-baseline justify-between gap-3 border-b border-border px-5 py-3.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {meta ? <span className="text-xs text-muted-foreground">{meta}</span> : null}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

function TopBar({ today }: { today: string }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-border bg-card px-4 sm:px-6">
      <div className="lg:hidden">
        <Wordmark />
      </div>

      <div className="hidden lg:block">
        <h1 className="text-sm font-semibold text-foreground">Overview</h1>
        <p className="text-xs text-muted-foreground">{today}</p>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <label className="relative hidden sm:block">
          <span className="sr-only">Search</span>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Search"
            className="h-9 w-48 rounded-md border border-input bg-background pl-8 pr-3 text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none md:w-64"
          />
        </label>

        <span className="flex size-9 items-center justify-center rounded-full border border-border bg-muted">
          <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
        </span>
      </div>
    </header>
  );
}

export default function App() {
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar today={today} />

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Good evening!
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Here&apos;s what&apos;s happening with your day.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Tasks completed"
                value="0 / 0"
                hint="Nothing scheduled yet"
                icon={CheckCircle2}
              />
              <StatCard label="Pending tasks" value="0" hint="You're all caught up" icon={ListTodo} />
              <StatCard label="Focus time" value="0m" hint="No sessions today" icon={Clock} />
              <StatCard
                label="Learning progress"
                value="0%"
                hint="Across all active paths"
                icon={TrendingUp}
              />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <Panel title="Today's tasks" meta="0 tasks">
                  <EmptyState
                    icon={Inbox}
                    title="No tasks for today"
                    description="Tasks you schedule for today will appear here, ordered by priority and time."
                  />
                </Panel>
              </div>

              <Panel title="Upcoming schedule" meta="Next 7 days">
                <EmptyState
                  icon={CalendarClock}
                  title="Nothing scheduled"
                  description="Your timetable blocks and deadlines will show up here."
                />
              </Panel>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
