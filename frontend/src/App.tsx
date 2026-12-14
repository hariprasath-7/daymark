import { useCallback, useRef, useState } from "react";
import {
  CalendarDays,
  Code2,
  FolderKanban,
  GraduationCap,
  ListTodo,
  type LucideIcon,
  Repeat,
  Search,
  Settings,
  StickyNote,
} from "lucide-react";
import { Link, Route, Routes, useLocation } from "react-router";

import { MobileNav } from "./components/layout/mobile-nav";
import { Sidebar } from "./components/layout/sidebar";
import { Topbar } from "./components/layout/topbar";
import { DashboardPage } from "./features/dashboard/dashboard-page";
import { cn } from "./lib/utils";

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

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-elevated"
      >
        Skip to content
      </a>

      <Sidebar />

      <MobileNav open={navOpen} onClose={closeNav} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar navOpen={navOpen} onOpenNav={openNav} triggerRef={triggerRef} />

        <main
          id="main"
          className={cn("flex-1", navOpen ? "overflow-hidden" : "overflow-y-auto")}
        >
          <div className="mx-auto w-full max-w-[75rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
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
                    title="DSA Practice"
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