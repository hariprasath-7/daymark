import { CalendarDays, Code2, GraduationCap, ListTodo, type LucideIcon } from "lucide-react";

export type TaskPriority = "high" | "medium" | "low";

export type DemoTask = {
  id: string;
  title: string;
  project: string;
  due?: string;
  priority: TaskPriority;
  done: boolean;
};

/** Demo content only. Nothing here is persisted. */
export const initialTasks: DemoTask[] = [
  {
    id: "t1",
    title: "Implement JWT refresh rotation",
    project: "Auth service",
    due: "10:30",
    priority: "high",
    done: true,
  },
  {
    id: "t2",
    title: "DSA: binary search on a rotated array",
    project: "DSA Practice",
    due: "12:00",
    priority: "high",
    done: true,
  },
  {
    id: "t3",
    title: "Read SQL window functions chapter",
    project: "SQL track",
    due: "14:00",
    priority: "medium",
    done: false,
  },
  {
    id: "t4",
    title: "Review PR #128 — rate limiter",
    project: "Backend",
    due: "16:30",
    priority: "medium",
    done: false,
  },
  {
    id: "t5",
    title: "Write notes on CAP theorem",
    project: "System design",
    due: "18:00",
    priority: "low",
    done: false,
  },
];

export type BlockStatus = "done" | "active" | "upcoming";

export type ScheduleBlock = {
  id: string;
  time: string;
  duration: string;
  title: string;
  kind: string;
  status: BlockStatus;
};

export const todaySchedule: ScheduleBlock[] = [
  {
    id: "s1",
    time: "09:00",
    duration: "60m",
    title: "Python — async patterns",
    kind: "Learning",
    status: "done",
  },
  {
    id: "s2",
    time: "11:00",
    duration: "45m",
    title: "DSA — sliding window set",
    kind: "Practice",
    status: "done",
  },
  {
    id: "s3",
    time: "14:00",
    duration: "45m",
    title: "SQL — window functions",
    kind: "Practice",
    status: "active",
  },
  {
    id: "s4",
    time: "17:00",
    duration: "60m",
    title: "AI engineering — RAG evaluation",
    kind: "Project",
    status: "upcoming",
  },
];

export type LearningPathProgress = {
  id: string;
  name: string;
  percent: number;
  detail: string;
};

export const learningPaths: LearningPathProgress[] = [
  { id: "l1", name: "Backend engineering", percent: 62, detail: "18 of 29 modules" },
  { id: "l2", name: "System design", percent: 38, detail: "9 of 24 modules" },
  { id: "l3", name: "AI engineering", percent: 21, detail: "5 of 24 modules" },
];

export const dsaProgress = {
  solved: 72,
  total: 150,
  easy: 40,
  medium: 26,
  hard: 6,
};

export const weeklyFocus: { day: string; minutes: number }[] = [
  { day: "M", minutes: 50 },
  { day: "T", minutes: 75 },
  { day: "W", minutes: 40 },
  { day: "T", minutes: 95 },
  { day: "F", minutes: 60 },
  { day: "S", minutes: 30 },
  { day: "S", minutes: 0 },
];

export const quickLinks: { label: string; to: string; icon: LucideIcon }[] = [
  { label: "Tasks", to: "/tasks", icon: ListTodo },
  { label: "Learning", to: "/learning", icon: GraduationCap },
  { label: "DSA Practice", to: "/dsa", icon: Code2 },
  { label: "Timetable", to: "/timetable", icon: CalendarDays },
];

export const dailyFocusSummary = "2h 10m";
export const dailyLearningPercent = 62;