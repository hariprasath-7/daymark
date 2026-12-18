import {
  CalendarDays,
  Code2,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  ListTodo,
  type LucideIcon,
  Repeat,
  Settings,
  StickyNote,
} from "lucide-react";

export type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

export const navGroups: NavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { label: "Overview", to: "/", icon: LayoutDashboard },
      { label: "Tasks", to: "/tasks", icon: ListTodo },
      { label: "Projects", to: "/projects", icon: FolderKanban },
      { label: "Timetable", to: "/timetable", icon: CalendarDays },
    ],
  },
  {
    id: "learning",
    label: "Learning",
    items: [
      { label: "Learning", to: "/learning", icon: GraduationCap },
      { label: "DSA Practice", to: "/dsa", icon: Code2 },
    ],
  },
  {
    id: "personal",
    label: "Personal",
    items: [
      { label: "Habits", to: "/habits", icon: Repeat },
      { label: "Notes", to: "/notes", icon: StickyNote },
    ],
  },
];

export const settingsNav: NavItem = { label: "Settings", to: "/settings", icon: Settings };

const pageTitles: Record<string, string> = {
  "/": "Overview",
  "/tasks": "Tasks",
  "/projects": "Projects",
  "/timetable": "Timetable",
  "/learning": "Learning",
  "/dsa": "DSA Practice",
  "/habits": "Habits",
  "/notes": "Notes",
  "/settings": "Settings",
};

/** Resolve the current route to a display title. Trailing slashes are ignored. */
export function getPageTitle(pathname: string): { title: string; known: boolean } {
  const normalized =
    pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (normalized === "/projects" || normalized.startsWith("/projects/")) {
    return { title: "Projects", known: true };
  }
  const title = pageTitles[normalized];
  return title ? { title, known: true } : { title: "Not found", known: false };
}