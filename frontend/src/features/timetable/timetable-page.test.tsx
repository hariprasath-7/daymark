import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ScheduleBlock, ScheduleBlockListResponse } from "./api";
import { useCreateScheduleBlock, useScheduleBlocks } from "./hooks";
import { TimetablePage } from "./timetable-page";
import { getTodayWeekday, TIMETABLE_ROW_HEIGHT, WEEKDAY_NAMES } from "./timetable-format";

vi.mock("./hooks", () => ({
  useScheduleBlocks: vi.fn(),
  useCreateScheduleBlock: vi.fn(),
}));

const useScheduleBlocksMock = vi.mocked(useScheduleBlocks);
const useCreateScheduleBlockMock = vi.mocked(useCreateScheduleBlock);

beforeEach(() => {
  useScheduleBlocksMock.mockReset();
  useCreateScheduleBlockMock.mockReset();
  useCreateScheduleBlockMock.mockReturnValue({
    isPending: false,
    mutateAsync: vi.fn(),
  } as unknown as ReturnType<typeof useCreateScheduleBlock>);
});

function blockFixture(overrides: Partial<ScheduleBlock> = {}): ScheduleBlock {
  return {
    id: "block-1",
    title: "Deep work",
    block_type: "deep",
    weekday: 0,
    start_time: "09:00",
    duration_minutes: 60,
    task_id: null,
    created_at: "2026-12-17T10:00:00Z",
    updated_at: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function listResponse(items: ScheduleBlock[]): ScheduleBlockListResponse {
  return { items, total: items.length, page: 1, page_size: 100 };
}

interface HookState {
  data?: ScheduleBlockListResponse;
  error?: Error | null;
  isError?: boolean;
  isFetching?: boolean;
  isPending?: boolean;
  refetch?: ReturnType<typeof vi.fn>;
}

function mockQuery(state: HookState = {}) {
  const refetch = state.refetch ?? vi.fn();
  const value = {
    data: state.data,
    error: state.error ?? null,
    isError: state.isError ?? false,
    isFetching: state.isFetching ?? false,
    isPending: state.isPending ?? false,
    refetch,
  };
  useScheduleBlocksMock.mockReturnValue(
    value as unknown as ReturnType<typeof useScheduleBlocks>,
  );
  return { ...value, refetch };
}

function renderTimetable() {
  return render(
    <MemoryRouter>
      <TimetablePage />
    </MemoryRouter>,
  );
}

function renderPopulated(blocks: ScheduleBlock[]) {
  mockQuery({ data: listResponse(blocks) });
  return renderTimetable();
}

function getWeeklyGrid(): HTMLElement {
  return screen.getByRole("region", { name: "Weekly timetable grid" });
}

function getDayColumn(weekdayName: string): HTMLElement {
  return within(getWeeklyGrid()).getByRole("group", {
    name: `${weekdayName} weekly column`,
  });
}

describe("TimetablePage query wiring and states", () => {
  it("requests all weekly blocks sorted by weekday ascending with all pages enabled", () => {
    mockQuery({ data: listResponse([]) });
    renderTimetable();

    expect(useScheduleBlocksMock).toHaveBeenCalledWith(
      {
        page: 1,
        page_size: 100,
        sort_by: "weekday",
        sort_order: "asc",
      },
      { allPages: true },
    );
  });

  it("shows a loading skeleton while the first request is pending", () => {
    mockQuery({ isPending: true, data: undefined });
    renderTimetable();

    const status = screen.getByRole("status", { name: "Loading timetable" });
    expect(status).toBeInTheDocument();
    expect(screen.queryByText("No scheduled blocks yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the empty state with no fake blocks when there are no schedule blocks", () => {
    mockQuery({ data: listResponse([]) });
    renderTimetable();

    expect(screen.getByText("No scheduled blocks yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Weekly time blocks will appear here on their weekday and start time/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Weekly timetable grid" })).not.toBeInTheDocument();
    expect(document.querySelectorAll("[data-block-id]")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Add block" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create your first block" })).toBeInTheDocument();
  });

  it("shows an error state and retries through query refetch", async () => {
    const refetch = vi.fn();
    mockQuery({
      isError: true,
      error: new Error("Unable to reach the API server."),
      refetch,
    });
    const user = userEvent.setup();
    renderTimetable();

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Unable to load timetable")).toBeInTheDocument();
    expect(within(alert).getByText("Unable to reach the API server.")).toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("shows a disabled retrying button while fetching", () => {
    mockQuery({
      isError: true,
      isFetching: true,
      error: new Error("Unable to reach the API server."),
    });
    renderTimetable();

    const alert = screen.getByRole("alert");
    expect(within(alert).getByRole("button", { name: "Retrying…" })).toBeDisabled();
  });
});

describe("TimetablePage weekly grid", () => {
  it("renders all seven weekdays from Monday through Sunday", () => {
    renderPopulated([blockFixture()]);
    const grid = getWeeklyGrid();
    const headings = within(grid).getAllByRole("heading", { level: 3 });

    expect(headings).toHaveLength(7);
    WEEKDAY_NAMES.forEach((dayName, index) => {
      expect(headings[index]).toHaveAccessibleName(new RegExp(`^${dayName},`));
    });
  });

  it("places each block in its correct weekday column with visible block type", () => {
    const mondayBlock = blockFixture({
      id: "monday-deep",
      title: "Monday deep work",
      weekday: 0,
      block_type: "deep",
    });
    const wednesdayBlock = blockFixture({
      id: "wednesday-learning",
      title: "Wednesday study",
      weekday: 2,
      block_type: "learning",
      start_time: "11:00",
    });
    const sundayBlock = blockFixture({
      id: "sunday-routine",
      title: "Sunday reset",
      weekday: 6,
      block_type: "routine",
      start_time: "18:00",
    });
    renderPopulated([mondayBlock, wednesdayBlock, sundayBlock]);

    const mondayColumn = getDayColumn("Monday");
    const wednesdayColumn = getDayColumn("Wednesday");
    const sundayColumn = getDayColumn("Sunday");

    expect(within(mondayColumn).getByText("Monday deep work")).toBeInTheDocument();
    expect(within(mondayColumn).getByText("Deep Work")).toBeInTheDocument();
    expect(within(mondayColumn).queryByText("Wednesday study")).not.toBeInTheDocument();

    expect(within(wednesdayColumn).getByText("Wednesday study")).toBeInTheDocument();
    expect(within(wednesdayColumn).getByText("Learning")).toBeInTheDocument();
    expect(within(wednesdayColumn).queryByText("Sunday reset")).not.toBeInTheDocument();

    expect(within(sundayColumn).getByText("Sunday reset")).toBeInTheDocument();
    expect(within(sundayColumn).getByText("Routine")).toBeInTheDocument();

    const mondayArticle = within(mondayColumn).getByRole("article", {
      name: /Deep Work: Monday deep work, Monday, 9 AM – 10 AM/,
    });
    expect(mondayArticle).toBeInTheDocument();
  });

  it("positions blocks by actual start time and calculates height from duration", () => {
    const nineAm = blockFixture({
      id: "nine-am",
      title: "Nine AM block",
      weekday: 1,
      start_time: "09:00",
      duration_minutes: 60,
    });
    const twoThirty = blockFixture({
      id: "two-thirty",
      title: "Afternoon block",
      weekday: 1,
      start_time: "14:30",
      duration_minutes: 90,
    });
    renderPopulated([nineAm, twoThirty]);

    const first = document.querySelector('[data-block-id="nine-am"]') as HTMLElement;
    const second = document.querySelector('[data-block-id="two-thirty"]') as HTMLElement;

    // Default range starts at 6 AM: 09:00 is 3 hours in; 14:30 is 8.5 hours in.
    expect(first.style.top).toBe(`${3 * TIMETABLE_ROW_HEIGHT}px`);
    expect(first.style.height).toBe(`${TIMETABLE_ROW_HEIGHT}px`);
    expect(second.style.top).toBe(`${8.5 * TIMETABLE_ROW_HEIGHT}px`);
    expect(second.style.height).toBe(`${1.5 * TIMETABLE_ROW_HEIGHT}px`);
  });

  it("extends the visible range for blocks outside 6 AM–11 PM", () => {
    const early = blockFixture({
      id: "early",
      title: "Early routine",
      weekday: 0,
      block_type: "routine",
      start_time: "05:00",
      duration_minutes: 30,
    });
    const late = blockFixture({
      id: "late",
      title: "Late project",
      weekday: 0,
      block_type: "project",
      start_time: "23:30",
      duration_minutes: 30,
    });
    renderPopulated([early, late]);

    const grid = getWeeklyGrid();
    expect(within(grid).getByText("5 AM")).toBeInTheDocument();
    expect(within(grid).getByText("11 PM")).toBeInTheDocument();

    const earlyEl = document.querySelector('[data-block-id="early"]') as HTMLElement;
    const lateEl = document.querySelector('[data-block-id="late"]') as HTMLElement;
    expect(earlyEl.style.top).toBe("0px");
    expect(earlyEl.style.height).toBe(`${0.5 * TIMETABLE_ROW_HEIGHT}px`);
    expect(lateEl.style.top).toBe(`${18.5 * TIMETABLE_ROW_HEIGHT}px`);
  });

  it("shows multiple blocks on the same day and lays overlapping blocks side by side", () => {
    const first = blockFixture({
      id: "overlap-a",
      title: "Overlap A",
      weekday: 2,
      start_time: "09:00",
      duration_minutes: 60,
    });
    const second = blockFixture({
      id: "overlap-b",
      title: "Overlap B",
      weekday: 2,
      start_time: "09:30",
      duration_minutes: 60,
      block_type: "project",
    });
    const separate = blockFixture({
      id: "separate",
      title: "Separate block",
      weekday: 2,
      start_time: "11:00",
      duration_minutes: 60,
    });
    renderPopulated([first, second, separate]);

    const wednesdayColumn = getDayColumn("Wednesday");
    expect(within(wednesdayColumn).getByText("Overlap A")).toBeInTheDocument();
    expect(within(wednesdayColumn).getByText("Overlap B")).toBeInTheDocument();
    expect(within(wednesdayColumn).getByText("Separate block")).toBeInTheDocument();

    const firstEl = document.querySelector('[data-block-id="overlap-a"]') as HTMLElement;
    const secondEl = document.querySelector('[data-block-id="overlap-b"]') as HTMLElement;
    const separateEl = document.querySelector('[data-block-id="separate"]') as HTMLElement;
    expect(firstEl.style.left).toBe("0%");
    expect(firstEl.style.width).toBe("50%");
    expect(secondEl.style.left).toBe("50%");
    expect(secondEl.style.width).toBe("50%");
    expect(separateEl.style.left).toBe("0%");
    expect(separateEl.style.width).toBe("100%");
  });

  it("renders block type totals from the loaded blocks", () => {
    renderPopulated([
      blockFixture({ id: "deep-1", block_type: "deep", duration_minutes: 60 }),
      blockFixture({
        id: "deep-2",
        block_type: "deep",
        duration_minutes: 90,
        weekday: 2,
      }),
      blockFixture({ id: "learning-1", block_type: "learning", duration_minutes: 30, weekday: 3 }),
    ]);

    const totals = screen.getByRole("list", { name: "Block type totals" });
    expect(within(totals).getByText("Deep Work").parentElement).toHaveTextContent("Deep Work2.5h");
    expect(within(totals).getByText("Learning").parentElement).toHaveTextContent("Learning0.5h");
    expect(within(totals).getByText("Routine").parentElement).toHaveTextContent("Routine0h");
    expect(within(totals).getByText("Project").parentElement).toHaveTextContent("Project0h");
  });

  it("links blocks with a task association to the Tasks page and keeps standalone blocks unlinked", () => {
    const linked = blockFixture({
      id: "linked",
      title: "Linked block",
      task_id: "task-1",
      weekday: 0,
    });
    const standalone = blockFixture({
      id: "standalone",
      title: "Standalone block",
      task_id: null,
      weekday: 1,
    });
    renderPopulated([linked, standalone]);

    const link = screen.getByRole("link", { name: "Linked block" });
    expect(link).toHaveAttribute("href", "/tasks");

    const standaloneColumn = getDayColumn("Tuesday");
    expect(within(standaloneColumn).getByText("Standalone block")).toBeInTheDocument();
    expect(within(standaloneColumn).queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("TimetablePage mobile day view", () => {
  it("renders functional weekday tabs and switches the visible day panel", async () => {
    const mondayBlock = blockFixture({
      id: "monday-block",
      title: "Monday deep work",
      weekday: 0,
    });
    const wednesdayBlock = blockFixture({
      id: "wednesday-block",
      title: "Wednesday study",
      weekday: 2,
      block_type: "learning",
    });
    mockQuery({ data: listResponse([mondayBlock, wednesdayBlock]) });
    const user = userEvent.setup();
    renderTimetable();

    const dayPicker = screen.getByRole("group", { name: "Choose a day" });
    const tabs = within(dayPicker).getAllByRole("button");
    expect(tabs).toHaveLength(7);
    WEEKDAY_NAMES.forEach((dayName) => {
      expect(
        within(dayPicker).getByRole("button", { name: new RegExp(`^${dayName},`) }),
      ).toBeInTheDocument();
    });

    await user.click(within(dayPicker).getByRole("button", { name: /^Monday,/ }));
    const mondayPanel = screen.getByRole("region", { name: "Monday timetable" });
    expect(within(mondayPanel).getByText("Monday deep work")).toBeInTheDocument();
    expect(within(mondayPanel).queryByText("Wednesday study")).not.toBeInTheDocument();
    expect(
      within(dayPicker).getByRole("button", { name: /^Monday,/ }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(within(dayPicker).getByRole("button", { name: /^Wednesday,/ }));
    const wednesdayPanel = screen.getByRole("region", { name: "Wednesday timetable" });
    expect(within(wednesdayPanel).getByText("Wednesday study")).toBeInTheDocument();
    expect(within(wednesdayPanel).queryByText("Monday deep work")).not.toBeInTheDocument();

    await user.click(within(dayPicker).getByRole("button", { name: /^Thursday,/ }));
    const thursdayPanel = screen.getByRole("region", { name: "Thursday timetable" });
    expect(within(thursdayPanel).getByText("No blocks scheduled for Thursday.")).toBeInTheDocument();
    expect(within(thursdayPanel).getByText("0 blocks")).toBeInTheDocument();
  });

  it("defaults the mobile selected day to today and still exposes all seven days", () => {
    mockQuery({ data: listResponse([blockFixture()]) });
    renderTimetable();

    const today = getTodayWeekday();
    const dayPicker = screen.getByRole("group", { name: "Choose a day" });
    const todayButton = within(dayPicker).getByRole("button", {
      name: new RegExp(`^${WEEKDAY_NAMES[today]},`),
    });
    expect(todayButton).toHaveAttribute("aria-pressed", "true");
    expect(within(dayPicker).getAllByRole("button")).toHaveLength(7);
  });
});
