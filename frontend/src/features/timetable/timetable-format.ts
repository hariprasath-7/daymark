import { addDays, format } from "date-fns";
import { BookOpen, Brain, FolderKanban, Repeat } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { ScheduleBlock, ScheduleBlockType } from "./api";

export const TIMETABLE_ROW_HEIGHT = 48;
export const DEFAULT_START_MINUTE = 6 * 60;
export const DEFAULT_END_MINUTE = 23 * 60;
export const MINUTES_PER_DAY = 24 * 60;

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const WEEKDAY_SHORT_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const BLOCK_TYPE_ORDER: ScheduleBlockType[] = [
  "deep",
  "learning",
  "routine",
  "project",
];

export const BLOCK_TYPE_ICONS: Record<ScheduleBlockType, LucideIcon> = {
  deep: Brain,
  learning: BookOpen,
  routine: Repeat,
  project: FolderKanban,
};

export const BLOCK_TYPE_META: Record<
  ScheduleBlockType,
  { label: string; dotClass: string; cardClass: string }
> = {
  deep: {
    label: "Deep Work",
    dotClass: "bg-primary",
    cardClass:
      "border-primary/20 border-l-primary bg-primary/10 text-foreground shadow-[inset_8px_0_14px_-10px_var(--primary)]",
  },
  learning: {
    label: "Learning",
    dotClass: "bg-success",
    cardClass:
      "border-success/20 border-l-success bg-success/10 text-foreground shadow-[inset_8px_0_14px_-10px_var(--success)]",
  },
  routine: {
    label: "Routine",
    dotClass: "bg-info",
    cardClass:
      "border-info/20 border-l-info bg-info/10 text-foreground shadow-[inset_8px_0_14px_-10px_var(--info)]",
  },
  project: {
    label: "Project",
    dotClass: "bg-warning",
    cardClass:
      "border-warning/20 border-l-warning bg-warning/10 text-foreground shadow-[inset_8px_0_14px_-10px_var(--warning)]",
  },
};

export interface TimetableRange {
  startMinute: number;
  endMinute: number;
}

export interface PositionedScheduleBlock {
  block: ScheduleBlock;
  startMinute: number;
  endMinute: number;
  top: number;
  height: number;
  column: number;
  columns: number;
}

export interface WeekDayInfo {
  weekday: number;
  shortLabel: string;
  fullLabel: string;
  dateNumber: string;
  dateLabel: string;
  isoDate: string;
  isToday: boolean;
}

export interface WeekInfo {
  days: WeekDayInfo[];
  label: string;
}

export function parseStartMinutes(startTime: string): number {
  const [hours, minutes] = startTime.split(":").map((part) => Number(part));
  const safeHours = Number.isFinite(hours) ? hours : 0;
  const safeMinutes = Number.isFinite(minutes) ? minutes : 0;
  return safeHours * 60 + safeMinutes;
}

export function formatClockMinutes(totalMinutes: number): string {
  const normalized = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return minute === 0
    ? `${hour12} ${suffix}`
    : `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function formatHourLabel(hour24: number): string {
  return formatClockMinutes(hour24 * 60);
}

export function formatBlockTimeRange(startMinute: number, durationMinutes: number): string {
  return `${formatClockMinutes(startMinute)} – ${formatClockMinutes(startMinute + durationMinutes)}`;
}

export function formatTotalHours(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0h";
  const hours = totalMinutes / 60;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

export function getTimeRange(blocks: ScheduleBlock[]): TimetableRange {
  let startMinute = DEFAULT_START_MINUTE;
  let endMinute = DEFAULT_END_MINUTE;

  for (const block of blocks) {
    const blockStart = parseStartMinutes(block.start_time);
    const blockEnd = blockStart + block.duration_minutes;
    startMinute = Math.min(startMinute, Math.floor(blockStart / 60) * 60);
    endMinute = Math.max(endMinute, Math.ceil(blockEnd / 60) * 60);
  }

  return {
    startMinute: Math.max(0, startMinute),
    endMinute: Math.min(MINUTES_PER_DAY, Math.max(endMinute, startMinute + 60)),
  };
}

export function getHourRows(range: TimetableRange): number[] {
  const hours: number[] = [];
  for (let minute = range.startMinute; minute < range.endMinute; minute += 60) {
    hours.push(minute);
  }
  return hours;
}

/**
 * Position blocks within a day, assigning overlapping blocks to side-by-side
 * columns. Blocks that only touch at a boundary (end === next start) are placed
 * in separate overlap groups and each get the full column width.
 */
export function layoutDayBlocks(
  blocks: ScheduleBlock[],
  rangeStartMinute: number,
): PositionedScheduleBlock[] {
  const items = blocks
    .map((block) => {
      const startMinute = parseStartMinutes(block.start_time);
      return {
        block,
        startMinute,
        endMinute: startMinute + block.duration_minutes,
      };
    })
    .sort(
      (left, right) =>
        left.startMinute - right.startMinute ||
        left.endMinute - right.endMinute ||
        left.block.id.localeCompare(right.block.id),
    );

  const groups: Array<{
    items: typeof items;
    endMinute: number;
  }> = [];

  for (const item of items) {
    const currentGroup = groups[groups.length - 1];
    if (!currentGroup || item.startMinute >= currentGroup.endMinute) {
      groups.push({ items: [item], endMinute: item.endMinute });
    } else {
      currentGroup.items.push(item);
      currentGroup.endMinute = Math.max(currentGroup.endMinute, item.endMinute);
    }
  }

  const positioned: PositionedScheduleBlock[] = [];

  for (const group of groups) {
    const columnEnds: number[] = [];
    const placed = group.items.map((item) => {
      let column = columnEnds.findIndex((endMinute) => endMinute <= item.startMinute);
      if (column === -1) {
        columnEnds.push(item.endMinute);
        column = columnEnds.length - 1;
      } else {
        columnEnds[column] = item.endMinute;
      }
      return { ...item, column };
    });

    const columns = Math.max(columnEnds.length, 1);
    for (const item of placed) {
      positioned.push({
        ...item,
        columns,
        top: ((item.startMinute - rangeStartMinute) / 60) * TIMETABLE_ROW_HEIGHT,
        height: (item.block.duration_minutes / 60) * TIMETABLE_ROW_HEIGHT,
      });
    }
  }

  return positioned;
}

export function getTodayWeekday(now: Date = new Date()): number {
  return (now.getDay() + 6) % 7;
}

export function getWeekInfo(now: Date = new Date()): WeekInfo {
  const todayWeekday = getTodayWeekday(now);
  const monday = addDays(now, -todayWeekday);

  const days = WEEKDAY_NAMES.map((fullLabel, weekday) => {
    const date = addDays(monday, weekday);
    return {
      weekday,
      shortLabel: WEEKDAY_SHORT_NAMES[weekday],
      fullLabel,
      dateNumber: format(date, "d"),
      dateLabel: format(date, "MMM d"),
      isoDate: format(date, "yyyy-MM-dd"),
      isToday: weekday === todayWeekday,
    };
  });

  return {
    days,
    label: `Week of ${format(monday, "MMM d")} – ${format(addDays(monday, 6), "MMM d")}`,
  };
}
