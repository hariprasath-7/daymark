import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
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
  Menu,
  Repeat,
  Search,
  Settings,
  StickyNote,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router";

type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
};

const primaryNav: NavItem[] = [
  { label: "Overview", to: "/", icon: LayoutDashboard },
  { label: "Tasks", to: "/tasks", icon: ListTodo },
  { label: "Projects", to: "/projects", icon: FolderKanban },
  { label: "Timetable", to: "/timetable", icon: CalendarDays },
  { label: "Learning", to: "/learning", icon: GraduationCap },
  { label: "DSA Tracker", to: "/dsa", icon: Code2 },
  { label: "Habits", to: "/habits", icon: Repeat },
  { label: "Notes", to: "/notes", icon: StickyNote },
];

const secondaryNav: NavItem[] = [{ label: "Settings", to: "/settings", icon: Settings }];

const pageTitles: Record<string, string> = {
  "/": "Overview",
  "/tasks": "Tasks",
  "/projects": "Projects",
  "/timetable": "Timetable",
  "/learning": "Learning",
  "/dsa": "DSA Tracker",
  "/habits": "Habits",
  "/notes": "Notes",
  "/settings": "Settings",
};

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

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => (
        <li key={item.to}>
          <NavLink
            to={item.to}
            end={item.to === "/"}
            onClick={onNavigate}
            className={({ isActive }) =>
              [
                "flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] font-medium transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              ].join(" ")
            }
          >
            <item.icon className="size-4 shrink-0" aria-hidden="true" />
            {item.label}
          </NavLink>
        </li>
      ))}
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
        <NavList items={primaryNav} />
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

function TopBar({
  today,
  navOpen,
  onOpenNav,
  triggerRef,
}: {
  today: string;
  navOpen: boolean;
  onOpenNav: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const { pathname } = useLocation();
  const normalizedPath =
    pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const title = pageTitles[normalizedPath] ?? "Not found";

  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-border bg-card px-4 sm:px-6">
      <button
        ref={triggerRef}
        type="button"
        onClick={onOpenNav}
        aria-label="Open navigation"
        aria-expanded={navOpen}
        aria-controls="mobile-nav"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
      >
        <Menu className="size-4" aria-hidden="true" />
      </button>

      <div className="lg:hidden">
        <Wordmark />
      </div>

      <div className="hidden lg:block">
        <h1 className="text-sm font-semibold text-foreground">{title}</h1>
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

function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      closeButtonRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const panel = panelRef.current;
    if (!panel) return;

    const focusable = panel.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden lg:hidden ${open ? "" : "pointer-events-none"}`}
      aria-hidden={!open}
      inert={!open}
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        ref={panelRef}
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        onKeyDown={handleKeyDown}
        className={`absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col overflow-y-auto overflow-x-hidden border-r border-border bg-card shadow-lg transition-transform duration-200 ease-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
          <Wordmark />
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-2 py-4">
          <p className="px-2.5 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            Workspace
          </p>
          <NavList items={primaryNav} onNavigate={onClose} />
        </nav>

        <div className="border-t border-border p-2">
          <NavList items={secondaryNav} onNavigate={onClose} />
        </div>
      </div>
    </div>
  );
}

function DashboardPage() {
  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Good evening!</h2>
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
    </>
  );
}

function ModulePage({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="mt-6">
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-16 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-muted">
            <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium text-foreground">Not available yet</p>
          <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            This module is planned but not built. It will appear here once its phase is complete.
          </p>
        </div>
      </div>
    </>
  );
}

function NotFoundPage() {
  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Page not found</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The page you are looking for doesn&apos;t exist.
        </p>
      </div>

      <div className="mt-6">
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-16 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-muted">
            <Search className="size-5 text-muted-foreground" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium text-foreground">Unknown route</p>
          <Link
            to="/"
            className="mt-3 text-[13px] font-medium text-primary underline-offset-4 hover:underline"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    </>
  );
}

export default function App() {
  const { pathname } = useLocation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [navOpenFor, setNavOpenFor] = useState<string | null>(null);

  const navOpen = navOpenFor === pathname;

  const openNav = useCallback(() => {
    setNavOpenFor(pathname);
  }, [pathname]);

  const closeNav = useCallback(() => {
    setNavOpenFor(null);
    triggerRef.current?.focus();
  }, []);

  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <Sidebar />

      <MobileNav open={navOpen} onClose={closeNav} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar today={today} navOpen={navOpen} onOpenNav={openNav} triggerRef={triggerRef} />

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route
                path="/tasks"
                element={
                  <ModulePage
                    title="Tasks"
                    description="Create, schedule, and track everything you need to do."
                    icon={ListTodo}
                  />
                }
              />
              <Route
                path="/projects"
                element={
                  <ModulePage
                    title="Projects"
                    description="Manage personal projects, milestones, and deadlines."
                    icon={FolderKanban}
                  />
                }
              />
              <Route
                path="/timetable"
                element={
                  <ModulePage
                    title="Timetable"
                    description="Plan your week with custom schedules and time blocks."
                    icon={CalendarDays}
                  />
                }
              />
              <Route
                path="/learning"
                element={
                  <ModulePage
                    title="Learning"
                    description="Build custom learning paths and track progress at every level."
                    icon={GraduationCap}
                  />
                }
              />
              <Route
                path="/dsa"
                element={
                  <ModulePage
                    title="DSA Tracker"
                    description="Track practice problems, attempts, and revision dates."
                    icon={Code2}
                  />
                }
              />
              <Route
                path="/habits"
                element={
                  <ModulePage
                    title="Habits"
                    description="Build daily habits and keep your streaks going."
                    icon={Repeat}
                  />
                }
              />
              <Route
                path="/notes"
                element={
                  <ModulePage
                    title="Notes"
                    description="Save learning notes, snippets, and useful references."
                    icon={StickyNote}
                  />
                }
              />
              <Route
                path="/settings"
                element={
                  <ModulePage
                    title="Settings"
                    description="Manage preferences, appearance, and your data."
                    icon={Settings}
                  />
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
}