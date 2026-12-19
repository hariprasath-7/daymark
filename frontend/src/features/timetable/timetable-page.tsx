import { AlertCircle, CalendarDays, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { ScheduleBlock, ScheduleBlockListParams } from "./api";
import { CreateScheduleBlockDialog } from "./create-schedule-block-dialog";
import { DeleteScheduleBlockDialog } from "./delete-schedule-block-dialog";
import { EditScheduleBlockDialog } from "./edit-schedule-block-dialog";
import { useScheduleBlocks } from "./hooks";
import {
  BLOCK_TYPE_ICONS,
  BLOCK_TYPE_META,
  BLOCK_TYPE_ORDER,
  formatBlockTimeRange,
  formatHourLabel,
  formatTotalHours,
  getHourRows,
  getTimeRange,
  getTodayWeekday,
  getWeekInfo,
  layoutDayBlocks,
  parseStartMinutes,
  TIMETABLE_ROW_HEIGHT,
  type PositionedScheduleBlock,
  type TimetableRange,
  type WeekDayInfo,
  type WeekInfo,
} from "./timetable-format";

const WEEKLY_BLOCKS_PARAMS: ScheduleBlockListParams = {
  page: 1,
  page_size: 100,
  sort_by: "weekday",
  sort_order: "asc",
};

function LiveBadge() {
  return (
    <span className="inline-flex select-none items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-2 py-[3px] font-mono text-[11px] font-medium leading-none text-info">
      <span
        className="size-1.5 rounded-full bg-info shadow-[0_0_8px_0_var(--info)]"
        aria-hidden="true"
      />
      Live data
    </span>
  );
}

function compareScheduleBlocks(left: ScheduleBlock, right: ScheduleBlock): number {
  return (
    left.weekday - right.weekday ||
    parseStartMinutes(left.start_time) - parseStartMinutes(right.start_time) ||
    left.start_time.localeCompare(right.start_time) ||
    left.id.localeCompare(right.id)
  );
}

function TimetableSkeleton() {
  return (
    <div role="status" aria-label="Loading timetable" className="surface overflow-hidden">
      <div className="flex h-12 items-center justify-between gap-3 border-b border-border px-4 sm:px-5">
        <div className="h-4 w-40 animate-pulse rounded-sm bg-muted" aria-hidden="true" />
        <div className="h-4 w-28 animate-pulse rounded-sm bg-muted/80" aria-hidden="true" />
      </div>
      <div className="hidden overflow-x-auto md:block" aria-hidden="true">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-border bg-foreground/[0.02]">
            <div className="h-11" />
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="flex h-11 items-center justify-center border-l border-border/60">
                <div className="h-4 w-10 animate-pulse rounded-sm bg-muted/80" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
            <div className="space-y-4 p-2">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="ml-auto h-2.5 w-8 animate-pulse rounded-sm bg-muted/70" />
              ))}
            </div>
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="h-[30rem] border-l border-border/60 p-1.5">
                <div
                  className={cn(
                    "animate-pulse rounded-md bg-muted/60",
                    index % 3 === 0 ? "h-24" : "h-12",
                  )}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-3 p-4 md:hidden" aria-hidden="true">
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }).map((_, index) => (
            <div key={index} className="h-12 animate-pulse rounded-lg bg-muted/60" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-lg bg-muted/50" />
      </div>
    </div>
  );
}

function TimetableEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="surface flex min-h-44 flex-col items-center justify-center px-6 py-10 text-center">
      <span className="flex size-10 place-items-center rounded-lg border border-foreground/10 bg-muted/50 text-muted-foreground">
        <CalendarDays className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-sm font-medium text-foreground">No scheduled blocks yet</h3>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        Weekly time blocks will appear here on their weekday and start time once they are
        added to your timetable.
      </p>
      <Button className="mt-4 w-full sm:w-auto" onClick={onCreate}>
        <Plus className="size-4" aria-hidden="true" />
        Create your first block
      </Button>
    </div>
  );
}

function TimetableError({
  message,
  retrying,
  onRetry,
}: {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="surface flex min-h-44 flex-col items-center justify-center px-6 py-7 text-center"
    >
      <span className="flex size-10 place-items-center rounded-lg border border-destructive/30 bg-destructive-subtle text-accent-rose">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-sm font-medium text-foreground">Unable to load timetable</h3>
      <p className="mt-1 max-w-xs break-words text-xs leading-relaxed text-muted-foreground">
        {message}
      </p>
      <Button variant="outline" size="sm" className="mt-3" disabled={retrying} onClick={onRetry}>
        <RefreshCw className={cn("size-3.5", retrying && "animate-spin")} aria-hidden="true" />
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}

function BlockTypeTotals({ blocks }: { blocks: ScheduleBlock[] }) {
  const totals = BLOCK_TYPE_ORDER.map((type) => ({
    type,
    minutes: blocks
      .filter((block) => block.block_type === type)
      .reduce((sum, block) => sum + block.duration_minutes, 0),
  }));

  return (
    <ul aria-label="Block type totals" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {totals.map(({ type, minutes }) => {
        const meta = BLOCK_TYPE_META[type];
        const Icon = BLOCK_TYPE_ICONS[type];
        return (
          <li
            key={type}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <span className={cn("size-2 shrink-0 rounded-sm", meta.dotClass)} aria-hidden="true" />
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{meta.label}</span>
            <span className="font-mono text-foreground">{formatTotalHours(minutes)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ScheduleBlockTitle({
  block,
  className,
}: {
  block: ScheduleBlock;
  className?: string;
}) {
  return (
    <p className={className}>
      {block.task_id ? (
        <Link
          to="/tasks"
          title="Open linked task in Tasks"
          onClick={(event) => event.stopPropagation()}
          className="rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {block.title}
        </Link>
      ) : (
        block.title
      )}
    </p>
  );
}

function ScheduleBlockActions({
  block,
  onEdit,
  onDelete,
}: {
  block: ScheduleBlock;
  onEdit: (block: ScheduleBlock) => void;
  onDelete: (block: ScheduleBlock) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        aria-label={`Edit ${block.title}`}
        title="Edit block"
        onClick={(event) => {
          event.stopPropagation();
          onEdit(block);
        }}
        className="grid size-5 shrink-0 place-items-center rounded-sm text-muted-foreground transition-colors duration-200 hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Pencil className="size-3" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Delete ${block.title}`}
        title="Delete block"
        onClick={(event) => {
          event.stopPropagation();
          onDelete(block);
        }}
        className="hidden size-5 shrink-0 place-items-center rounded-sm text-muted-foreground transition-colors duration-200 hover:bg-destructive-subtle hover:text-accent-rose focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring @min-[60px]:grid"
      >
        <Trash2 className="size-3" aria-hidden="true" />
      </button>
    </div>
  );
}

function ScheduleBlockCard({
  positioned,
  dayFullLabel,
  onEdit,
  onDelete,
}: {
  positioned: PositionedScheduleBlock;
  dayFullLabel: string;
  onEdit: (block: ScheduleBlock) => void;
  onDelete: (block: ScheduleBlock) => void;
}) {
  const { block, top, height, column, columns } = positioned;
  const meta = BLOCK_TYPE_META[block.block_type];
  const Icon = BLOCK_TYPE_ICONS[block.block_type];
  const startMinute = parseStartMinutes(block.start_time);
  const timeRange = formatBlockTimeRange(startMinute, block.duration_minutes);
  const dense = height < 36;
  const showActions = height >= 24;
  const singleLineTitle = height <= TIMETABLE_ROW_HEIGHT + 1;

  return (
    <div
      data-block-id={block.id}
      data-weekday={block.weekday}
      data-column={column}
      data-columns={columns}
      className="absolute px-0.5"
      style={{
        top: `${top}px`,
        height: `${height}px`,
        left: `${(column / columns) * 100}%`,
        width: `${100 / columns}%`,
      }}
    >
      <article
        aria-label={`${meta.label}: ${block.title}, ${dayFullLabel}, ${timeRange}`}
        tabIndex={showActions ? undefined : 0}
        title={showActions ? undefined : "Press Enter to edit this block"}
        onClick={(event) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest("a,button")) return;
          onEdit(block);
        }}
        onKeyDown={
          showActions
            ? undefined
            : (event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onEdit(block);
                }
              }
        }
        className={cn(
          "@container flex h-full w-full min-w-0 cursor-pointer overflow-hidden rounded-md border border-l-[3px] text-left transition-[filter] duration-200 ease-out hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          meta.cardClass,
        )}
      >
        {dense ? (
          <div className="flex h-full w-full min-w-0 items-center gap-1 overflow-hidden pl-1.5 pr-1">
            <Icon className="hidden size-3 shrink-0 @min-[100px]:block" aria-hidden="true" />
            <ScheduleBlockTitle
              block={block}
              className="min-w-0 flex-1 truncate text-[10px] font-medium leading-tight"
            />
            <span className="hidden shrink-0 font-mono text-[9px] leading-none opacity-75 @min-[120px]:inline">
              {meta.label}
            </span>
            {showActions ? (
              <ScheduleBlockActions block={block} onEdit={onEdit} onDelete={onDelete} />
            ) : null}
          </div>
        ) : (
          <div className="flex h-full w-full min-w-0 flex-col justify-start gap-0.5 overflow-hidden px-2 py-1">
            <div className="flex min-w-0 items-start gap-1.5">
              <Icon className="mt-0.5 hidden size-3 shrink-0 @min-[100px]:block" aria-hidden="true" />
              <ScheduleBlockTitle
                block={block}
                className={cn(
                  "min-w-0 flex-1 text-[11px] font-medium leading-tight",
                  singleLineTitle ? "truncate" : "line-clamp-2 break-words",
                )}
              />
              {showActions ? (
                <ScheduleBlockActions block={block} onEdit={onEdit} onDelete={onDelete} />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] leading-none text-muted-foreground">
              <span className="inline-flex min-w-0 items-center gap-1">
                <span
                  className={cn("size-1.5 shrink-0 rounded-sm", meta.dotClass)}
                  aria-hidden="true"
                />
                <span className="truncate">{meta.label}</span>
              </span>
              <span className="hidden shrink-0 @min-[120px]:inline">{timeRange}</span>
            </div>
          </div>
        )}
      </article>
    </div>
  );
}

function DayHeader({ day }: { day: WeekDayInfo }) {
  return (
    <h3
      aria-label={`${day.fullLabel}, ${day.dateLabel}`}
      className="border-l border-border/60 px-1 py-2 text-center"
    >
      <span
        className={cn(
          "inline-flex items-center gap-1.5 text-xs",
          day.isToday ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <span aria-hidden="true">{day.shortLabel}</span>
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 items-center justify-center rounded-full font-mono text-[11px]",
            day.isToday
              ? "bg-primary font-semibold text-primary-foreground"
              : "text-foreground",
          )}
        >
          {day.dateNumber}
        </span>
      </span>
    </h3>
  );
}

function TimeAxis({
  hours,
  range,
  widthClass,
}: {
  hours: number[];
  range: TimetableRange;
  widthClass: string;
}) {
  const gridHeight = ((range.endMinute - range.startMinute) / 60) * TIMETABLE_ROW_HEIGHT;

  return (
    <div
      aria-hidden="true"
      className={cn("relative shrink-0", widthClass)}
      style={{ height: `${gridHeight}px` }}
    >
      {hours.map((minute, index) => (
        <div key={minute} className="relative" style={{ height: TIMETABLE_ROW_HEIGHT }}>
          <span
            className={cn(
              "absolute right-2 font-mono text-[10px] leading-none tabular-nums text-subtle-foreground",
              index === 0 ? "top-1" : "-top-1.5",
            )}
          >
            {formatHourLabel(minute / 60)}
          </span>
        </div>
      ))}
    </div>
  );
}

function DayColumn({
  day,
  hourRows,
  positionedBlocks,
  label,
  onEdit,
  onDelete,
}: {
  day: WeekDayInfo;
  hourRows: number[];
  positionedBlocks: PositionedScheduleBlock[];
  label: string;
  onEdit: (block: ScheduleBlock) => void;
  onDelete: (block: ScheduleBlock) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-day-column={day.weekday}
      className={cn(
        "relative min-w-0 border-l border-border/60",
        day.isToday && "bg-primary/[0.035]",
      )}
    >
      {hourRows.map((minute) => (
        <div
          key={minute}
          className="border-b border-border/50"
          style={{ height: TIMETABLE_ROW_HEIGHT }}
          aria-hidden="true"
        />
      ))}
      {positionedBlocks.map((positioned) => (
        <ScheduleBlockCard
          key={positioned.block.id}
          positioned={positioned}
          dayFullLabel={day.fullLabel}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

function WeeklyGrid({
  weekInfo,
  hourRows,
  range,
  positionedByDay,
  onEdit,
  onDelete,
}: {
  weekInfo: WeekInfo;
  hourRows: number[];
  range: TimetableRange;
  positionedByDay: Map<number, PositionedScheduleBlock[]>;
  onEdit: (block: ScheduleBlock) => void;
  onDelete: (block: ScheduleBlock) => void;
}) {
  return (
    <div role="region" aria-label="Weekly timetable grid" className="hidden overflow-x-auto md:block">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-border bg-foreground/[0.02]">
          <div className="flex items-center justify-center">
            <span className="sr-only">Time</span>
          </div>
          {weekInfo.days.map((day) => (
            <DayHeader key={day.weekday} day={day} />
          ))}
        </div>
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          <TimeAxis hours={hourRows} range={range} widthClass="w-14" />
          {weekInfo.days.map((day) => (
            <DayColumn
              key={day.weekday}
              day={day}
              hourRows={hourRows}
              positionedBlocks={positionedByDay.get(day.weekday) ?? []}
              label={`${day.fullLabel} weekly column`}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function MobileWeekView({
  weekInfo,
  selectedDay,
  onSelectDay,
  hourRows,
  range,
  positionedByDay,
  onEdit,
  onDelete,
}: {
  weekInfo: WeekInfo;
  selectedDay: number;
  onSelectDay: (weekday: number) => void;
  hourRows: number[];
  range: TimetableRange;
  positionedByDay: Map<number, PositionedScheduleBlock[]>;
  onEdit: (block: ScheduleBlock) => void;
  onDelete: (block: ScheduleBlock) => void;
}) {
  const selectedDayInfo = weekInfo.days[selectedDay] ?? weekInfo.days[0];
  const selectedBlocks = positionedByDay.get(selectedDayInfo.weekday) ?? [];

  return (
    <div className="md:hidden">
      <div className="border-b border-border bg-foreground/[0.02] p-2.5">
        <div role="group" aria-label="Choose a day" className="grid grid-cols-7 gap-1">
          {weekInfo.days.map((day) => {
            const selected = day.weekday === selectedDayInfo.weekday;
            return (
              <button
                key={day.weekday}
                type="button"
                aria-pressed={selected}
                aria-controls="timetable-mobile-day-panel"
                aria-label={`${day.fullLabel}, ${day.dateLabel}`}
                onClick={() => onSelectDay(day.weekday)}
                className={cn(
                  "flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                )}
              >
                <span className="text-[10px] font-medium leading-none" aria-hidden="true">
                  {day.shortLabel}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full font-mono text-[10px]",
                    day.isToday
                      ? "bg-primary font-semibold text-primary-foreground"
                      : "text-foreground",
                  )}
                >
                  {day.dateNumber}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section
        id="timetable-mobile-day-panel"
        aria-label={`${selectedDayInfo.fullLabel} timetable`}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-medium text-foreground">
              {selectedDayInfo.fullLabel}
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {selectedDayInfo.dateLabel}
            </p>
          </div>
          <span className="shrink-0 rounded-md border border-foreground/10 bg-foreground/[0.03] px-2 py-1 font-mono text-[11px] text-muted-foreground">
            {selectedBlocks.length} {selectedBlocks.length === 1 ? "block" : "blocks"}
          </span>
        </div>
        {selectedBlocks.length === 0 ? (
          <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
            No blocks scheduled for {selectedDayInfo.fullLabel}.
          </p>
        ) : null}
        <div className="grid grid-cols-[3rem_minmax(0,1fr)] border-t border-border">
          <TimeAxis hours={hourRows} range={range} widthClass="w-12" />
          <DayColumn
            day={selectedDayInfo}
            hourRows={hourRows}
            positionedBlocks={selectedBlocks}
            label={`${selectedDayInfo.fullLabel} day column`}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
      </section>
    </div>
  );
}

export function TimetablePage() {
  const { data, error, isError, isFetching, isPending, refetch } = useScheduleBlocks(
    WEEKLY_BLOCKS_PARAMS,
    { allPages: true },
  );
  const [selectedDay, setSelectedDay] = useState(() => getTodayWeekday());
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [deletingBlock, setDeletingBlock] = useState<ScheduleBlock | null>(null);
  const weekInfo = useMemo(() => getWeekInfo(), []);

  const sortedBlocks = useMemo(
    () => [...(data?.items ?? [])].sort(compareScheduleBlocks),
    [data],
  );
  const range = useMemo(() => getTimeRange(sortedBlocks), [sortedBlocks]);
  const hourRows = useMemo(() => getHourRows(range), [range]);

  const positionedByDay = useMemo(() => {
    const result = new Map<number, PositionedScheduleBlock[]>();
    for (let weekday = 0; weekday <= 6; weekday += 1) {
      result.set(
        weekday,
        layoutDayBlocks(
          sortedBlocks.filter((block) => block.weekday === weekday),
          range.startMinute,
        ),
      );
    }
    return result;
  }, [sortedBlocks, range.startMinute]);

  const totalMinutes = sortedBlocks.reduce((sum, block) => sum + block.duration_minutes, 0);

  function handleBlockDeleted(deleted: ScheduleBlock) {
    const remaining = sortedBlocks.filter((block) => block.id !== deleted.id);
    setSelectedDay((current) => {
      if (current !== deleted.weekday) {
        return current;
      }
      if (remaining.some((block) => block.weekday === current)) {
        return current;
      }
      return remaining.length > 0 ? remaining[0].weekday : getTodayWeekday();
    });
  }

  return (
    <div className="@container space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Timetable</h2>
            <LiveBadge />
          </div>
          <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
            Recurring weekly blocks for deep work, learning, routines and projects.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {data && sortedBlocks.length > 0 ? <BlockTypeTotals blocks={sortedBlocks} /> : null}
          <Button
            data-timetable-add-block=""
            className="w-full sm:w-auto"
            onClick={() => setCreateDialogOpen(true)}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add block
          </Button>
        </div>
      </header>

      {isPending ? (
        <TimetableSkeleton />
      ) : isError ? (
        <TimetableError
          message={
            error instanceof Error
              ? error.message
              : "Something went wrong while loading the timetable. Please try again."
          }
          retrying={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : sortedBlocks.length === 0 ? (
        <TimetableEmpty onCreate={() => setCreateDialogOpen(true)} />
      ) : (
        <section aria-label="Weekly timetable" className="surface min-w-0 overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-foreground">{weekInfo.label}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                {sortedBlocks.length} {sortedBlocks.length === 1 ? "block" : "blocks"} ·{" "}
                {formatTotalHours(totalMinutes)} scheduled
              </p>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">Local time</span>
          </header>

          <WeeklyGrid
            weekInfo={weekInfo}
            hourRows={hourRows}
            range={range}
            positionedByDay={positionedByDay}
            onEdit={setEditingBlock}
            onDelete={setDeletingBlock}
          />

          <MobileWeekView
            weekInfo={weekInfo}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            hourRows={hourRows}
            range={range}
            positionedByDay={positionedByDay}
            onEdit={setEditingBlock}
            onDelete={setDeletingBlock}
          />
        </section>
      )}

      <CreateScheduleBlockDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreated={(block) => setSelectedDay(block.weekday)}
      />
      <EditScheduleBlockDialog
        block={editingBlock}
        open={editingBlock !== null}
        onOpenChange={(open) => {
          if (!open) setEditingBlock(null);
        }}
        onUpdated={(block) => setSelectedDay(block.weekday)}
        onDeleteRequest={(block) => {
          setEditingBlock(null);
          setDeletingBlock(block);
        }}
      />
      <DeleteScheduleBlockDialog
        block={deletingBlock}
        open={deletingBlock !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingBlock(null);
        }}
        onDeleted={handleBlockDeleted}
      />
    </div>
  );
}
